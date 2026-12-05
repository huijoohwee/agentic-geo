import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { readFile } from 'node:fs/promises'
import {
  GOOGLE_MAPS_ATTRIBUTION_TEXT,
  GOOGLE_MAPS_WALKING_BETA_WARNING,
  encodeGoogleMapsPolyline,
  projectComputeRoutesResponse,
  projectLookupWeatherResponse,
  projectResolveMapsUrlsResponse,
  projectResolveNamesResponse,
  projectSearchAlongRouteResponse,
  projectSearchPlacesResponse,
  toMapsDirectoryPack,
  toMapsSvgScene,
  unwrapMapsMcpToolResult,
} from 'agentic-geo/maps-mcp'
import { openMapLibreView, tryOpenOfflineDirectory } from 'agentic-geo/views'
import { directoryStyle, directorySvgLayers } from 'agentic-geo/directory-view'
import { renderSvgView } from 'agentic-geo/svg-view'

const PALETTE = {
  water: '#cfe8ff',
  land: '#f8fafc',
  area: '#e2e8f0',
  'area-muted': '#cbd5e1',
  boundary: '#64748b',
  label: '#0f172a',
  halo: '#ffffff',
  route: '#0284c7',
}

function makeMockSvgDoc() {
  return {
    createElementNS(ns, tag) {
      return {
        ns,
        tag,
        children: [],
        attrs: {},
        events: {},
        textContent: '',
        setAttribute(k, v) { this.attrs[k] = String(v) },
        append(...kids) { this.children.push(...kids) },
        addEventListener(k, fn) { this.events[k] = fn },
      }
    },
  }
}

