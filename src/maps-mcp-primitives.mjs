import { geographicBounds, normalizeRegionalPoiLongitude, sphericalDistanceMeters } from './core.mjs'
import { decodePolyline5ToLngLatPairs, encodeLngLatPairsToPolyline5 } from './routes.mjs'

export const freeze = Object.freeze
export const GOOGLE_MAPS_ATTRIBUTION_TEXT = 'Google Maps'
export const GOOGLE_MAPS_WALKING_BETA_WARNING =
  'Walking directions are in beta. Use caution—this route may be missing sidewalks or pedestrian paths.'
export const GOOGLE_MAPS_EARTH_RADIUS_METERS = 6_371_008.8
export const GOOGLE_MAPS_MAX_CIRCLE_RADIUS_METERS = 50_000
export const GOOGLE_MAPS_MCP_TOOLS = freeze([
  'search_places', 'search_along_route', 'compute_routes', 'lookup_weather', 'resolve_names', 'resolve_maps_urls',
])
export const GOOGLE_MAPS_LOCAL_VIEW_IDS = freeze(['2d-svg', 'offline-directory'])
export const GOOGLE_MAPS_CONFIDENCE_LEVELS = freeze(['HIGH', 'MEDIUM', 'CONFIDENCE_UNSPECIFIED'])

export const cleanZero = value => (Object.is(value, -0) ? 0 : value)
export const isRecord = value =>
  value !== null && typeof value === 'object' && !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))

export function nonEmptyText(value, label) {
  if (typeof value !== 'string' || !value.trim() || /[\u0000-\u001f\u007f]/u.test(value)) {
    throw new TypeError(`Expected non-empty ${label}`)
  }
  return value.trim()
}

export function httpsUrl(value, label) {
  const text = nonEmptyText(value, label)
  let parsed
  try { parsed = new URL(text) } catch { throw new RangeError(`Invalid ${label} URL`) }
  if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) {
    throw new RangeError(`${label} must use https without credentials`)
  }
  return text
}

