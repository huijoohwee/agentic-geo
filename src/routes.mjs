import { normalizeRegionalPoiLongitude, sphericalDistanceMeters } from './core.mjs'

const DEFAULT_EARTH_RADIUS_METERS = 6371008.8
const DEFAULT_WALK_METERS_PER_MINUTE = 80

function decodeScaledPolyline(encoded, scale, strict, label) {
  const raw = strict ? encoded : String(encoded || '').trim()
  if (typeof raw !== 'string') throw new TypeError(`Expected a ${label} string`)
  let index = 0
  function delta() {
    let result = 0, shift = 0
    while (index < raw.length) {
      const byte = raw.charCodeAt(index++) - 63
      if (strict && (byte < 0 || byte > 63 || shift > 30 || (shift === 30 && byte > 3))) {
        throw new RangeError(`Invalid ${label} component`)
      }
      result |= (byte & 31) << shift
      if (byte < 32) return result & 1 ? ~(result >>> 1) : result >>> 1
      shift += 5
    }
    if (strict) throw new RangeError(`Incomplete ${label} coordinate`)
    return null
  }
  const points = []
  let lat = 0, lng = 0
  while (index < raw.length) {
    const dy = delta()
    if (dy === null) break
    const dx = delta()
    if (dx === null) break
    lat += dy
    lng += dx
    const x = lng / scale, y = lat / scale
    const lon = Object.is(x, -0) ? 0 : x, latitude = Object.is(y, -0) ? 0 : y
    if (Math.abs(lon) <= 180 && Math.abs(latitude) <= 90) points.push([lon, latitude])
    else if (strict) throw new RangeError(`${label[0].toUpperCase() + label.slice(1)} coordinate outside WGS84`)
    else if (Math.abs(latitude) <= 180 && Math.abs(lon) <= 90) points.push([latitude, lon])
    else points.push([Math.max(-180, Math.min(180, lon)), Math.max(-90, Math.min(90, latitude))])
  }
  return points
}

// Graph's polyline6 import accepts an incomplete tail and repairs legacy coordinate order.
// Strict mode is for recorded tracks: every coordinate must decode as supplied.
export function decodePolyline6ToLngLatPairs(encoded, { strict = false } = {}) {
  return decodeScaledPolyline(encoded, 1e6, strict, 'polyline6')
}

/** Decodes Google Maps E5 (1e5) latitude-first polylines into [longitude, latitude] vertices. */
export function decodePolyline5ToLngLatPairs(encoded, { strict = true } = {}) {
  return decodeScaledPolyline(encoded, 1e5, strict, 'polyline5')
}

function encodeSignedDelta(delta) {
  let value = delta < 0 ? ~(delta << 1) : delta << 1
  let chunked = ''
  while (value >= 0x20) {
    chunked += String.fromCharCode((0x20 | (value & 0x1f)) + 63)
    value >>>= 5
  }
  return chunked + String.fromCharCode(value + 63)
}

/** Encodes [longitude, latitude] vertices into a Google Maps E5 (1e5) latitude-first polyline. */
export function encodeLngLatPairsToPolyline5(points) {
  if (!points || typeof points[Symbol.iterator] !== 'function' || typeof points === 'string') {
    throw new TypeError('Expected an iterable of [longitude, latitude] points')
  }
  let prevLat = 0, prevLng = 0, out = ''
  for (const point of points) {
    if (!Array.isArray(point) || point.length !== 2 || typeof point[0] !== 'number' || typeof point[1] !== 'number') {
      throw new TypeError('Expected [longitude, latitude] numbers')
    }
    const [longitude, latitude] = point
    if (!Number.isFinite(longitude) || Math.abs(longitude) > 180 || !Number.isFinite(latitude) || Math.abs(latitude) > 90) {
      throw new RangeError('Coordinates must be finite longitude and latitude in degrees')
    }
    const latE5 = Math.round(latitude * 1e5)
    const lngE5 = Math.round(longitude * 1e5)
    out += encodeSignedDelta(latE5 - prevLat) + encodeSignedDelta(lngE5 - prevLng)
    prevLat = latE5
    prevLng = lngE5
  }
  return out
}

const cleanZero = value => (Object.is(value, -0) ? 0 : value)