test('E2E: gateway-projected envelopes (nullable fields, flattened resolutions, sources, WALK warning) round-trip cleanly', () => {
  const polyline = encodeGoogleMapsPolyline([
    [103.8545, 1.2868],
    [103.8558, 1.2898],
    [103.8601, 1.2834],
  ])

  // Mirrors exact output shapes of agentic-gateway projectGoogleMapsMcpResponse(tool, wire, args).
  const gatewaySearchPlaces = {
    provider: 'google-maps',
    tool: 'search_places',
    attribution: {
      text: 'Google Maps',
      translate: 'no',
      noWrap: true,
      sources: [{ title: 'Google Maps', url: null }],
    },
    summary: 'Merlion Park [0] and Marina Bay Sands [1]',
    contentToken: 'ephemeral-session-token',
    contentTokenEphemeral: true,
    places: [
      {
        id: 'ChIJ483Qk9MZ2jER0VOJuI12345',
        place: 'places/ChIJ483Qk9MZ2jER0VOJuI12345',
        resourceName: 'places/ChIJ483Qk9MZ2jER0VOJuI12345',
        location: { latitude: 1.2868, longitude: 103.8545 },
        pointLngLat: [103.8545, 1.2868],
        googleMapsLinks: {
          placeUrl: 'https://www.google.com/maps/place/?q=place_id:ChIJ483Qk9MZ2jER0VOJuI12345',
          directionsUrl: null,
          reviewsUrl: null,
          photosUrl: null,
          writeAReviewUrl: null,
        },
        attribution: { title: 'Google Maps', url: null },
      },
      {
        id: 'Ei1NYXJpbmEgQmF5IFNhbmRzLCBTaW5nYXBvcmU=',
        place: 'places/Ei1NYXJpbmEgQmF5IFNhbmRzLCBTaW5nYXBvcmU=',
        resourceName: 'places/Ei1NYXJpbmEgQmF5IFNhbmRzLCBTaW5nYXBvcmU=',
        location: { latitude: 1.2834, longitude: 103.8601 },
        pointLngLat: [103.8601, 1.2834],
        googleMapsLinks: null,
        attribution: null,
      },
    ],
  }

  const gatewayAlongRoute = {
    provider: 'google-maps',
    tool: 'search_along_route',
    attribution: {
      text: 'Google Maps',
      translate: 'no',
      noWrap: true,
      sources: [{ title: 'Esplanade Kopi', url: 'https://www.google.com/maps' }],
    },
    summary: 'Coffee stop [0] and duplicate Merlion [1]',
    contentToken: null,
    contentTokenEphemeral: false,
    results: [
      {
        place: {
          id: 'ChIJesplanadeKopi',
          place: 'places/ChIJesplanadeKopi',
          resourceName: 'places/ChIJesplanadeKopi',
          location: { latitude: 1.2898, longitude: 103.8558 },
          pointLngLat: [103.8558, 1.2898],
          googleMapsLinks: {
            placeUrl: 'https://www.google.com/maps/place/?q=place_id:ChIJesplanadeKopi',
            directionsUrl: 'https://www.google.com/maps/dir/?api=1&destination_place_id=ChIJesplanadeKopi',
            reviewsUrl: null,
            photosUrl: null,
            writeAReviewUrl: null,
          },
          attribution: { title: 'Esplanade Kopi', url: 'https://www.google.com/maps' },
        },
        detourSummary: { detourDuration: '95s', localizedDetourDistance: null },
      },
      {
        place: gatewaySearchPlaces.places[0],
        detourSummary: null,
      },
    ],
  }

  const gatewayWalkRoutes = {
    provider: 'google-maps',
    tool: 'compute_routes',
    attribution: {
      text: 'Google Maps',
      translate: 'no',
      noWrap: true,
      sources: [{ title: 'Google Maps', url: 'https://www.google.com/maps' }],
    },
    routes: [
      {
        distanceMeters: 1420,
        duration: '1080s',
        encodedPolyline: polyline,
        retrievalToken: null,
        attribution: { title: 'Google Maps', url: 'https://www.google.com/maps' },
      },
      {
        distanceMeters: null,
        duration: null,
        encodedPolyline: null,
        retrievalToken: null,
        attribution: null,
      },
    ],
    walkingBetaWarning: 'Walking routes are in beta and might sometimes be missing clear sidewalks or pedestrian paths.',
  }

  const gatewayWeather = {
    provider: 'google-maps',
    tool: 'lookup_weather',
    attribution: {
      text: 'Google Maps',
      translate: 'no',
      noWrap: true,
      sources: [{ title: 'NEA Singapore', url: 'https://www.google.com/maps' }],
    },
    returnedLocation: {
      latLng: { latitude: 1.2898, longitude: 103.8558 },
      pointLngLat: [103.8558, 1.2898],
      placeId: null,
      address: 'Marina Bay, Singapore',
    },
    timeZone: 'Asia/Singapore',
    weather: { temperature: { degrees: 31 }, attribution: { title: 'NEA Singapore', url: null } },
    airQuality: null,
    pollen: null,
  }

  const gatewayNames = {
    provider: 'google-maps',
    tool: 'resolve_names',
    attribution: { text: 'Google Maps', translate: 'no', noWrap: true, sources: [] },
    results: [
      {
        index: 0,
        resolved: true,
        id: 'ChIJ483Qk9MZ2jER0VOJuI12345',
        place: 'places/ChIJ483Qk9MZ2jER0VOJuI12345',
        resourceName: 'places/ChIJ483Qk9MZ2jER0VOJuI12345',
        confidence: 'HIGH',
        error: null,
      },
      {
        index: 1,
        resolved: false,
        id: null,
        place: null,
        resourceName: null,
        confidence: null,
        error: { code: 5, message: 'Place not found.' },
      },
    ],
    saveToMapsUrl: 'https://www.google.com/maps/@?api=1&map_action=map',
  }

  const gatewayUrls = {
    provider: 'google-maps',
    tool: 'resolve_maps_urls',
    attribution: { text: 'Google Maps', translate: 'no', noWrap: true, sources: [] },
    entities: [
      {
        index: 0,
        resolved: true,
        id: 'Ei1NYXJpbmEgQmF5IFNhbmRzLCBTaW5nYXBvcmU=',
        place: 'places/Ei1NYXJpbmEgQmF5IFNhbmRzLCBTaW5nYXBvcmU=',
        resourceName: 'places/Ei1NYXJpbmEgQmF5IFNhbmRzLCBTaW5nYXBvcmU=',
        error: null,
      },
      {
        index: 1,
        resolved: false,
        id: null,
        place: null,
        resourceName: null,
        error: { code: 3, message: 'Failed to resolve Maps URL to a place.' },
      },
    ],
    saveToMapsUrl: 'https://maps.app.goo.gl/savedShortlist123',
  }

  const placesProj = projectSearchPlacesResponse(gatewaySearchPlaces)
  const alongProj = projectSearchAlongRouteResponse(gatewayAlongRoute)
  const routesProj = projectComputeRoutesResponse(gatewayWalkRoutes)
  const weatherProj = projectLookupWeatherResponse(gatewayWeather, { id: 'sg-weather' })
  const namesProj = projectResolveNamesResponse(gatewayNames)
  const urlsProj = projectResolveMapsUrlsResponse(gatewayUrls)

  assert.equal(placesProj.places.length, 2)
  assert.equal(placesProj.places[0].attribution.nowrap, true)
  assert.equal(placesProj.places[0].attribution.noWrap, true)
  assert.equal(placesProj.places[0].attribution.translate, 'no')
  assert.equal(alongProj.places[0].detour.durationSeconds, 95)
  assert.equal(alongProj.places[0].detour.localizedDistance, null)

  // WALK warning inferred from gateway's walkingBetaWarning even without re-supplying travelMode.
  assert.equal(routesProj.travelMode, 'WALK')
  assert.equal(routesProj.walkingBetaWarning, GOOGLE_MAPS_WALKING_BETA_WARNING)
  assert.equal(routesProj.routes[1].distanceMeters, null)
  assert.deepEqual(routesProj.routes[1].coordinates, [])
  assert.equal(routesProj.lines.length, 1)

  assert.deepEqual(weatherProj.point, [103.8558, 1.2898])
  assert.equal(weatherProj.placeId, null)
  assert.equal(weatherProj.address, 'Marina Bay, Singapore')
  assert.equal(weatherProj.creditText, 'Google Maps · NEA Singapore')

  assert.deepEqual(namesProj.resolvedIds, ['ChIJ483Qk9MZ2jER0VOJuI12345'])
  assert.equal(namesProj.items[0].confidence, 'HIGH')
  assert.deepEqual(namesProj.items[1].error, { code: 5, message: 'Place not found.' })
  assert.deepEqual(urlsProj.resolvedIds, ['Ei1NYXJpbmEgQmF5IFNhbmRzLCBTaW5nYXBvcmU='])
  assert.deepEqual(urlsProj.items[1].error, { code: 3, message: 'Failed to resolve Maps URL to a place.' })

  // Unwraps JSON-RPC 2.0 wire envelopes and surfaces JSON-RPC / Google API errors cleanly.
  const unwrappedRpc = unwrapMapsMcpToolResult({
    jsonrpc: '2.0',
    id: 7,
    result: { content: [{ type: 'text', text: '{"routes":[]}' }] },
  })
  assert.deepEqual(unwrappedRpc, { routes: [] })
  assert.throws(
    () => unwrapMapsMcpToolResult({ jsonrpc: '2.0', id: 8, error: { code: -32602, message: 'Invalid params' } }),
    /Invalid params/,
  )
  assert.throws(
    () => unwrapMapsMcpToolResult({ error: { code: 429, message: 'Quota exceeded', status: 'RESOURCE_EXHAUSTED' } }),
    /Quota exceeded/,
  )
})

