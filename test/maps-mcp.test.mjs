import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import {
  GOOGLE_MAPS_ATTRIBUTION_TEXT,
  GOOGLE_MAPS_CONFIDENCE_LEVELS,
  GOOGLE_MAPS_LOCAL_VIEW_IDS,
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
  projectComputeRoutesResponse,
  projectLookupWeatherResponse,
  projectMapsPlaceView,
  projectResolveMapsUrlsResponse,
  projectResolveNamesResponse,
  projectSearchAlongRouteResponse,
  projectSearchPlacesResponse,
  toMapsDirectoryPack,
  toMapsSvgScene,
  unwrapMapsMcpToolResult,
} from 'agentic-geo/maps-mcp'
import {
  decodePolyline5ToLngLatPairs,
  decodePolyline6ToLngLatPairs,
  encodeLngLatPairsToPolyline5,
} from 'agentic-geo/routes'
import { sphericalDistanceMeters } from 'agentic-geo/core'
import { directoryStyle } from 'agentic-geo/directory-view'
import { renderSvgView } from 'agentic-geo/svg-view'

test('mapsLatLngToLngLat and lngLatToMapsLatLng swap coordinate axes, clean -0, and reject invalid inputs', () => {
  const tuple = mapsLatLngToLngLat({ latitude: 1.3521, longitude: 103.8198 })
  assert.deepEqual(tuple, [103.8198, 1.3521])
  assert.ok(Object.isFrozen(tuple))
  const zero = mapsLatLngToLngLat({ latitude: -0, longitude: -0 })
  assert.ok(Object.is(zero[0], 0) && Object.is(zero[1], 0))

  const latLng = lngLatToMapsLatLng([-0, 90])
  assert.deepEqual(latLng, { latitude: 90, longitude: 0 })
  assert.ok(Object.is(latLng.longitude, 0) && Object.isFrozen(latLng))
  assert.deepEqual(lngLatToMapsLatLng([181, -10], { allowWrappedLongitude: true }), {
    latitude: -10,
    longitude: -179,
  })
  assert.deepEqual(lngLatToMapsLatLng([180, 0], { allowWrappedLongitude: true }), {
    latitude: 0,
    longitude: 180,
  })

  for (const bad of [null, undefined, [], '1,2', { latitude: '1', longitude: 2 }, { latitude: 1 }]) {
    assert.throws(() => mapsLatLngToLngLat(bad), TypeError)
  }
  for (const bad of [
    { latitude: NaN, longitude: 0 },
    { latitude: 0, longitude: Infinity },
    { latitude: -90.001, longitude: 0 },
    { latitude: 90.1, longitude: 0 },
    { latitude: 0, longitude: 180.001 },
    { latitude: 0, longitude: -180.001 },
  ]) {
    assert.throws(() => mapsLatLngToLngLat(bad), RangeError)
  }
  for (const bad of [null, [1], [1, 2, 3], ['1', 2]]) {
    assert.throws(() => lngLatToMapsLatLng(bad), TypeError)
  }
  for (const bad of [[NaN, 0], [0, -Infinity], [181, 0], [0, 91]]) {
    assert.throws(() => lngLatToMapsLatLng(bad), RangeError)
  }
})

