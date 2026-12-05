import { geographicBounds, normalizeRegionalPoiLongitude, sphericalDistanceMeters } from './core.mjs'
import { decodePolyline5ToLngLatPairs, encodeLngLatPairsToPolyline5 } from './routes.mjs'

const freeze = Object.freeze
export const GOOGLE_MAPS_ATTRIBUTION_TEXT = 'Google Maps'
export const GOOGLE_MAPS_WALKING_BETA_WARNING =
  'Walking directions are in beta. Use caution—this route may be missing sidewalks or pedestrian paths.'
export const GOOGLE_MAPS_EARTH_RADIUS_METERS = 6_371_008.8
export const GOOGLE_MAPS_MAX_CIRCLE_RADIUS_METERS = 50_000
export const GOOGLE_MAPS_MCP_TOOLS = freeze([
  'search_places', 'search_along_route', 'compute_routes', 'lookup_weather', 'resolve_names', 'resolve_maps_urls',
])
export const GOOGLE_MAPS_LOCAL_VIEW_IDS = freeze(['2d-svg', 'offline-directory'])

const cleanZero = value => (Object.is(value, -0) ? 0 : value)
const isRecord = value =>
  value !== null && typeof value === 'object' && !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))

function nonEmptyText(value, label) {
  if (typeof value !== 'string' || !value.trim() || /[\u0000-\u001f\u007f]/u.test(value)) {
    throw new TypeError(`Expected non-empty ${label}`)
  }
  return value.trim()
}

function httpsUrl(value, label) {
  const text = nonEmptyText(value, label)
  let parsed
  try { parsed = new URL(text) } catch { throw new RangeError(`Invalid ${label} URL`) }
  if (parsed.protocol !== 'https:' || !parsed.hostname) throw new RangeError(`${label} must use https`)
  return text
}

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
export function mapsCircleBiasFromPoint(point, radiusMeters) {
  const center = lngLatToMapsLatLng(point)
  if (radiusMeters === undefined) return freeze({ circle: freeze({ center }) })
  if (typeof radiusMeters !== 'number' || !Number.isFinite(radiusMeters) ||
      radiusMeters <= 0 || radiusMeters > GOOGLE_MAPS_MAX_CIRCLE_RADIUS_METERS) {
    throw new RangeError('Circle radius_meters must be a finite number in (0, 50000]')
  }
  return freeze({ circle: freeze({ center, radius_meters: cleanZero(radiusMeters) }) })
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

function coerceToLngLat(value) {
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
    if (attribution.title !== undefined) sourceTitle = nonEmptyText(attribution.title, 'attribution.title')
    if (attribution.url !== undefined && attribution.url !== '') url = httpsUrl(attribution.url, 'attribution.url')
  }
  const creditText = sourceTitle === GOOGLE_MAPS_ATTRIBUTION_TEXT
    ? GOOGLE_MAPS_ATTRIBUTION_TEXT
    : `${GOOGLE_MAPS_ATTRIBUTION_TEXT} · ${sourceTitle}`
  return freeze({ provider: GOOGLE_MAPS_ATTRIBUTION_TEXT, sourceTitle, creditText, url, nowrap: true, translate: 'no' })
}

