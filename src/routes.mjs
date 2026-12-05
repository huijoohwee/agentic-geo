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