export const isGoogleMapsHost = host =>
  host === 'google.com' || host === 'www.google.com' || host === 'maps.google.com' ||
  host === 'maps.app.goo.gl' || host === 'goo.gl' || host.endsWith('.google.com') ||
  /^(?:www\.|maps\.)?google\.(?:[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/u.test(host)

/** Converts Google Maps { latitude, longitude } into a frozen [longitude, latitude] tuple. */
export function mapsLatLngToLngLat(latLng) {
  if (!isRecord(latLng) || typeof latLng.latitude !== 'number' || typeof latLng.longitude !== 'number') {
    throw new TypeError('Expected { latitude, longitude } numbers')
  }
  const { latitude, longitude } = latLng
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    throw new RangeError('LatLng must be finite degrees within [-90, 90] and [-180, 180]')
  }
  return freeze([cleanZero(longitude), cleanZero(latitude)])
}

/** Converts an agentic-geo [longitude, latitude] tuple into a frozen Google Maps { latitude, longitude } object. */
export function lngLatToMapsLatLng(point, { allowWrappedLongitude = false } = {}) {
  if (!Array.isArray(point) || point.length !== 2 || typeof point[0] !== 'number' || typeof point[1] !== 'number') {
    throw new TypeError('Expected [longitude, latitude] numbers')
  }
  const [rawLon, rawLat] = point
  if (!Number.isFinite(rawLon) || !Number.isFinite(rawLat) || Math.abs(rawLat) > 90 ||
      (!allowWrappedLongitude && Math.abs(rawLon) > 180)) {
    throw new RangeError('Coordinates must be finite longitude and latitude in degrees')
  }
  const longitude = Math.abs(rawLon) <= 180 ? cleanZero(rawLon) : normalizeRegionalPoiLongitude(rawLon)
  return freeze({ latitude: cleanZero(rawLat), longitude })
}

/** Converts a Google Maps { low, high } viewport into frozen [[west, south], [east, north]] bounds. */
export function mapsViewportToBounds(viewport) {
  if (!isRecord(viewport)) throw new TypeError('Expected a viewport { low, high } object')
  const [west, south] = mapsLatLngToLngLat(viewport.low)
  const [rawEast, north] = mapsLatLngToLngLat(viewport.high)
  if (south > north) throw new RangeError('Viewport low.latitude must not exceed high.latitude')
  const east = rawEast < west ? rawEast + 360 : rawEast
  return freeze([freeze([west, south]), freeze([east, north])])
}

/** Converts [[west, south], [east, north]] bounds into a frozen Google Maps { low, high } viewport. */
export function boundsToMapsViewport(bounds) {
  if (!Array.isArray(bounds) || bounds.length !== 2 || !Array.isArray(bounds[0]) || !Array.isArray(bounds[1]) ||
      bounds[0].length !== 2 || bounds[1].length !== 2 ||
      ![...bounds[0], ...bounds[1]].every(v => typeof v === 'number')) {
    throw new TypeError('Expected [[west, south], [east, north]] bounds')
  }
  const [[west, south], [east, north]] = bounds
  if (![west, south, east, north].every(Number.isFinite) || Math.abs(south) > 90 || Math.abs(north) > 90 ||
      south > north || west > east || east - west > 360) {
    throw new RangeError('Bounds must be finite degrees with south <= north and 0 <= east - west <= 360')
  }
  const span = east - west
  let lowLon = -180, highLon = 180
  if (span < 360) {
    lowLon = west === 180 ? 180 : normalizeRegionalPoiLongitude(west)
    const wrappedEast = normalizeRegionalPoiLongitude(east)
    highLon = span === 0 ? lowLon : wrappedEast === -180 && lowLon < 180 && lowLon + span === 180 ? 180 : wrappedEast
  }
  return freeze({
    low: freeze({ latitude: cleanZero(south), longitude: cleanZero(lowLon) }),
    high: freeze({ latitude: cleanZero(north), longitude: cleanZero(highLon) }),
  })
}

export function pointsToMapsViewport(points) {
  return boundsToMapsViewport(geographicBounds(points))
}

/** Builds a search_places circle location_bias from [longitude, latitude] and optional radius <= 50,000 m. */
export function mapsCircleBiasFromPoint(point, radiusMeters, { casing = 'snake' } = {}) {
  if (casing !== 'snake' && casing !== 'camel') throw new RangeError('Circle bias casing must be "snake" or "camel"')
  const center = lngLatToMapsLatLng(point)
  if (radiusMeters === undefined) return freeze({ circle: freeze({ center }) })
  if (typeof radiusMeters !== 'number' || !Number.isFinite(radiusMeters) ||
      radiusMeters <= 0 || radiusMeters > GOOGLE_MAPS_MAX_CIRCLE_RADIUS_METERS) {
    throw new RangeError('Circle radius_meters must be a finite number in (0, 50000]')
  }
  const radius = cleanZero(radiusMeters)
  return freeze({
    circle: freeze(casing === 'camel' ? { center, radiusMeters: radius } : { center, radius_meters: radius }),
  })
}

/** Normalizes a [lng, lat] tuple or oneof Waypoint/Location into MCP snake_case or REST camelCase. */
export function mapsWaypointFromInput(input, { casing = 'snake' } = {}) {
  if (casing !== 'snake' && casing !== 'camel') throw new RangeError('Waypoint casing must be "snake" or "camel"')
  if (Array.isArray(input)) {
    const latLng = lngLatToMapsLatLng(input)
    return freeze(casing === 'camel' ? { latLng } : { lat_lng: latLng })
  }
  if (!isRecord(input)) throw new TypeError('Expected a [longitude, latitude] tuple or Waypoint object')
  const hasLatLng = input.lat_lng !== undefined || input.latLng !== undefined
  const hasPlaceId = input.place_id !== undefined || input.placeId !== undefined
  const hasAddress = input.address !== undefined
  if (Number(hasLatLng) + Number(hasPlaceId) + Number(hasAddress) !== 1 ||
      (input.lat_lng !== undefined && input.latLng !== undefined) ||
      (input.place_id !== undefined && input.placeId !== undefined)) {
    throw new TypeError('Waypoint/Location requires exactly one of lat_lng, place_id, or address')
  }
  if (hasLatLng) {
    const [lon, lat] = mapsLatLngToLngLat(input.lat_lng ?? input.latLng)
    const normalized = freeze({ latitude: lat, longitude: lon })
    return freeze(casing === 'camel' ? { latLng: normalized } : { lat_lng: normalized })
  }
  if (hasPlaceId) {
    const { id } = normalizeGooglePlaceResource(input.place_id ?? input.placeId)
    return freeze(casing === 'camel' ? { placeId: id } : { place_id: id })
  }
  return freeze({ address: nonEmptyText(input.address, 'address') })
}

export function coerceToLngLat(value) {
  if (Array.isArray(value)) {
    const { longitude, latitude } = lngLatToMapsLatLng(value)
    return [longitude, latitude]
  }
  if (isRecord(value)) {
    if (typeof value.latitude === 'number' && typeof value.longitude === 'number') return mapsLatLngToLngLat(value)
    const nested = value.location ?? value.latLng ?? value.lat_lng
    if (nested !== undefined) return mapsLatLngToLngLat(nested)
  }
  throw new TypeError('Expected [longitude, latitude] or { latitude, longitude }')
}

export function mapsDistanceMeters(from, to, radiusMeters = GOOGLE_MAPS_EARTH_RADIUS_METERS) {
  return sphericalDistanceMeters(coerceToLngLat(from), coerceToLngLat(to), radiusMeters)
}

export function decodeGoogleMapsPolyline(encoded, options = { strict: true }) {
  return decodePolyline5ToLngLatPairs(encoded, options).map(point => freeze(point))
}

export function encodeGoogleMapsPolyline(points) {
  return encodeLngLatPairsToPolyline5(points)
}

/** Normalizes a Google Maps place ID or "places/{id}" resource name. */
export function normalizeGooglePlaceResource(value) {
  if (typeof value === 'string') {
    const trimmed = nonEmptyText(value, 'place identifier')
    const id = trimmed.startsWith('places/') ? trimmed.slice(7) : trimmed
    if (!id || id.includes('/') || /\s/u.test(id)) throw new RangeError('Invalid Google Maps place ID')
    return freeze({ id, resourceName: `places/${id}` })
  }
  if (!isRecord(value)) throw new TypeError('Expected a Google Maps place string or PlaceView object')
  const fromPlace = value.place !== undefined ? normalizeGooglePlaceResource(value.place) : null
  const fromId = value.id !== undefined ? normalizeGooglePlaceResource(value.id) : null
  if (!fromPlace && !fromId) throw new TypeError('PlaceView requires id or place resource name')
  if (fromPlace && fromId && fromPlace.id !== fromId.id) throw new RangeError('PlaceView id and place resource disagree')
  return fromPlace ?? fromId
}

/** Normalizes MCP attribution metadata while preserving mandatory exact "Google Maps" credit. */
export function normalizeGoogleMapsAttribution(attribution, { fallbackUrl = null } = {}) {
  let sourceTitle = GOOGLE_MAPS_ATTRIBUTION_TEXT
  let url = fallbackUrl === null ? null : httpsUrl(fallbackUrl, 'fallback attribution')
  if (attribution !== undefined && attribution !== null) {
    if (!isRecord(attribution)) throw new TypeError('Expected attribution { title, url? } object')
    const rawTitle = attribution.title !== undefined ? attribution.title : attribution.text
    if (rawTitle !== undefined && rawTitle !== null) sourceTitle = nonEmptyText(rawTitle, 'attribution.title')
    const rawUrl = attribution.url !== undefined ? attribution.url : attribution.uri
    if (rawUrl !== undefined && rawUrl !== null && rawUrl !== '') url = httpsUrl(rawUrl, 'attribution.url')
  }
  const creditText = sourceTitle === GOOGLE_MAPS_ATTRIBUTION_TEXT
    ? GOOGLE_MAPS_ATTRIBUTION_TEXT
    : `${GOOGLE_MAPS_ATTRIBUTION_TEXT} · ${sourceTitle}`
  return freeze({
    provider: GOOGLE_MAPS_ATTRIBUTION_TEXT, sourceTitle, creditText, url,
    nowrap: true, noWrap: true, translate: 'no',
  })
}

export function collectAttributions(items) {
  const seen = new Map()
  const expanded = []
  for (const item of items) {
    if (item === undefined || item === null) continue
    if (isRecord(item) && Array.isArray(item.sources)) {
      if (item.sources.length) expanded.push(...item.sources)
      else expanded.push(item)
    } else {
      expanded.push(item)
    }
  }
  for (const item of expanded) {
    const norm = isRecord(item) && item.provider === GOOGLE_MAPS_ATTRIBUTION_TEXT && item.noWrap === true
      ? item
      : normalizeGoogleMapsAttribution(item)
    const key = `${norm.creditText}|${norm.url ?? ''}`
    if (!seen.has(key)) seen.set(key, norm)
  }
  if (!seen.size) seen.set(`${GOOGLE_MAPS_ATTRIBUTION_TEXT}|`, normalizeGoogleMapsAttribution(undefined))
  const attributions = freeze([...seen.values()])
  const titles = [...new Set(attributions.map(a => a.sourceTitle).filter(t => t !== GOOGLE_MAPS_ATTRIBUTION_TEXT))]
  const creditText = titles.length ? `${GOOGLE_MAPS_ATTRIBUTION_TEXT} · ${titles.join(' · ')}` : GOOGLE_MAPS_ATTRIBUTION_TEXT
  return { attributions, creditText }
}

/** Enforces Google Maps Platform Terms §3.2.3(e) against third-party tile overlays. */
export function assertGoogleMapsSurfacePolicy(viewId, { allowGoogleBasemap = false } = {}) {
  if (typeof viewId !== 'string' || !viewId) throw new TypeError('Expected a geographic view ID')
  if (GOOGLE_MAPS_LOCAL_VIEW_IDS.includes(viewId) || allowGoogleBasemap === true) return viewId
  throw new TypeError(`Google Maps MCP content requires "2d-svg", "offline-directory", or an authorized Google basemap (got "${viewId}")`)
}

export function parseGoogleDurationSeconds(duration) {
  if (isRecord(duration) && (duration.seconds !== undefined || duration.nanos !== undefined)) {
    const rawSec = duration.seconds ?? 0
    const sec = typeof rawSec === 'string' && /^-?\d+$/u.test(rawSec) ? Number(rawSec) : rawSec
    const nanos = duration.nanos ?? 0
    if (typeof sec !== 'number' || !Number.isInteger(sec) || typeof nanos !== 'number' || !Number.isInteger(nanos) ||
        Math.abs(nanos) > 999_999_999 || (sec > 0 && nanos < 0) || (sec < 0 && nanos > 0)) {
      throw new RangeError('Duration { seconds, nanos } must be valid signed integers')
    }
    const total = sec + nanos / 1e9
    if (!Number.isFinite(total) || total < 0) throw new RangeError('Duration seconds must be non-negative and finite')
    return cleanZero(total)
  }
  if (typeof duration !== 'string' || !/^(?:0|[1-9]\d*)(?:\.\d{1,9})?s$/u.test(duration)) {
    throw new RangeError('Duration must be a non-negative proto3 seconds string such as "1250s"')
  }
  const seconds = Number(duration.slice(0, -1))
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Duration seconds must be finite')
  return cleanZero(seconds)
}

/** Unwraps either an MCP CallToolResult ({ structuredContent, content, isError }) or a direct JSON payload object. */
export function unwrapMapsMcpToolResult(input) {
  if (!isRecord(input)) throw new TypeError('Expected an MCP CallToolResult or response object')
  if (input.isError === true) {
    const detail = Array.isArray(input.content) && isRecord(input.content[0]) && typeof input.content[0].text === 'string'
      ? input.content[0].text
      : 'Google Maps MCP tool returned an error'
    throw new Error(detail)
  }
  if (input.error !== undefined && input.error !== null) {
    const detail = typeof input.error === 'string'
      ? input.error
      : (isRecord(input.error) && typeof input.error.message === 'string' && input.error.message
        ? input.error.message
        : 'Google Maps MCP error')
    throw new Error(detail)
  }
  if (input.jsonrpc === '2.0' && isRecord(input.result)) return unwrapMapsMcpToolResult(input.result)
  if (isRecord(input.structuredContent)) return input.structuredContent
  if (Array.isArray(input.content) && !['places', 'results', 'routes', 'entities', 'weather', 'airQuality', 'air_quality', 'pollen', 'returnedLocation', 'returned_location'].some(k => k in input)) {
    const textBlock = input.content.find(entry => isRecord(entry) && entry.type === 'text' && typeof entry.text === 'string')
    if (!textBlock) throw new TypeError('MCP CallToolResult has no JSON text content')
    let parsed
    try { parsed = JSON.parse(textBlock.text) } catch { throw new TypeError('MCP CallToolResult text is not valid JSON') }
    if (!isRecord(parsed)) throw new TypeError('MCP CallToolResult JSON must decode to an object')
    return parsed
  }
  return input
}
