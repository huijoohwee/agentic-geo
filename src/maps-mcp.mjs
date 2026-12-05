import { geographicBounds } from './core.mjs'
import {
  GOOGLE_MAPS_ATTRIBUTION_TEXT,
  GOOGLE_MAPS_CONFIDENCE_LEVELS,
  GOOGLE_MAPS_EARTH_RADIUS_METERS,
  GOOGLE_MAPS_LOCAL_VIEW_IDS,
  GOOGLE_MAPS_MAX_CIRCLE_RADIUS_METERS,
  GOOGLE_MAPS_MCP_TOOLS,
  GOOGLE_MAPS_WALKING_BETA_WARNING,
  assertGoogleMapsSurfacePolicy,
  boundsToMapsViewport,
  cleanZero,
  coerceToLngLat,
  collectAttributions,
  decodeGoogleMapsPolyline,
  encodeGoogleMapsPolyline,
  freeze,
  httpsUrl,
  isGoogleMapsHost,
  isRecord,
  lngLatToMapsLatLng,
  mapsCircleBiasFromPoint,
  mapsDistanceMeters,
  mapsLatLngToLngLat,
  mapsViewportToBounds,
  mapsWaypointFromInput,
  nonEmptyText,
  normalizeGoogleMapsAttribution,
  normalizeGooglePlaceResource,
  parseGoogleDurationSeconds,
  pointsToMapsViewport,
  unwrapMapsMcpToolResult,
} from './maps-mcp-primitives.mjs'

export {
  GOOGLE_MAPS_ATTRIBUTION_TEXT,
  GOOGLE_MAPS_CONFIDENCE_LEVELS,
  GOOGLE_MAPS_EARTH_RADIUS_METERS,
  GOOGLE_MAPS_LOCAL_VIEW_IDS,
  GOOGLE_MAPS_MAX_CIRCLE_RADIUS_METERS,
  GOOGLE_MAPS_MCP_TOOLS,
  GOOGLE_MAPS_WALKING_BETA_WARNING,
  assertGoogleMapsSurfacePolicy,
  boundsToMapsViewport,
  decodeGoogleMapsPolyline,
  encodeGoogleMapsPolyline,
  lngLatToMapsLatLng,
  mapsCircleBiasFromPoint,
  mapsDistanceMeters,
  mapsLatLngToLngLat,
  mapsViewportToBounds,
  mapsWaypointFromInput,
  normalizeGoogleMapsAttribution,
  normalizeGooglePlaceResource,
  parseGoogleDurationSeconds,
  pointsToMapsViewport,
  unwrapMapsMcpToolResult,
}

const LINK_FIELDS = [
  ['placeUrl', 'place_url', 'placeUri', 'place_uri'], ['directionsUrl', 'directions_url', 'directionsUri', 'directions_uri'],
  ['reviewsUrl', 'reviews_url', 'reviewsUri', 'reviews_uri'], ['photosUrl', 'photos_url', 'photosUri', 'photos_uri'],
  ['writeAReviewUrl', 'write_a_review_url', 'writeAReviewUri', 'write_a_review_uri'],
]

function normalizeLinks(raw, fallbackPlaceUrl) {
  const out = {}
  if (raw !== undefined && raw !== null) {
    if (!isRecord(raw)) throw new TypeError('Expected googleMapsLinks object')
    for (const [camel, ...aliases] of LINK_FIELDS) {
      const value = [raw[camel], ...aliases.map(k => raw[k])].find(v => v !== undefined && v !== null)
      if (value !== undefined && value !== '') out[camel] = httpsUrl(value, `googleMapsLinks.${camel}`)
    }
  }
  if (!out.placeUrl && fallbackPlaceUrl !== undefined && fallbackPlaceUrl !== null && fallbackPlaceUrl !== '') {
    out.placeUrl = httpsUrl(fallbackPlaceUrl, 'googleMapsUri')
  }
  return freeze(out)
}