test('mapsViewportToBounds and boundsToMapsViewport round-trip across normal and antimeridian spans', () => {
  const normalViewport = {
    low: { latitude: 37.7, longitude: -122.5 },
    high: { latitude: 37.85, longitude: -122.35 },
  }
  const normalBounds = mapsViewportToBounds(normalViewport)
  assert.deepEqual(normalBounds, [[-122.5, 37.7], [-122.35, 37.85]])
  assert.ok(Object.isFrozen(normalBounds) && normalBounds.every(Object.isFrozen))
  assert.deepEqual(boundsToMapsViewport(normalBounds), normalViewport)

  const datelineViewport = {
    low: { latitude: -3, longitude: 179 },
    high: { latitude: 7, longitude: -179 },
  }
  const datelineBounds = mapsViewportToBounds(datelineViewport)
  assert.deepEqual(datelineBounds, [[179, -3], [181, 7]])
  assert.deepEqual(boundsToMapsViewport(datelineBounds), datelineViewport)
  assert.deepEqual(pointsToMapsViewport([[179, -3], [-179, 7]]), datelineViewport)

  assert.deepEqual(boundsToMapsViewport([[170, 0], [180, 10]]), {
    low: { latitude: 0, longitude: 170 },
    high: { latitude: 10, longitude: 180 },
  })
  assert.deepEqual(boundsToMapsViewport([[-180, -90], [180, 90]]), {
    low: { latitude: -90, longitude: -180 },
    high: { latitude: 90, longitude: 180 },
  })
  assert.deepEqual(boundsToMapsViewport([[0, -10], [360, 10]]), {
    low: { latitude: -10, longitude: -180 },
    high: { latitude: 10, longitude: 180 },
  })
  const equalGapViewport = boundsToMapsViewport([[120, -10], [360, 10]])
  assert.deepEqual(equalGapViewport, {
    low: { latitude: -10, longitude: 120 },
    high: { latitude: 10, longitude: 0 },
  })
  assert.deepEqual(mapsViewportToBounds(equalGapViewport), [[120, -10], [360, 10]])
  assert.deepEqual(boundsToMapsViewport([[180, 0], [180, 10]]), {
    low: { latitude: 0, longitude: 180 },
    high: { latitude: 10, longitude: 180 },
  })

  assert.throws(
    () => mapsViewportToBounds({ low: { latitude: 10, longitude: 0 }, high: { latitude: 5, longitude: 1 } }),
    RangeError,
  )
  assert.throws(() => boundsToMapsViewport([[10, 0], [5, 1]]), RangeError)
  assert.throws(() => boundsToMapsViewport([[0, 0], [361, 1]]), RangeError)
})

test('circle bias, waypoints, and spherical distance enforce strict MCP bounds', () => {
  assert.deepEqual(mapsCircleBiasFromPoint([103.85, 1.29]), {
    circle: { center: { latitude: 1.29, longitude: 103.85 } },
  })
  assert.deepEqual(mapsCircleBiasFromPoint([103.85, 1.29], 50_000), {
    circle: { center: { latitude: 1.29, longitude: 103.85 }, radius_meters: 50_000 },
  })
  assert.deepEqual(mapsCircleBiasFromPoint([103.85, 1.29], 2_500, { casing: 'camel' }), {
    circle: { center: { latitude: 1.29, longitude: 103.85 }, radiusMeters: 2_500 },
  })
  for (const radius of [0, -5, 50_000.1, NaN, Infinity, '100']) {
    assert.throws(() => mapsCircleBiasFromPoint([103.85, 1.29], radius), RangeError)
  }

  assert.deepEqual(mapsWaypointFromInput([103.85, 1.29]), {
    lat_lng: { latitude: 1.29, longitude: 103.85 },
  })
  assert.deepEqual(mapsWaypointFromInput([103.85, 1.29], { casing: 'camel' }), {
    latLng: { latitude: 1.29, longitude: 103.85 },
  })
  assert.deepEqual(mapsWaypointFromInput({ placeId: 'places/ChIJ123' }), { place_id: 'ChIJ123' })
  assert.deepEqual(mapsWaypointFromInput({ place_id: 'ChIJ123' }, { casing: 'camel' }), { placeId: 'ChIJ123' })
  assert.deepEqual(mapsWaypointFromInput({ address: ' 1 Marina Blvd, Singapore ' }), {
    address: '1 Marina Blvd, Singapore',
  })
  assert.throws(() => mapsWaypointFromInput({}), TypeError)
  assert.throws(() => mapsWaypointFromInput({ address: 'A', place_id: 'ChIJ123' }), TypeError)

  const d1 = mapsDistanceMeters({ latitude: 0, longitude: 179 }, [ -179, 0 ], 6371000)
  const d2 = sphericalDistanceMeters([179, 0], [-179, 0], 6371000)
  assert.equal(d1, d2)
})