test('E2E: all 6 MCP tool projections compose into renderSvgView and offline-directory MapLibre views', async () => {
  const loadData = async name => JSON.parse(await readFile(new URL(import.meta.resolve('agentic-geo/data/' + name)), 'utf8'))
  const areas = await loadData('sg/planning-areas.geojson')
  const sgLand = await loadData('sg/land.json')

  const placesProj = projectSearchPlacesResponse({
    summary: 'Marina Bay stops',
    places: [{
      place: 'places/ChIJmerlion',
      id: 'ChIJmerlion',
      displayName: { text: 'Merlion Park' },
      location: { latitude: 1.2868, longitude: 103.8545 },
      googleMapsLinks: { placeUrl: 'https://www.google.com/maps/place/?q=place_id:ChIJmerlion' },
    }],
  })
  const alongProj = projectSearchAlongRouteResponse({
    summary: 'Along-route cafe and duplicate Merlion',
    results: [
      {
        place: {
          place: 'places/ChIJcafe',
          id: 'ChIJcafe',
          name: 'Bayfront Cafe',
          location: { latitude: 1.2834, longitude: 103.8601 },
          attribution: { title: 'Cafe Guide', url: 'https://www.google.com/maps' },
        },
        detourSummary: { detourDuration: '120s', localizedDetourDistance: '0.4 km' },
      },
      {
        place: {
          place: 'places/ChIJmerlion',
          id: 'ChIJmerlion',
          name: 'Merlion Park',
          location: { latitude: 1.2868, longitude: 103.8545 },
        },
      },
    ],
  })
  const routesProj = projectComputeRoutesResponse({
    routes: [{
      distanceMeters: 950,
      duration: '720s',
      encodedPolyline: encodeGoogleMapsPolyline([[103.8545, 1.2868], [103.8601, 1.2834]]),
      attribution: { title: 'Google Maps', url: 'https://www.google.com/maps' },
    }],
  }, { travelMode: 'WALK' })
  const weatherProj = projectLookupWeatherResponse({
    returnedLocation: { latLng: { latitude: 1.285, longitude: 103.857 }, address: 'Marina Promenade' },
    timeZone: 'Asia/Singapore',
    weather: { temperature: { degrees: 29 }, attribution: { title: 'Met SG', url: 'https://www.google.com/maps' } },
  }, { id: 'weather-promenade' })
  const namesProj = projectResolveNamesResponse({
    results: [{ entity: { place: 'places/ChIJmerlion' }, confidence: 'HIGH' }],
    saveToMapsUrl: 'https://www.google.com/maps/@?api=1&map_action=map',
  })
  const urlsProj = projectResolveMapsUrlsResponse({
    entities: [{ place: 'places/ChIJcafe' }],
    saveToMapsUrl: 'https://maps.app.goo.gl/bayfrontList',
  })

  const svgScene = toMapsSvgScene({
    label: 'Singapore Marina walk',
    placesProjection: placesProj,
    alongRouteProjection: alongProj,
    routesProjection: routesProj,
    weatherProjection: weatherProj,
    namesProjection: namesProj,
    urlsProjection: urlsProj,
  })
  // Duplicate ChIJmerlion is deduplicated across search_places and search_along_route.
  assert.deepEqual(svgScene.places.map(p => p.id), ['ChIJmerlion', 'ChIJcafe', 'weather-promenade'])
  assert.deepEqual(svgScene.resolvedPlaceIds, ['ChIJmerlion', 'ChIJcafe'])
  assert.deepEqual(svgScene.saveToMapsUrls, [
    'https://www.google.com/maps/@?api=1&map_action=map',
    'https://maps.app.goo.gl/bayfrontList',
  ])
  assert.equal(svgScene.creditText, 'Google Maps · Cafe Guide · Met SG')
  assert.equal(svgScene.walkingBetaWarning, GOOGLE_MAPS_WALKING_BETA_WARNING)
  assert.ok(svgScene.attributions.every(a => a.provider === GOOGLE_MAPS_ATTRIBUTION_TEXT && a.translate === 'no' && a.noWrap === true))

  const doc = makeMockSvgDoc()
  let selectedId = null
  const bgLayers = directorySvgLayers({ ...sgLand, areas }, PALETTE)
  const svg = renderSvgView(doc, { ...svgScene, layers: bgLayers, water: PALETTE.water, onSelect: id => { selectedId = id } })
  assert.equal(svg.attrs.role, 'group')
  assert.equal(svg.attrs['aria-label'], 'Singapore Marina walk')
  const placeGroups = svg.children.filter(node => node.tag === 'g' && node.attrs['data-place-id'])
  assert.equal(placeGroups.length, 3)
  placeGroups[1].events.click()
  assert.equal(selectedId, 'ChIJcafe')

  // Offline directory MapLibre style + openMapLibreView + tryOpenOfflineDirectory E2E.
  const dir = toMapsDirectoryPack({
    land: sgLand.land,
    areas,
    groupProperty: sgLand.groupProperty,
    groupFills: sgLand.groupFills,
    placesProjection: placesProj,
    alongRouteProjection: alongProj,
    routesProjection: routesProj,
    weatherProjection: weatherProj,
    namesProjection: namesProj,
    urlsProjection: urlsProj,
  })
  assert.equal(dir.placesFeatureCollection.features.length, 3)
  assert.equal(dir.placesFeatureCollection.attribution, 'Google Maps · Cafe Guide · Met SG')
  const style = directoryStyle(dir.pack, PALETTE)
  let appliedProjection = null
  const container = {
    replaceChildren() {},
    classList: { remove() {} },
    ownerDocument: {
      createElement: () => ({ getContext: () => ({ getExtension: () => ({ loseContext() {} }) }) }),
    },
  }
  const map = openMapLibreView(
    'offline-directory',
    opts => {
      assert.equal(opts.style, style)
      return {
        on(ev, fn) { if (ev === 'style.load') fn() },
        setProjection(p) { appliedProjection = p.type },
        getCanvas: () => ({ getContext: () => ({}) }),
      }
    },
    { container, style },
  )
  assert.equal(appliedProjection, 'mercator')
  assert.ok(tryOpenOfflineDirectory(() => map, { container, style }))

  for (const blockedView of ['grabmaps', '2d', '2d-modern', '3d', '3d-modern']) {
    assert.throws(() => toMapsSvgScene({ label: 'Blocked', viewId: blockedView }), TypeError)
    assert.throws(() => toMapsDirectoryPack({ land: sgLand.land, areas, viewId: blockedView }), TypeError)
  }
})