function collectRouteVertices(points) {
  if (!points || typeof points === 'string' || typeof points[Symbol.iterator] !== 'function') {
    throw new TypeError('Expected an iterable of [longitude, latitude] points')
  }
  const vertices = []
  for (const point of points) {
    if (!Array.isArray(point) || point.length !== 2 || typeof point[0] !== 'number' || typeof point[1] !== 'number') {
      throw new TypeError('Expected [longitude, latitude] numbers')
    }
    const [longitude, latitude] = point
    if (!Number.isFinite(longitude) || Math.abs(longitude) > 180 || !Number.isFinite(latitude) || Math.abs(latitude) > 90) {
      throw new RangeError('Coordinates must be finite longitude and latitude in degrees')
    }
    vertices.push([cleanZero(longitude), cleanZero(latitude)])
  }
  if (vertices.length < 2) {
    throw new RangeError('Route requires at least two [longitude, latitude] points')
  }
  return vertices
}

function readRadiusMeters(options) {
  if (options === null || typeof options !== 'object') throw new TypeError('Expected an options object')
  const { radiusMeters = DEFAULT_EARTH_RADIUS_METERS } = options
  if (typeof radiusMeters !== 'number' || !Number.isFinite(radiusMeters) || radiusMeters <= 0) {
    throw new RangeError('Radius must be positive and finite')
  }
  return radiusMeters
}

/** Cumulative spherical path length in metres across two or more WGS84 [longitude, latitude] vertices. */
export function polylineLengthMeters(points, options = {}) {
  const vertices = collectRouteVertices(points)
  const radiusMeters = readRadiusMeters(options)
  let total = 0
  for (let index = 1; index < vertices.length; index += 1) {
    total += sphericalDistanceMeters(vertices[index - 1], vertices[index], radiusMeters)
    if (!Number.isFinite(total)) throw new RangeError('Polyline length exceeds numeric range')
  }
  return total
}

/** Frozen [longitude, latitude] midpoint interpolated at 50% cumulative spherical arc length. */
export function polylineMidpoint(points, options = {}) {
  const vertices = collectRouteVertices(points)
  const radiusMeters = readRadiusMeters(options)
  const segments = []
  let total = 0
  for (let index = 1; index < vertices.length; index += 1) {
    const length = sphericalDistanceMeters(vertices[index - 1], vertices[index], radiusMeters)
    total += length
    if (!Number.isFinite(total)) throw new RangeError('Polyline length exceeds numeric range')
    segments.push(length)
  }
  if (total === 0) return Object.freeze([vertices[0][0], vertices[0][1]])
  const half = total / 2
  let walked = 0
  let chosen = segments.length - 1
  for (let index = 0; index < segments.length; index += 1) {
    if (segments[index] === 0) continue
    chosen = index
    if (walked + segments[index] >= half) break
    walked += segments[index]
  }
  const span = segments[chosen]
  const ratio = Math.min(1, Math.max(0, (half - walked) / span))
  const [lon1, lat1] = vertices[chosen]
  const [lon2, lat2] = vertices[chosen + 1]
  let deltaLon = lon2 - lon1
  if (deltaLon > 180) deltaLon -= 360
  else if (deltaLon < -180) deltaLon += 360
  const lon = normalizeRegionalPoiLongitude(lon1 + deltaLon * ratio)
  const lat = cleanZero(lat1 + (lat2 - lat1) * ratio)
  return Object.freeze([lon, lat])
}

/** Rounded walking duration in minutes (0 for 0 metres, minimum 1 minute for any positive distance). */
export function estimateWalkingMinutes(meters, options = {}) {
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) {
    throw new RangeError('Distance in metres must be a non-negative finite number')
  }
  if (options === null || typeof options !== 'object') throw new TypeError('Expected an options object')
  const { metersPerMinute = DEFAULT_WALK_METERS_PER_MINUTE } = options
  if (typeof metersPerMinute !== 'number' || !Number.isFinite(metersPerMinute) || metersPerMinute <= 0) {
    throw new RangeError('Walking speed must be positive and finite')
  }
  if (meters === 0) return 0
  const minutes = Math.max(1, Math.round(meters / metersPerMinute))
  if (!Number.isFinite(minutes)) throw new RangeError('Walking duration exceeds numeric range')
  return minutes
}