function collectAttributions(items) {
  const seen = new Map()
  for (const item of items) {
    const norm = isRecord(item) && item.provider === GOOGLE_MAPS_ATTRIBUTION_TEXT ? item : normalizeGoogleMapsAttribution(item)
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
  if (typeof duration !== 'string' || !/^(?:0|[1-9]\d*)(?:\.\d+)?s$/u.test(duration)) {
    throw new RangeError('Duration must be a non-negative proto3 seconds string such as "1250s"')
  }
  const seconds = Number(duration.slice(0, -1))
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Duration seconds must be finite')
  return seconds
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
  if (isRecord(input.structuredContent)) return input.structuredContent
  if (Array.isArray(input.content) && !['places', 'results', 'routes', 'entities', 'weather', 'airQuality', 'pollen', 'returnedLocation'].some(k => k in input)) {
    const textBlock = input.content.find(entry => isRecord(entry) && entry.type === 'text' && typeof entry.text === 'string')
    if (!textBlock) throw new TypeError('MCP CallToolResult has no JSON text content')
    let parsed
    try { parsed = JSON.parse(textBlock.text) } catch { throw new TypeError('MCP CallToolResult text is not valid JSON') }
    if (!isRecord(parsed)) throw new TypeError('MCP CallToolResult JSON must decode to an object')
    return parsed
  }
  return input
}

const LINK_FIELDS = [
  ['placeUrl', 'place_url'], ['directionsUrl', 'directions_url'], ['reviewsUrl', 'reviews_url'],
  ['photosUrl', 'photos_url'], ['writeAReviewUrl', 'write_a_review_url'],
]

function normalizeLinks(raw) {
  if (raw === undefined || raw === null) return freeze({})
  if (!isRecord(raw)) throw new TypeError('Expected googleMapsLinks object')
  const out = {}
  for (const [camel, snake] of LINK_FIELDS) {
    const value = raw[camel] ?? raw[snake]
    if (value !== undefined && value !== '') out[camel] = httpsUrl(value, `googleMapsLinks.${camel}`)
  }
  return freeze(out)
}

/** Projects a single Google Maps PlaceView into a frozen agentic-geo place record. */
export function projectMapsPlaceView(placeView, { index = null, detourSummary = null, labelForPlace } = {}) {
  if (!isRecord(placeView)) throw new TypeError('Expected a PlaceView object')
  const { id, resourceName } = normalizeGooglePlaceResource(placeView)
  const rawLoc = placeView.location ?? placeView.latLng ?? placeView.lat_lng
  const point = rawLoc !== undefined && rawLoc !== null ? mapsLatLngToLngLat(rawLoc) : null
  const links = normalizeLinks(placeView.googleMapsLinks ?? placeView.google_maps_links)
  const attribution = normalizeGoogleMapsAttribution(placeView.attribution, { fallbackUrl: links.placeUrl ?? null })
  let detour = null
  if (detourSummary !== undefined && detourSummary !== null) {
    if (!isRecord(detourSummary)) throw new TypeError('Expected detourSummary object')
    const rawDuration = detourSummary.detourDuration ?? detourSummary.detour_duration
    const rawDistance = detourSummary.localizedDetourDistance ?? detourSummary.localized_detour_distance
    detour = freeze({
      durationText: rawDuration !== undefined ? nonEmptyText(rawDuration, 'detourDuration') : null,
      durationSeconds: rawDuration !== undefined ? parseGoogleDurationSeconds(rawDuration) : null,
      localizedDistance: rawDistance !== undefined ? nonEmptyText(rawDistance, 'localizedDetourDistance') : null,
    })
  }
  const customLabel = typeof labelForPlace === 'function' ? labelForPlace(placeView, index) : undefined
  const fallbackName = isRecord(placeView.displayName) && typeof placeView.displayName.text === 'string'
    ? placeView.displayName.text
    : typeof placeView.name === 'string' && !placeView.name.startsWith('places/')
      ? placeView.name
      : typeof placeView.title === 'string' ? placeView.title : id
  const label = nonEmptyText(customLabel ?? fallbackName, 'place label')
  const citationIndex = Number.isInteger(index) && index >= 0 ? index : null
  return freeze({ id, resourceName, label, point, links, attribution, detour, citationIndex })
}

function projectPlaceList(items, summary, hasEphemeralContentToken) {
  const positioned = items.filter(place => place.point !== null)
  const bounds = positioned.length ? geographicBounds(positioned.map(place => place.point)) : null
  const { attributions, creditText } = collectAttributions(items.map(place => place.attribution))
  const svgPlaces = freeze(positioned.map(p => freeze({ id: p.id, label: p.label, point: p.point })))
  const features = freeze(positioned.map(p => freeze({
    type: 'Feature', id: p.id,
    geometry: freeze({ type: 'Point', coordinates: p.point }),
    properties: freeze({
      id: p.id, resourceName: p.resourceName, label: p.label, provider: GOOGLE_MAPS_ATTRIBUTION_TEXT,
      attributionTitle: p.attribution.sourceTitle, attributionUrl: p.attribution.url,
      placeUrl: p.links.placeUrl ?? null, directionsUrl: p.links.directionsUrl ?? null, reviewsUrl: p.links.reviewsUrl ?? null,
      ...(p.detour ? { detourDurationSeconds: p.detour.durationSeconds, localizedDetourDistance: p.detour.localizedDistance } : {}),
    }),
  })))
  const featureCollection = freeze({ type: 'FeatureCollection', attribution: creditText, features })
  return freeze({ summary, places: freeze(items), svgPlaces, bounds, featureCollection, attributions, creditText, hasEphemeralContentToken })
}

export function projectSearchPlacesResponse(payload, options = {}) {
  const data = unwrapMapsMcpToolResult(payload)
  if (!Array.isArray(data.places)) throw new TypeError('search_places response requires a places array')
  const token = data.contentToken ?? data.content_token
  const items = data.places.map((place, index) => projectMapsPlaceView(place, { ...options, index }))
  return projectPlaceList(items, data.summary !== undefined ? String(data.summary) : '', typeof token === 'string' && token.length > 0)
}

export function projectSearchAlongRouteResponse(payload, options = {}) {
  const data = unwrapMapsMcpToolResult(payload)
  if (!Array.isArray(data.results)) throw new TypeError('search_along_route response requires a results array')
  const token = data.contentToken ?? data.content_token
  const items = data.results.map((entry, index) => {
    if (!isRecord(entry) || !isRecord(entry.place)) throw new TypeError('search_along_route result requires a place object')
    return projectMapsPlaceView(entry.place, { ...options, index, detourSummary: entry.detourSummary ?? entry.detour_summary ?? null })
  })
  return projectPlaceList(items, data.summary !== undefined ? String(data.summary) : '', typeof token === 'string' && token.length > 0)
}

/** Projects a compute_routes response into decoded E5 [lng, lat] lines, GeoJSON, bounds, and WALK beta warning. */
export function projectComputeRoutesResponse(payload, { travelMode = 'DRIVE' } = {}) {
  const data = unwrapMapsMcpToolResult(payload)
  if (!Array.isArray(data.routes)) throw new TypeError('compute_routes response requires a routes array')
  const mode = nonEmptyText(travelMode, 'travelMode').toUpperCase()
  const routes = data.routes.map((route, index) => {
    if (!isRecord(route)) throw new TypeError('Expected route object')
    const rawDistance = route.distanceMeters ?? route.distance_meters
    if (rawDistance !== undefined && (typeof rawDistance !== 'number' || !Number.isFinite(rawDistance) || rawDistance < 0)) {
      throw new RangeError('Route distanceMeters must be a non-negative finite number')
    }
    const durationText = route.duration !== undefined ? nonEmptyText(route.duration, 'route.duration') : null
    const durationSeconds = durationText !== null ? parseGoogleDurationSeconds(durationText) : null
    const rawPoly = route.encodedPolyline ?? route.encoded_polyline ??
      (isRecord(route.polyline) ? (route.polyline.encodedPolyline ?? route.polyline.encoded_polyline) : undefined)
    const coordinates = rawPoly !== undefined ? freeze(decodeGoogleMapsPolyline(rawPoly)) : freeze([])
    const bounds = coordinates.length ? geographicBounds(coordinates) : null
    const attribution = normalizeGoogleMapsAttribution(route.attribution)
    const retrievalToken = route.retrievalToken ?? route.retrieval_token
    return freeze({
      id: `route-${index}`, index, distanceMeters: rawDistance !== undefined ? cleanZero(rawDistance) : null,
      durationText, durationSeconds, coordinates, bounds, attribution,
      hasEphemeralRetrievalToken: typeof retrievalToken === 'string' && retrievalToken.length > 0,
    })
  })
  const drawable = routes.filter(r => r.coordinates.length >= 2)
  const lines = freeze(drawable.map(r => r.coordinates))
  const allVertices = routes.flatMap(r => r.coordinates)
  const bounds = allVertices.length ? geographicBounds(allVertices) : null
  const { attributions, creditText } = collectAttributions(routes.map(r => r.attribution))
  const routeFeatureCollection = freeze({
    type: 'FeatureCollection', attribution: creditText,
    features: freeze(drawable.map(r => freeze({
      type: 'Feature', id: r.id, geometry: freeze({ type: 'LineString', coordinates: r.coordinates }),
      properties: freeze({
        id: r.id, distanceMeters: r.distanceMeters, durationSeconds: r.durationSeconds, travelMode: mode,
        provider: GOOGLE_MAPS_ATTRIBUTION_TEXT, attributionTitle: r.attribution.sourceTitle, attributionUrl: r.attribution.url,
      }),
    }))),
  })
  return freeze({
    travelMode: mode, walkingBetaWarning: mode === 'WALK' ? GOOGLE_MAPS_WALKING_BETA_WARNING : null,
    routes: freeze(routes), lines, bounds, routeFeatureCollection, attributions, creditText,
  })
}

/** Projects a lookup_weather response with location coordinates and domain attributions. */
export function projectLookupWeatherResponse(payload, { id = 'weather-location', label } = {}) {
  const data = unwrapMapsMcpToolResult(payload)
  const rawLoc = data.returnedLocation ?? data.returned_location
  let point = null, placeId = null, address = null
  if (rawLoc !== undefined && rawLoc !== null) {
    if (!isRecord(rawLoc)) throw new TypeError('Expected returnedLocation object')
    const latLng = rawLoc.latLng ?? rawLoc.lat_lng
    const rawPid = rawLoc.placeId ?? rawLoc.place_id
    if (latLng !== undefined) point = mapsLatLngToLngLat(latLng)
    if (rawPid !== undefined) placeId = normalizeGooglePlaceResource(rawPid).id
    if (rawLoc.address !== undefined) address = nonEmptyText(rawLoc.address, 'returnedLocation.address')
  }
  const rawTz = data.timeZone ?? data.time_zone
  const timeZone = typeof rawTz === 'string' && rawTz.trim() ? rawTz.trim() : null
  const weather = isRecord(data.weather) ? data.weather : ('weatherCondition' in data || 'temperature' in data ? data : null)
  const airQuality = isRecord(data.airQuality ?? data.air_quality) ? (data.airQuality ?? data.air_quality) : null
  const pollen = isRecord(data.pollen) ? data.pollen : null
  const { attributions, creditText } = collectAttributions([weather?.attribution, airQuality?.attribution, pollen?.attribution].filter(Boolean))
  const resolvedId = placeId ?? nonEmptyText(id, 'id')
  const resolvedLabel = nonEmptyText(label ?? address ?? placeId ?? resolvedId, 'weather label')
  const svgPlace = point ? freeze({ id: resolvedId, label: resolvedLabel, point }) : null
  const feature = point ? freeze({
    type: 'Feature', id: resolvedId, geometry: freeze({ type: 'Point', coordinates: point }),
    properties: freeze({
      id: resolvedId, label: resolvedLabel, placeId, address, timeZone,
      hasWeather: Boolean(weather), hasAirQuality: Boolean(airQuality), hasPollen: Boolean(pollen),
      provider: GOOGLE_MAPS_ATTRIBUTION_TEXT, attribution: creditText,
    }),
  }) : null
  return freeze({
    id: resolvedId, label: resolvedLabel, point, bounds: point ? geographicBounds([point]) : null,
    placeId, address, timeZone, svgPlace, feature, attributions, creditText,
  })
}

function projectResolutionBatch(data, entries, includeConfidence) {
  const rawFailures = data.failedRequests ?? data.failed_requests
  const failures = new Map()
  if (rawFailures !== undefined && rawFailures !== null) {
    if (!isRecord(rawFailures)) throw new TypeError('Expected failedRequests map object')
    for (const [key, status] of Object.entries(rawFailures)) {
      if (!/^(?:0|[1-9]\d*)$/u.test(key) || !isRecord(status) || !Number.isInteger(status.code)) {
        throw new TypeError('Invalid failedRequests entry')
      }
      failures.set(Number(key), freeze({ code: status.code, message: typeof status.message === 'string' ? status.message : '' }))
    }
  }
  const rawSaveUrl = data.saveToMapsUrl ?? data.save_to_maps_url
  let saveToMapsUrl = null
  if (rawSaveUrl !== undefined && rawSaveUrl !== null && rawSaveUrl !== '') {
    saveToMapsUrl = httpsUrl(rawSaveUrl, 'saveToMapsUrl')
    const host = new URL(saveToMapsUrl).hostname.toLowerCase()
    if (host !== 'www.google.com' && host !== 'maps.google.com' && host !== 'maps.app.goo.gl' && !host.endsWith('.google.com')) {
      throw new RangeError('saveToMapsUrl must target a Google Maps host')
    }
  }
  const items = entries.map((entry, index) => {
    if (!isRecord(entry)) throw new TypeError('Expected resolution entry object')
    const placeRef = includeConfidence && isRecord(entry.entity) ? entry.entity.place : entry.place
    const resolved = placeRef !== undefined && placeRef !== ''
    const parsed = resolved ? normalizeGooglePlaceResource(placeRef) : null
    return freeze({
      index, resolved, id: parsed?.id ?? null, resourceName: parsed?.resourceName ?? null,
      ...(includeConfidence ? { confidence: resolved && typeof entry.confidence === 'string' ? entry.confidence : null } : {}),
      error: resolved ? null : (failures.get(index) ?? null),
    })
  })
  return freeze({
    items: freeze(items),
    resolvedIds: freeze(items.filter(item => item.resolved).map(item => item.id)),
    saveToMapsUrl,
    creditText: GOOGLE_MAPS_ATTRIBUTION_TEXT,
  })
}

export function projectResolveNamesResponse(payload) {
  const data = unwrapMapsMcpToolResult(payload)
  if (!Array.isArray(data.results)) throw new TypeError('resolve_names response requires a results array')
  return projectResolutionBatch(data, data.results, true)
}

export function projectResolveMapsUrlsResponse(payload) {
  const data = unwrapMapsMcpToolResult(payload)
  if (!Array.isArray(data.entities)) throw new TypeError('resolve_maps_urls response requires an entities array')
  return projectResolutionBatch(data, data.entities, false)
}

/** Composes projected Google Maps MCP places, routes, and weather into a compliant SVG view scene. */
export function toMapsSvgScene({
  label, placesProjection = null, routesProjection = null, weatherProjection = null, viewId = '2d-svg', allowGoogleBasemap = false,
}) {
  assertGoogleMapsSurfacePolicy(viewId, { allowGoogleBasemap })
  const sceneLabel = nonEmptyText(label, 'scene label')
  const places = [...(placesProjection?.svgPlaces ?? []), ...(weatherProjection?.svgPlace ? [weatherProjection.svgPlace] : [])]
  const lines = [...(routesProjection?.lines ?? [])]
  const coords = [...places.map(p => p.point), ...lines.flat()]
  const { attributions, creditText } = collectAttributions([
    ...(placesProjection?.attributions ?? []), ...(routesProjection?.attributions ?? []), ...(weatherProjection?.attributions ?? []),
  ])
  return freeze({
    label: sceneLabel, places: freeze(places), lines: freeze(lines),
    bounds: coords.length ? geographicBounds(coords) : null,
    attributions, creditText, walkingBetaWarning: routesProjection?.walkingBetaWarning ?? null,
  })
}

/** Composes local land/area geometry with projected Google Maps MCP routes for offline-directory rendering. */
export function toMapsDirectoryPack({
  land, areas, routesProjection = null, placesProjection = null, labelProperty, groupProperty, groupFills,
  viewId = 'offline-directory', allowGoogleBasemap = false,
}) {
  assertGoogleMapsSurfacePolicy(viewId, { allowGoogleBasemap })
  if (!land || !areas || typeof land !== 'object' || typeof areas !== 'object') {
    throw new TypeError('A directory pack requires local land and area geometry')
  }
  const routeGeoJson = routesProjection?.routeFeatureCollection?.features?.length ? routesProjection.routeFeatureCollection : undefined
  const pack = freeze({
    land, areas,
    ...(routeGeoJson ? { route: routeGeoJson } : {}),
    ...(labelProperty !== undefined ? { labelProperty } : {}),
    ...(groupProperty !== undefined ? { groupProperty } : {}),
    ...(groupFills !== undefined ? { groupFills } : {}),
  })
  const coords = [...(placesProjection?.svgPlaces?.map(p => p.point) ?? []), ...(routesProjection?.lines?.flat() ?? [])]
  const { attributions, creditText } = collectAttributions([...(placesProjection?.attributions ?? []), ...(routesProjection?.attributions ?? [])])
  return freeze({
    pack, bounds: coords.length ? geographicBounds(coords) : null,
    attributions, creditText, walkingBetaWarning: routesProjection?.walkingBetaWarning ?? null,
  })
}