test('E2E: antimeridian Fiji route and places render continuously without world-wrap inversion', () => {
  const fijiPoly = encodeGoogleMapsPolyline([[179.92, -16.82], [-179.94, -16.85]])
  const routesProj = projectComputeRoutesResponse({
    routes: [{ distanceMeters: 15_200, duration: '900s', encodedPolyline: fijiPoly }],
  })
  const placesProj = projectSearchPlacesResponse({
    places: [
      { place: 'places/ChIJfijiWest', id: 'ChIJfijiWest', name: 'Taveuni West', location: { latitude: -16.82, longitude: 179.92 } },
      { place: 'places/ChIJfijiEast', id: 'ChIJfijiEast', name: 'Taveuni East', location: { latitude: -16.85, longitude: -179.94 } },
    ],
  })
  const scene = toMapsSvgScene({ label: 'Fiji dateline crossing', placesProjection: placesProj, routesProjection: routesProj })
  assert.deepEqual(scene.bounds, [[179.92, -16.85], [180.06, -16.82]])

  const svg = renderSvgView(makeMockSvgDoc(), scene)
  const polylineNode = svg.children.find(n => n.tag === 'polyline')
  const [p1, p2] = polylineNode.attrs.points.split(' ').map(pair => pair.split(',').map(Number))
  assert.ok(p1[0] < p2[0], `Expected west-to-east x progression across antimeridian, got ${p1[0]} vs ${p2[0]}`)
})