/** Projects a single Google Maps PlaceView into a frozen agentic-geo place record. */
export function projectMapsPlaceView(placeView, { index = null, detourSummary = null, labelForPlace } = {}) {
  if (!isRecord(placeView)) throw new TypeError('Expected a PlaceView object')
  const { id, resourceName } = normalizeGooglePlaceResource(placeView)
  const rawLoc = placeView.location ?? placeView.latLng ?? placeView.lat_lng
  const point = rawLoc !== undefined && rawLoc !== null ? mapsLatLngToLngLat(rawLoc) : null
  const viewport = placeView.viewport !== undefined && placeView.viewport !== null ? mapsViewportToBounds(placeView.viewport) : null
  const links = normalizeLinks(placeView.googleMapsLinks ?? placeView.google_maps_links, placeView.googleMapsUri ?? placeView.google_maps_uri)
  const attribution = normalizeGoogleMapsAttribution(placeView.attribution, { fallbackUrl: links.placeUrl ?? null })
  let detour = null
  if (detourSummary !== undefined && detourSummary !== null) {
    if (!isRecord(detourSummary)) throw new TypeError('Expected detourSummary object')
    const rawDuration = detourSummary.detourDuration ?? detourSummary.detour_duration
    const rawDistance = detourSummary.localizedDetourDistance ?? detourSummary.localized_detour_distance
    const hasDuration = rawDuration !== undefined && rawDuration !== null && rawDuration !== ''
    const hasDistance = rawDistance !== undefined && rawDistance !== null && rawDistance !== ''
    if (hasDuration || hasDistance) {
      const durationSeconds = hasDuration ? parseGoogleDurationSeconds(rawDuration) : null
      const durationText = hasDuration ? (typeof rawDuration === 'string' ? nonEmptyText(rawDuration, 'detourDuration') : `${durationSeconds}s`) : null
      detour = freeze({ durationText, durationSeconds, localizedDistance: hasDistance ? nonEmptyText(rawDistance, 'localizedDetourDistance') : null })
    }
  }
  const customLabel = typeof labelForPlace === 'function' ? labelForPlace(placeView, index) : undefined
  const rawDisplay = isRecord(placeView.displayName) ? placeView.displayName.text : placeView.displayName
  const fallbackName = typeof rawDisplay === 'string' && rawDisplay.trim()
    ? rawDisplay
    : typeof placeView.name === 'string' && !placeView.name.startsWith('places/')
      ? placeView.name
      : typeof placeView.title === 'string'
        ? placeView.title
        : attribution.sourceTitle !== GOOGLE_MAPS_ATTRIBUTION_TEXT ? attribution.sourceTitle : id
  const label = nonEmptyText(customLabel ?? fallbackName, 'place label')
  const citationIndex = Number.isInteger(index) && index >= 0 ? index : null
  return freeze({ id, resourceName, label, point, viewport, links, attribution, detour, citationIndex })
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
      photosUrl: p.links.photosUrl ?? null, writeAReviewUrl: p.links.writeAReviewUrl ?? null,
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

function parseSpanMetrics(item, label) {
  const rawDistance = item.distanceMeters !== undefined ? item.distanceMeters : item.distance_meters
  const hasDistance = rawDistance !== undefined && rawDistance !== null
  if (hasDistance && (typeof rawDistance !== 'number' || !Number.isFinite(rawDistance) || rawDistance < 0)) {
    throw new RangeError(`${label} distanceMeters must be a non-negative finite number`)
  }
  const rawDur = item.duration ?? item.staticDuration ?? item.static_duration
  const durationSeconds = rawDur !== undefined && rawDur !== null && rawDur !== '' ? parseGoogleDurationSeconds(rawDur) : null
  const durationText = durationSeconds !== null ? (typeof rawDur === 'string' ? nonEmptyText(rawDur, `${label}.duration`) : `${durationSeconds}s`) : null
  const polyPoly = isRecord(item.polyline) ? (item.polyline.encodedPolyline ?? item.polyline.encoded_polyline) : undefined
  const rawPoly = [item.encodedPolyline, item.encoded_polyline, polyPoly].find(v => v !== undefined && v !== null)
  const coordinates = rawPoly !== undefined ? freeze(decodeGoogleMapsPolyline(rawPoly)) : freeze([])
  return { distanceMeters: hasDistance ? cleanZero(rawDistance) : null, durationText, durationSeconds, coordinates }
}

function projectRouteSpan(item, label) {
  if (!isRecord(item)) throw new TypeError(`Expected ${label} object`)
  const startLoc = item.startLocation ?? item.start_location, endLoc = item.endLocation ?? item.end_location
  return {
    ...parseSpanMetrics(item, label),
    startPoint: startLoc !== undefined && startLoc !== null ? freeze(coerceToLngLat(startLoc)) : null,
    endPoint: endLoc !== undefined && endLoc !== null ? freeze(coerceToLngLat(endLoc)) : null,
  }
}

/** Projects a compute_routes response into decoded E5 [lng, lat] lines, GeoJSON, bounds, and WALK beta warning. */
export function projectComputeRoutesResponse(payload, { travelMode } = {}) {
  const data = unwrapMapsMcpToolResult(payload)
  if (!Array.isArray(data.routes)) throw new TypeError('compute_routes response requires a routes array')
  const inferredMode = typeof data.walkingBetaWarning === 'string' && data.walkingBetaWarning.trim() ? 'WALK' : 'DRIVE'
  const rawMode = nonEmptyText(travelMode ?? data.travelMode ?? data.travel_mode ?? inferredMode, 'travelMode').toUpperCase()
  const mode = rawMode === 'ROUTE_TRAVEL_MODE_UNSPECIFIED' ? 'DRIVE' : rawMode
  const routes = data.routes.map((route, index) => {
    if (!isRecord(route)) throw new TypeError('Expected route object')
    const { distanceMeters, durationText, durationSeconds, coordinates } = parseSpanMetrics(route, 'Route')
    const bounds = coordinates.length
      ? geographicBounds(coordinates)
      : (route.viewport !== undefined && route.viewport !== null ? mapsViewportToBounds(route.viewport) : null)
    const attribution = normalizeGoogleMapsAttribution(route.attribution)
    const retrievalToken = route.retrievalToken ?? route.retrieval_token
    const legs = Array.isArray(route.legs) ? freeze(route.legs.map(leg => freeze({
      ...projectRouteSpan(leg, 'Route leg'),
      steps: Array.isArray(leg?.steps) ? freeze(leg.steps.map(step => freeze(projectRouteSpan(step, 'Route step')))) : freeze([]),
    }))) : freeze([])
    return freeze({
      id: `route-${index}`, index, distanceMeters, durationText, durationSeconds, coordinates, bounds, legs, attribution,
      hasEphemeralRetrievalToken: typeof retrievalToken === 'string' && retrievalToken.length > 0,
    })
  })
  const drawable = routes.filter(r => r.coordinates.length >= 2)
  const lines = freeze(drawable.map(r => r.coordinates))
  const allVertices = routes.flatMap(r => r.coordinates.length ? r.coordinates : (r.bounds ?? []))
  const bounds = allVertices.length ? geographicBounds(allVertices) : null
  const { attributions, creditText } = collectAttributions([data.attribution, ...routes.map(r => r.attribution)])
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

const TOP_WEATHER_KEYS = [
  'weatherCondition', 'weather_condition', 'temperature', 'feelsLikeTemperature', 'feels_like_temperature',
  'maxTemperature', 'max_temperature', 'minTemperature', 'min_temperature', 'precipitation', 'wind',
  'sunEvents', 'sun_events', 'moonEvents', 'moon_events', 'relativeHumidity', 'relative_humidity', 'uvIndex', 'uv_index',
]

/** Projects a lookup_weather response with location coordinates and domain attributions. */
export function projectLookupWeatherResponse(payload, { id = 'weather-location', label } = {}) {
  const data = unwrapMapsMcpToolResult(payload)
  const rawLoc = data.returnedLocation ?? data.returned_location
  let point = null, placeId = null, address = null
  if (rawLoc !== undefined && rawLoc !== null) {
    if (!isRecord(rawLoc)) throw new TypeError('Expected returnedLocation object')
    const latLng = rawLoc.latLng !== undefined ? rawLoc.latLng : rawLoc.lat_lng
    const rawPid = rawLoc.placeId !== undefined ? rawLoc.placeId : rawLoc.place_id
    if (latLng !== undefined && latLng !== null) point = mapsLatLngToLngLat(latLng)
    else if (rawLoc.pointLngLat !== undefined && rawLoc.pointLngLat !== null) point = freeze(coerceToLngLat(rawLoc.pointLngLat))
    if (rawPid !== undefined && rawPid !== null && rawPid !== '') placeId = normalizeGooglePlaceResource(rawPid).id
    if (rawLoc.address !== undefined && rawLoc.address !== null && rawLoc.address !== '') {
      address = nonEmptyText(rawLoc.address, 'returnedLocation.address')
    }
  }
  const rawTz = data.timeZone ?? data.time_zone
  const timeZone = typeof rawTz === 'string' && rawTz.trim()
    ? rawTz.trim()
    : (isRecord(rawTz) && typeof rawTz.id === 'string' && rawTz.id.trim() ? rawTz.id.trim() : null)
  const hasTopWeather = TOP_WEATHER_KEYS.some(key => data[key] !== undefined && data[key] !== null)
  const weather = isRecord(data.weather) ? data.weather : (hasTopWeather ? data : null)
  const airQuality = isRecord(data.airQuality ?? data.air_quality) ? (data.airQuality ?? data.air_quality) : null
  const pollen = isRecord(data.pollen) ? data.pollen : null
  const { attributions, creditText } = collectAttributions(
    [data.attribution, weather?.attribution, airQuality?.attribution, pollen?.attribution].filter(Boolean),
  )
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
      const idx = Number(key)
      if (idx >= entries.length) throw new RangeError('failedRequests index out of range')
      failures.set(idx, freeze({ code: status.code, message: typeof status.message === 'string' ? status.message : '' }))
    }
  }
  const rawSaveUrl = data.saveToMapsUrl ?? data.save_to_maps_url
  let saveToMapsUrl = null
  if (rawSaveUrl !== undefined && rawSaveUrl !== null && rawSaveUrl !== '') {
    saveToMapsUrl = httpsUrl(rawSaveUrl, 'saveToMapsUrl')
    const host = new URL(saveToMapsUrl).hostname.toLowerCase()
    if (!isGoogleMapsHost(host)) throw new RangeError('saveToMapsUrl must target a Google Maps host')
  }
  const items = entries.map((rawEntry, index) => {
    const entry = rawEntry === '' ? {} : rawEntry
    if (!isRecord(entry)) throw new TypeError('Expected resolution entry object')
    if (includeConfidence && entry.entity !== undefined && entry.entity !== null && !isRecord(entry.entity)) {
      throw new TypeError('Expected resolve_names entity object')
    }
    const gatewayProjected = typeof entry.resolved === 'boolean' && (data.provider === 'google-maps' || 'resourceName' in entry)
    const placeRef = includeConfidence
      ? (isRecord(entry.entity) ? entry.entity.place : (gatewayProjected && entry.resolved ? (entry.place ?? entry.resourceName ?? entry.id) : undefined))
      : (entry.place ?? (gatewayProjected && entry.resolved ? (entry.resourceName ?? entry.id) : undefined))
    const resolved = placeRef !== undefined && placeRef !== null && placeRef !== ''
    const parsed = resolved ? normalizeGooglePlaceResource(placeRef) : null
    let confidence = null
    if (includeConfidence && entry.confidence !== undefined && entry.confidence !== null) {
      if (typeof entry.confidence !== 'string' || !GOOGLE_MAPS_CONFIDENCE_LEVELS.includes(entry.confidence)) {
        throw new RangeError('Invalid resolve_names confidence value')
      }
      if (resolved) confidence = entry.confidence
    }
    let itemError = failures.get(index) ?? null
    if (!resolved && itemError === null && entry.error !== undefined && entry.error !== null) {
      if (!isRecord(entry.error) || !Number.isInteger(entry.error.code)) throw new TypeError('Invalid resolution entry error')
      itemError = freeze({ code: entry.error.code, message: typeof entry.error.message === 'string' ? entry.error.message : '' })
    }
    return freeze({
      index, resolved, id: parsed?.id ?? null, resourceName: parsed?.resourceName ?? null,
      ...(includeConfidence ? { confidence } : {}),
      error: resolved ? null : itemError,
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

function uniqueById(items) {
  const seen = new Set(), out = []
  for (const item of items) {
    if (!seen.has(item.id)) { seen.add(item.id); out.push(item) }
  }
  return out
}

function collectResolutionMeta(namesProjection, urlsProjection) {
  const batch = [namesProjection, urlsProjection].filter(Boolean)
  const resolvedPlaceIds = freeze([...new Set(batch.flatMap(b => b.resolvedIds ?? []))])
  const saveToMapsUrls = freeze([...new Set(batch.map(b => b.saveToMapsUrl).filter(Boolean))])
  return { resolvedPlaceIds, saveToMapsUrls }
}

/** Composes projected Google Maps MCP places, routes, weather, and resolutions into a compliant SVG view scene. */
export function toMapsSvgScene({
  label, placesProjection = null, alongRouteProjection = null, routesProjection = null, weatherProjection = null,
  namesProjection = null, urlsProjection = null, viewId = '2d-svg', allowGoogleBasemap = false,
}) {
  assertGoogleMapsSurfacePolicy(viewId, { allowGoogleBasemap })
  const sceneLabel = nonEmptyText(label, 'scene label')
  const places = uniqueById([
    ...(placesProjection?.svgPlaces ?? []),
    ...(alongRouteProjection?.svgPlaces ?? []),
    ...(weatherProjection?.svgPlace ? [weatherProjection.svgPlace] : []),
  ])
  const lines = [...(routesProjection?.lines ?? [])]
  const coords = [...places.map(p => p.point), ...lines.flat()]
  const { attributions, creditText } = collectAttributions([
    ...(placesProjection?.attributions ?? []), ...(alongRouteProjection?.attributions ?? []),
    ...(routesProjection?.attributions ?? []), ...(weatherProjection?.attributions ?? []),
  ])
  const { resolvedPlaceIds, saveToMapsUrls } = collectResolutionMeta(namesProjection, urlsProjection)
  return freeze({
    label: sceneLabel, places: freeze(places), lines: freeze(lines),
    bounds: coords.length ? geographicBounds(coords) : null,
    attributions, creditText, walkingBetaWarning: routesProjection?.walkingBetaWarning ?? null,
    resolvedPlaceIds, saveToMapsUrls,
  })
}

/** Composes local land/area geometry with projected Google Maps MCP routes and places for offline-directory rendering. */
export function toMapsDirectoryPack({
  land, areas, routesProjection = null, placesProjection = null, alongRouteProjection = null, weatherProjection = null,
  namesProjection = null, urlsProjection = null, labelProperty, groupProperty, groupFills,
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
  const placeFeatures = uniqueById([
    ...(placesProjection?.featureCollection?.features ?? []),
    ...(alongRouteProjection?.featureCollection?.features ?? []),
    ...(weatherProjection?.feature ? [weatherProjection.feature] : []),
  ])
  const coords = [
    ...uniqueById([
      ...(placesProjection?.svgPlaces ?? []),
      ...(alongRouteProjection?.svgPlaces ?? []),
      ...(weatherProjection?.svgPlace ? [weatherProjection.svgPlace] : []),
    ]).map(p => p.point),
    ...(routesProjection?.lines?.flat() ?? []),
  ]
  const { attributions, creditText } = collectAttributions([
    ...(placesProjection?.attributions ?? []), ...(alongRouteProjection?.attributions ?? []),
    ...(routesProjection?.attributions ?? []), ...(weatherProjection?.attributions ?? []),
  ])
  const placesFeatureCollection = freeze({
    type: 'FeatureCollection', attribution: creditText, features: freeze(placeFeatures),
  })
  const { resolvedPlaceIds, saveToMapsUrls } = collectResolutionMeta(namesProjection, urlsProjection)
  return freeze({
    pack, placesFeatureCollection, bounds: coords.length ? geographicBounds(coords) : null,
    attributions, creditText, walkingBetaWarning: routesProjection?.walkingBetaWarning ?? null,
    resolvedPlaceIds, saveToMapsUrls,
  })
}