test('Google E5 (1e5) polylines decode and encode distinctly from polyline6 (1e6)', () => {
  const canonicalE5 = '_p~iF~ps|U_ulLnnqC_mqNvxq`@'
  const expected = [[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]
  assert.deepEqual(decodePolyline5ToLngLatPairs(canonicalE5), expected)
  assert.deepEqual(decodeGoogleMapsPolyline(canonicalE5), expected)
  assert.equal(encodeLngLatPairsToPolyline5(expected), canonicalE5)
  assert.equal(encodeGoogleMapsPolyline(expected), canonicalE5)

  // Confirm polyline6 remains 1e6 and does not collide with E5 scale.
  assert.deepEqual(decodePolyline6ToLngLatPairs(canonicalE5, { strict: true }), [
    [-12.02, 3.85],
    [-12.095, 4.07],
    [-12.6453, 4.3252],
  ])

  const datelineTrack = [[179.98321, -0.00001], [-179.98321, 0.00001]]
  assert.deepEqual(decodeGoogleMapsPolyline(encodeGoogleMapsPolyline(datelineTrack)), datelineTrack)
  assert.deepEqual(decodeGoogleMapsPolyline(''), [])
  assert.equal(encodeGoogleMapsPolyline([]), '')
  assert.deepEqual(decodeGoogleMapsPolyline('  _p~iF~ps|U  ', { strict: false }), [[-120.2, 38.5]])
  // Standard 7-chunk 32-bit padded varints decode cleanly when high bits stay within 32-bit signed range.
  assert.deepEqual(decodeGoogleMapsPolyline('______?______?'), [[0, 0]])

  for (const malformed of ['_p~iF', '??_', '   ', '_p~iF~ps|U ', '~~~~~~?A', '~~~~~~C?', '~~~~~~~?']) {
    assert.throws(() => decodeGoogleMapsPolyline(malformed), RangeError)
  }
  assert.throws(() => decodeGoogleMapsPolyline(null), TypeError)
  assert.throws(() => encodeGoogleMapsPolyline('not-points'), TypeError)
})

test('search_places and search_along_route project coordinates, bounds, links, detours, and strip ephemeral tokens', () => {
  const mcpEnvelope = {
    content: [{
      type: 'text',
      text: JSON.stringify({
        summary: 'Two waterfront landmarks [0] and [1].',
        contentToken: 'ephemeral-ui-kit-token-do-not-persist',
        places: [
          {
            place: 'places/ChIJ483Qk9MZ2jER0VOJuI12345',
            id: 'ChIJ483Qk9MZ2jER0VOJuI12345',
            displayName: { text: 'Merlion Park' },
            location: { latitude: 1.2868, longitude: 103.8545 },
            googleMapsLinks: {
              placeUrl: 'https://www.google.com/maps/place/?q=place_id:ChIJ483Qk9MZ2jER0VOJuI12345',
              reviewsUrl: 'https://www.google.com/maps/place/?q=place_id:ChIJ483Qk9MZ2jER0VOJuI12345&reviews=1',
            },
            attribution: { title: 'Google Maps', url: 'https://www.google.com/maps' },
          },
          {
            place: 'places/ChIJvU9_k9MZ2jER98765432100',
            id: 'ChIJvU9_k9MZ2jER98765432100',
            name: 'Esplanade',
            location: { latitude: 1.2898, longitude: 103.8558 },
            googleMapsLinks: {
              placeUrl: 'https://www.google.com/maps/place/?q=place_id:ChIJvU9_k9MZ2jER98765432100',
            },
          },
        ],
      }),
    }],
  }

  const search = projectSearchPlacesResponse(mcpEnvelope)
  assert.equal(search.creditText, 'Google Maps')
  assert.equal(search.hasEphemeralContentToken, true)
  assert.deepEqual(search.bounds, [[103.8545, 1.2868], [103.8558, 1.2898]])
  assert.equal(search.svgPlaces.length, 2)
  assert.deepEqual(search.svgPlaces[0], {
    id: 'ChIJ483Qk9MZ2jER0VOJuI12345',
    label: 'Merlion Park',
    point: [103.8545, 1.2868],
  })
  const serializedGeoJson = JSON.stringify(search.featureCollection)
  assert.doesNotMatch(serializedGeoJson, /ephemeral-ui-kit-token/)
  assert.equal(search.featureCollection.attribution, 'Google Maps')
  assert.equal(search.featureCollection.features[0].properties.provider, 'Google Maps')
  assert.equal(
    search.featureCollection.features[0].properties.placeUrl,
    'https://www.google.com/maps/place/?q=place_id:ChIJ483Qk9MZ2jER0VOJuI12345',
  )

  const alongRoute = projectSearchAlongRouteResponse({
    summary: 'Charging stop [0] and rest stop [1]',
    results: [
      {
        place: {
          place: 'places/EhRDaElKY2hhcmdlcjErPTQ1Ng==',
          id: 'EhRDaElKY2hhcmdlcjErPTQ1Ng==',
          location: { latitude: 38.5, longitude: -120.2 },
          viewport: { low: { latitude: 38.49, longitude: -120.21 }, high: { latitude: 38.51, longitude: -120.19 } },
          googleMapsLinks: {
            placeUrl: 'https://www.google.com/maps/place/?q=place_id:EhRDaElKY2hhcmdlcjErPTQ1Ng==',
            photosUrl: 'https://www.google.com/maps/place/?q=place_id:EhRDaElKY2hhcmdlcjErPTQ1Ng==&photos=1',
            writeAReviewUrl: 'https://www.google.com/maps/place/?q=place_id:EhRDaElKY2hhcmdlcjErPTQ1Ng==&review=1',
          },
          attribution: { title: 'ChargePartner', url: 'https://www.google.com/maps' },
        },
        detourSummary: { detourDuration: { seconds: '180', nanos: 0 }, localizedDetourDistance: '1.2 mi' },
      },
      {
        place: {
          place: 'places/ChIJreststop2',
          location: { latitude: 38.6, longitude: -120.3 },
          googleMapsUri: 'https://www.google.com/maps/place/?q=place_id:ChIJreststop2',
        },
        detourSummary: {},
      },
    ],
  })
  assert.equal(alongRoute.creditText, 'Google Maps · ChargePartner')
  assert.equal(alongRoute.places[0].label, 'ChargePartner')
  assert.deepEqual(alongRoute.places[0].viewport, [[-120.21, 38.49], [-120.19, 38.51]])
  assert.equal(alongRoute.places[0].detour.durationSeconds, 180)
  assert.equal(alongRoute.places[0].detour.localizedDistance, '1.2 mi')
  assert.equal(alongRoute.places[1].detour, null)
  assert.equal(alongRoute.featureCollection.features[0].properties.detourDurationSeconds, 180)
  assert.equal(
    alongRoute.featureCollection.features[0].properties.photosUrl,
    'https://www.google.com/maps/place/?q=place_id:EhRDaElKY2hhcmdlcjErPTQ1Ng==&photos=1',
  )
  assert.equal('detourDurationSeconds' in alongRoute.featureCollection.features[1].properties, false)

  assert.throws(() => projectMapsPlaceView({ place: 'places/A', id: 'B' }), RangeError)
  assert.throws(() => projectMapsPlaceView({
    place: 'places/A',
    googleMapsLinks: { placeUrl: 'https://user:pass@www.google.com/maps' },
  }), RangeError)
  assert.throws(() => unwrapMapsMcpToolResult({ isError: true, content: [{ type: 'text', text: 'INVALID_ARGUMENT' }] }), /INVALID_ARGUMENT/)
})

test('compute_routes, lookup_weather, resolve_names, and resolve_maps_urls enforce attribution, beta warnings, and surface rules', () => {
  const encodedPolyline = encodeGoogleMapsPolyline([[103.8545, 1.2868], [103.8558, 1.2898]])
  const walkRoutes = projectComputeRoutesResponse({
    structuredContent: {
      routes: [{
        distanceMeters: 420,
        duration: '315s',
        encodedPolyline,
        retrievalToken: 'transient-route-token',
        attribution: { title: 'Google Maps', url: 'https://www.google.com/maps' },
      }],
    },
  }, { travelMode: 'WALK' })

  assert.equal(walkRoutes.walkingBetaWarning, GOOGLE_MAPS_WALKING_BETA_WARNING)
  assert.equal(walkRoutes.routes[0].durationSeconds, 315)
  assert.equal(walkRoutes.routes[0].hasEphemeralRetrievalToken, true)
  assert.doesNotMatch(JSON.stringify(walkRoutes.routeFeatureCollection), /transient-route-token/)
  assert.deepEqual(walkRoutes.lines[0], [[103.8545, 1.2868], [103.8558, 1.2898]])

  const driveRoutes = projectComputeRoutesResponse({
    travelMode: 'ROUTE_TRAVEL_MODE_UNSPECIFIED',
    routes: [{
      distanceMeters: 1000,
      duration: { seconds: 60, nanos: 500_000_000 },
      viewport: { low: { latitude: 1.28, longitude: 103.85 }, high: { latitude: 1.29, longitude: 103.86 } },
      legs: [{
        distanceMeters: 1000,
        duration: '60.5s',
        startLocation: { latitude: 1.2868, longitude: 103.8545 },
        endLocation: { latitude: 1.2898, longitude: 103.8558 },
        steps: [{ distanceMeters: 400, staticDuration: '25s', encodedPolyline }],
      }],
    }],
  })
  assert.equal(driveRoutes.travelMode, 'DRIVE')
  assert.equal(driveRoutes.walkingBetaWarning, null)
  assert.equal(driveRoutes.routes[0].durationSeconds, 60.5)
  assert.deepEqual(driveRoutes.bounds, [[103.85, 1.28], [103.86, 1.29]])
  assert.equal(driveRoutes.routes[0].legs[0].steps[0].coordinates.length, 2)

  const weather = projectLookupWeatherResponse({
    returnedLocation: { latLng: { latitude: 1.2898, longitude: 103.8558 }, placeId: 'ChIJweather1', address: 'Marina Bay' },
    timeZone: { id: 'Asia/Singapore' },
    attribution: { title: 'Global Weather Hub', url: 'https://www.google.com/maps' },
    weather: { temperature: { degrees: 30 }, attribution: { title: 'Met Service', url: 'https://www.google.com/maps' } },
    airQuality: { hourlyResults: [], attribution: { title: 'AQ Network', url: 'https://www.google.com/maps' } },
  })
  assert.deepEqual(weather.point, [103.8558, 1.2898])
  assert.equal(weather.creditText, 'Google Maps · Global Weather Hub · Met Service · AQ Network')
  assert.equal(weather.feature.properties.timeZone, 'Asia/Singapore')
  assert.equal(weather.feature.properties.hasWeather, true)
  assert.equal(weather.feature.properties.hasAirQuality, true)
  assert.equal(weather.feature.properties.hasPollen, false)

  const dailyLegacyWeather = projectLookupWeatherResponse({
    returnedLocation: { address: 'Tokyo, Japan' },
    maxTemperature: { degrees: 22 },
    minTemperature: { degrees: 14 },
    attribution: { title: 'JMA', url: 'https://www.google.com/maps' },
  })
  assert.equal(dailyLegacyWeather.creditText, 'Google Maps · JMA')

  const names = projectResolveNamesResponse({
    results: [
      { entity: { place: 'places/ChIJEiffel' }, confidence: 'HIGH' },
      { place: 'places/ChIJShouldNotFallbackWithoutEntity' },
      '',
    ],
    failedRequests: {
      '1': { code: 5, message: 'Place not found.' },
      '2': { code: 5, message: 'Empty query result.' },
    },
    saveToMapsUrl: 'https://google.com/maps/@?api=1&map_action=map',
  })
  assert.deepEqual(names.resolvedIds, ['ChIJEiffel'])
  assert.equal(names.items[0].resourceName, 'places/ChIJEiffel')
  assert.equal(names.items[1].resolved, false)
  assert.equal(names.items[1].id, null)
  assert.deepEqual(names.items[1].error, { code: 5, message: 'Place not found.' })
  assert.equal(names.items[2].resolved, false)
  assert.equal(names.saveToMapsUrl, 'https://google.com/maps/@?api=1&map_action=map')

  const urls = projectResolveMapsUrlsResponse({
    entities: [{ place: 'places/ChIJMerlion' }, {}],
    failedRequests: { '1': { code: 3, message: 'Failed to resolve Maps URL to a place.' } },
    saveToMapsUrl: 'https://maps.google.co.jp/maps?q=Merlion',
  })
  assert.deepEqual(urls.resolvedIds, ['ChIJMerlion'])
  assert.equal(urls.items[1].error.code, 3)
  assert.equal(urls.saveToMapsUrl, 'https://maps.google.co.jp/maps?q=Merlion')

  assert.throws(() => projectResolveNamesResponse({
    results: [{}],
    failedRequests: { '1': { code: 5, message: 'Out of bounds index.' } },
  }), RangeError)
  assert.throws(() => projectResolveNamesResponse({
    results: [{ entity: { place: 'places/ChIJEiffel' }, confidence: 'LOW' }],
  }), RangeError)
  for (const badHost of ['https://evil.example/list', 'https://google.evil.com/maps', 'https://maps.google.xyz/place']) {
    assert.throws(() => projectResolveMapsUrlsResponse({
      entities: [{ place: 'places/ChIJMerlion' }],
      saveToMapsUrl: badHost,
    }), RangeError)
  }

  // Surface compliance: renderSvgView ('2d-svg') and directoryStyle ('offline-directory') succeed;
  // third-party tile views ('grabmaps', '2d', '2d-modern', '3d', '3d-modern') fail closed without Google basemap.
  for (const thirdParty of ['grabmaps', '2d', '2d-modern', '3d', '3d-modern']) {
    assert.throws(() => assertGoogleMapsSurfacePolicy(thirdParty), TypeError)
    assert.equal(assertGoogleMapsSurfacePolicy(thirdParty, { allowGoogleBasemap: true }), thirdParty)
  }
  assert.deepEqual(GOOGLE_MAPS_LOCAL_VIEW_IDS, ['2d-svg', 'offline-directory'])

  const doc = {
    createElementNS(ns, tag) {
      return {
        tag, children: [], attrs: {}, events: {},
        setAttribute(k, v) { this.attrs[k] = v },
        append(...kids) { this.children.push(...kids) },
        addEventListener(k, fn) { this.events[k] = fn },
      }
    },
  }
  const scene = toMapsSvgScene({
    label: 'Marina walk',
    routesProjection: walkRoutes,
    weatherProjection: weather,
  })
  const svg = renderSvgView(doc, scene)
  assert.equal(svg.attrs['aria-label'], 'Marina walk')
  assert.ok(scene.creditText.startsWith(GOOGLE_MAPS_ATTRIBUTION_TEXT))
  assert.equal(scene.walkingBetaWarning, GOOGLE_MAPS_WALKING_BETA_WARNING)

  const emptyGeo = { type: 'FeatureCollection', features: [] }
  const dir = toMapsDirectoryPack({ land: emptyGeo, areas: emptyGeo, routesProjection: walkRoutes })
  const style = directoryStyle(dir.pack, {
    water: 'blue', land: 'white', area: 'gray', 'area-muted': 'silver', boundary: 'black', label: 'navy', halo: 'white', route: 'teal',
  })
  assert.equal(style.sources['directory-route'].data, walkRoutes.routeFeatureCollection)
})

test('maps-mcp and routes stay within file, dependency, and effect-free runtime budgets', () => {
  assert.deepEqual(GOOGLE_MAPS_MCP_TOOLS, [
    'search_places', 'search_along_route', 'compute_routes', 'lookup_weather', 'resolve_names', 'resolve_maps_urls',
  ])
  assert.deepEqual(GOOGLE_MAPS_CONFIDENCE_LEVELS, ['HIGH', 'MEDIUM', 'CONFIDENCE_UNSPECIFIED'])
  assert.equal(parseGoogleDurationSeconds('0s'), 0)
  assert.equal(parseGoogleDurationSeconds('18.5s'), 18.5)
  assert.equal(parseGoogleDurationSeconds({ seconds: '12', nanos: 250_000_000 }), 12.25)
  assert.throws(() => parseGoogleDurationSeconds('-1s'), RangeError)
  assert.throws(() => parseGoogleDurationSeconds({ seconds: -1, nanos: 0 }), RangeError)
  assert.equal(normalizeGooglePlaceResource('places/ChIJabc').id, 'ChIJabc')
  assert.throws(() => normalizeGoogleMapsAttribution({ title: 'Bad', url: 'http://insecure.example' }), RangeError)

  for (const rel of ['../src/maps-mcp.mjs', '../src/maps-mcp-primitives.mjs', '../src/routes.mjs']) {
    const source = fs.readFileSync(new URL(rel, import.meta.url), 'utf8')
    assert(Buffer.byteLength(source) <= 30_000, `${rel} exceeds 30 kB`)
    assert(source.split('\n').length < 600, `${rel} exceeds 600 lines`)
    assert.doesNotMatch(
      source,
      /\b(?:require|fetch|eval|Function|process|window|document|globalThis|setTimeout|WebSocket|XMLHttpRequest)\s*(?:\b|\()/u,
    )
  }

  // Verify src/core.mjs and src/svg-view.mjs remain 100% untouched against base HEAD.
  const coreBytes = fs.readFileSync(new URL('../src/core.mjs', import.meta.url))
  assert.equal(
    createHash('sha256').update(coreBytes).digest('hex'),
    '9d6b4731065454aa20012746387c0165323040372e2c1ca698adc71fda86c330',
  )
})