test('E2E: package.json exports and files cover every runtime module and DOM-free .d.mts contract', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  const packedEntries = new Set(pkg.files)
  assert.ok(packedEntries.has('src'))
  assert.ok(packedEntries.has('test/longitude-cases.mjs'))
  assert.ok(packedEntries.has('test/longitude-cases.d.mts'))

  const rootUrl = new URL('../', import.meta.url)
  for (const [subpath, target] of Object.entries(pkg.exports)) {
    if (subpath.startsWith('./data/')) {
      assert.equal(typeof target, 'string')
      assert.ok(fs.existsSync(new URL(target, rootUrl)), `Missing data file ${target}`)
    } else {
      assert.equal(typeof target, 'object', `${subpath} should declare types and import conditions`)
      assert.ok(typeof target.types === 'string' && target.types.endsWith('.d.mts'), `${subpath} missing .d.mts types`)
      assert.ok(typeof target.import === 'string' && target.import.endsWith('.mjs'), `${subpath} missing .mjs import`)
      assert.ok(fs.existsSync(new URL(target.types, rootUrl)), `Missing ${target.types}`)
      assert.ok(fs.existsSync(new URL(target.import, rootUrl)), `Missing ${target.import}`)
    }
  }

  // Ensure headless DOM-free .d.mts files never reference browser DOM globals.
  for (const dts of ['../src/core.d.mts', '../src/routes.d.mts', '../src/local-poi.d.mts', '../src/maps-mcp.d.mts', './longitude-cases.d.mts']) {
    const text = fs.readFileSync(new URL(dts, import.meta.url), 'utf8')
    assert.doesNotMatch(text, /\b(?:Document|HTMLElement|HTMLCanvasElement|SVGSVGElement|Window|Element|Node)\b/u, `${dts} leaked DOM types`)
  }
})
