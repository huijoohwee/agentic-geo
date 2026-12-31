# agentic-geo

Portable geometry and optional geographic views for mobile, desktop and offline applications. MIT.
The core has zero production dependencies and runs without a browser.

`sphericalDistanceMeters(from, to, radiusMeters)` in `agentic-geo/core` measures the shortest
surface distance on a sphere. Both points are [longitude, latitude] in degrees within
[-180, 180] and [-90, 90]. Supply a finite positive radius in metres. The result is unrounded.
Callers own the sphere model, display precision and route evidence. Invalid points or radius,
or a distance outside the finite numeric range, throw.

```js
import { deriveRegionalPoiLongitudeSpan } from 'agentic-geo/core';
deriveRegionalPoiLongitudeSpan([179, -179]);
// { center: -180, east: 181, spanDegrees: 2, west: 179 }
```

`geographicBounds(points)` fits a nonempty iterable of longitude/latitude pairs to the shortest
wrapped interval. It returns frozen southwest and northeast corners in degrees. East may exceed
180° across the dateline. Longitudes may be wrapped, latitudes must be within ±90°, and both
must be finite. A single point produces coincident corners. The renderer owns padding and zoom.

## Geographic views

Import the frozen `geoViews` catalog or use `geoView(id)` from `agentic-geo/views`.
Existing products can expose the subset for which they have data and a renderer.

| View | ID | Rendering contract |
| --- | --- | --- |
| SVG fallback | `2d-svg` | `renderSvgView` draws labelled places, lines and polygons from local coordinates. |
| GrabMaps | `grabmaps` | An explicitly enabled provider preset for 2D Modern. The host supplies its approved style, transport and credentials. |
| 2D Classic | `2d` | MapLibre Mercator, classic demo style by default in Graph. |
| 2D Modern | `2d-modern` | MapLibre Mercator, Liberty style by default in Graph. |
| 3D Classic | `3d` | MapLibre globe with the classic globe style. |
| 3D Modern | `3d-modern` | MapLibre globe with the modern style. |
| Offline directory | `offline-directory` | MapLibre Mercator with bundled land, region boundaries, labels and application-provided places. |

`openMapLibreView` accepts a map factory, a container and an explicitly supplied style. It reapplies the view projection on style load. Supply the existing engine and retain its normal disposal lifecycle in the host. A provider adapter may set `allowProvider` for GrabMaps after the host has authorized it. The registry itself makes zero requests.

### Render an offline directory

```js
import { openMapLibreView } from 'agentic-geo/views'
import { directoryStyle } from 'agentic-geo/directory-view'
import { createMapPanel, readMapPalette } from 'agentic-design-system/map-panel'
import 'agentic-design-system/map-panel.css'

// The host supplies a MapLibre constructor, inline GeoJSON, its initial camera and source credit.
export function mountDirectory(parent, MapConstructor, area, fitLocations) {
  const panel = createMapPanel(parent.ownerDocument, {
    title: area.label, fitLabel: 'Fit locations', onFit: fitLocations, credit: area.credit,
  })
  parent.append(panel.element)
  const style = directoryStyle(area, readMapPalette(panel.viewport))
  return openMapLibreView('offline-directory', options => new MapConstructor(options), {
    container: panel.viewport, center: area.center, zoom: area.zoom, style,
  })
}
```

Load the host's Design System theme and the engine stylesheet before mounting. The region pack supplies WGS84 land and area GeoJSON. It may supply `labelProperty`, `groupProperty` and `groupFills` to map region groups to palette roles. Add place markers using the product's stable record IDs. The host supplies the area name, attribution, selected business action and publication policy. MSME bundles Singapore planning areas. A Malaysian or Chinese deployment can supply its own approved boundaries, local labels, coordinates and licences.

For an SVG surface, import `renderSvgView` from `agentic-geo/svg-view` and pass the owner document, a label, dimensions and places shaped as `{ id, label, point }`. Points use longitude then latitude. `onSelect(id)` enables keyboard and pointer actions. `projectGeographicPoints` exposes the same bounded layout for custom overlays. Host-specific world artwork, animations and selection details stay with the host. Design System owns map tokens, panel chrome, SVG marks and HTML marker appearance.

Run `npm run check`. Both consumers run the same exported compatibility cases at
`agentic-geo/testing/longitude-cases` against their own installed `core` export.
Use exact immutable source pins and commit lockfiles; no sibling source imports.

The owner approved MIT, repository enrollment and both direct caller contracts
on 2026-11-16. Source integration and consumer adoption have separate receipts.
See [source contract](docs/source-contract.md).

Use the pinned Agentic OS setup, START, ADLC and RELEASE workflows. There is no
application deployment in this repository. CI uses public standard Linux runners
without paid runners, caches or artifact storage. Product deployment authority
remains with each consumer. Rollback restores the captured predecessor source
and lockfile through its protected consumer workflow; no data schema is changed.

`openStreetMapPointLink([longitude, latitude], zoom = 17)` in `agentic-geo/core` returns `https://www.openstreetmap.org/?mlat=<lat>&mlon=<lon>#map=<zoom>/<lat>/<lon>` for one public point. It needs no key and opens on desktop and phone. Coordinates print with six fixed decimals, never in exponent form and never as `-0`. Zoom is an integer from 0 to 19. A malformed point throws `TypeError`; a non-finite or out-of-range coordinate or zoom throws `RangeError`. It only builds the string and sends no request. This is the first vendor host in core, which is otherwise vendor-free; it is the one link export, so hosts do not build map links themselves.

`groupScreenPoints(points, radiusPixels)` in `agentic-geo/core` groups `{id, x, y}` screen points in pixels. Points whose neighbour chain stays within the radius (inclusive) form one group. Each group returns `{ids, x, y}` with the centroid of its members. Empty input returns `[]`. A non-finite coordinate or a non-positive radius throws `RangeError`.

## Google Maps Experience MCP projections

`agentic-geo/maps-mcp` provides headless, zero-dependency, network-free coordinate and view projections
for Google Maps Experience agent tools MCP payloads (`search_places`, `search_along_route`,
`compute_routes`, `lookup_weather`, `resolve_names`, `resolve_maps_urls`). Transport, credentials and
`$0` hard-cap reservations remain with `agentic-gateway` and the host.

- Coordinate and bounds helpers (`mapsLatLngToLngLat`, `lngLatToMapsLatLng`, `mapsViewportToBounds`,
  `boundsToMapsViewport`, `pointsToMapsViewport`, `mapsCircleBiasFromPoint`, `mapsWaypointFromInput`,
  `mapsDistanceMeters`) swap between Google `{ latitude, longitude }` / `{ low, high }` viewports and
  frozen `[longitude, latitude]` tuples / dateline-aware `geographicBounds`, rejecting `NaN`, `±Infinity`
  and out-of-range coordinates.
- `decodePolyline5ToLngLatPairs` and `encodeLngLatPairsToPolyline5` in `agentic-geo/routes` (and
  `decodeGoogleMapsPolyline` / `encodeGoogleMapsPolyline` in `agentic-geo/maps-mcp`) handle Google's E5
  (`1e5`) latitude-first encoded polylines separately from `decodePolyline6ToLngLatPairs` (`1e6`).
- Tool projectors (`projectSearchPlacesResponse`, `projectSearchAlongRouteResponse`,
  `projectComputeRoutesResponse`, `projectLookupWeatherResponse`, `projectResolveNamesResponse`,
  `projectResolveMapsUrlsResponse`) preserve exact `Google Maps` attribution (including top-level and
  per-domain weather attributions), `places/{id}` IDs, all five `googleMapsLinks` URLs, optional route
  `legs`/`steps`/`viewport`, verbatim `saveToMapsUrl` on Google Maps hosts, strict batch failure/confidence
  checks, and the `WALK` beta warning without persisting ephemeral `contentToken` or `retrievalToken`
  values into GeoJSON features.
- `toMapsSvgScene`, `toMapsDirectoryPack` and `assertGoogleMapsSurfacePolicy` compose `renderSvgView` and
  `directoryStyle` inputs on local non-tile views (`2d-svg`, `offline-directory`) and reject non-Google
  third-party tile views unless the host explicitly authorizes a Google Maps basemap.

## Spatial boundaries and planning-area index

`agentic-geo/boundaries` provides jurisdiction-neutral, zero-dependency polygon containment, bounds,
area-weighted centroids and deterministic boundary indexing over GeoJSON `Polygon` and `MultiPolygon`
features without DOM access or network requests:

- `pointInPolygon([longitude, latitude], featureOrGeometry)` checks bounding-box prefilters, exterior
  boundaries, interior hole exclusions and antimeridian-spanning rings.
- `featureBounds(featureOrGeometry)` and `featureCentroid(featureOrGeometry)` return frozen
  `[[west, south], [east, north]]` bounds and area-weighted `[longitude, latitude]` centroids.
- `createBoundaryIndex(featureCollection, options?)` builds a frozen index exposing `{ count, groups, bounds, metadata, list({ group, query }?), describe(idOrName), lookupPoint([longitude, latitude]), nearest([longitude, latitude], { limit, maxMeters }?) }`, measuring centroid proximity with `sphericalDistanceMeters`.
- `createSgPlanningAreaIndex(featureCollection?, options?)` indexes all 55 Urban Redevelopment Authority
  Master Plan 2019 planning areas (`sg-planning-area:*`) with `SG_PLANNING_AREA_METADATA`, preserving the
  Singapore Open Data Licence attribution and indicative-boundary caveat.

## Singapore postal districts

`sgPostalDistrict(postcode)` from `agentic-geo/postal-districts` takes a six-digit postcode string and returns
`{ district, sector }`, or `null` when the sector is not listed. `SG_POSTAL_DISTRICTS` holds all 28 districts
and their 81 sectors. `SG_POSTAL_DISTRICT_METADATA` names the
[source list](https://file.go.gov.sg/list-of-postal-districts.pdf), its date and its digest. The list states no
reuse terms, so only its numbers are kept.

```js
import { sgPostalDistrict } from 'agentic-geo/postal-districts'
sgPostalDistrict('460016') // { district: '16', sector: '46' }
```

A postal district is not a planning area. For the planning area, look up the coordinates with
`createSgPlanningAreaIndex`.

## Dataset descriptions

`agentic-data/dataset/v1` describes one published dataset edition: its files with sizes and digests, its source,
licence and dates, and the exact input it came from. `readDatasetManifest(manifest)` from
`agentic-geo/dataset-manifest` checks a parsed manifest and returns `{ id, edition, format, credit, files }`.
`verifyDatasetFile(file, bytes)` confirms that bytes are the file described. Neither reads files or makes requests.

- `format` is `geojson` or `json` for one file, and `geojson-parts` or `json-parts` for several. Files stay under 500,000 bytes.
- `asOf` is the source's own date. It can be a year or month when the source gives no more.
- Each credit names its input with `inputSha256`, `inputRevision` or `inputPackage`. `inputNote` explains why there is none.

[`data/catalog.json`](data/catalog.json) lists every dataset in this repository. After changing a data file, run
`node scripts/build-data-manifests.mjs`. A test fails if a file is missing from the catalog or differs from its description.
`accessedOn` is the day a file was added here where the original download date was not recorded.

## Place records

`place-records/v1` is the one format for passing shops, venues and other places between products. It is a GeoJSON
collection with an `attribution` in the dataset credit form above. An operator's own file can leave out the two links when
its source is not on the web. `readPlaceRecords(collection, { maxPlaces, maxBytes }?)`
from `agentic-geo/place-records` checks a parsed collection and returns `{ credit, places }`. It throws on a malformed
collection and names the record at fault. Callers can tighten the limits of 5,000 places and 499,999 bytes.

- Every place has an `id`, `name`, `category` and point, polygon or multipolygon `geometry`.
- `area`, `areaId` and `summary` are optional in the file and `null` in the result when missing. An `areaId` is a shared
  ID, such as `sg-planning-area:bedok` or `my-state:johor`.
- `category` is the source's own label. Grouping categories stays with each product.
- Other properties are left out of the result. A product that uses one reads and checks it itself.
- A collection can name its format with a top-level `schema`. Without one it is read as version 1.

## Malaysian areas

`agentic-geo/malaysia-areas` gives one ID to each of Malaysia's 16 states and federal territories and 160 districts, under
the names in the [boundary packs](docs/malaysia-administrative.md). `MY_STATES` and `MY_DISTRICTS` list them.

```js
import { malaysiaDistrict, malaysiaState } from 'agentic-geo/malaysia-areas'
malaysiaState('Penang') // { id: 'my-state:pulau-pinang', name: 'Pulau Pinang', iso: 'MY-07', aliases: ['Penang'] }
malaysiaDistrict('Ulu Langat', 'Selangor').id // 'my-district:hulu-langat'
```

Both take an ID or a name, and a state also takes its ISO 3166-2 code. Names match in any case. Anything else returns `null`.
See [matching source labels](docs/malaysia-administrative.md#matching-source-labels) before joining a dataset by name or code.

## Transit stops

`transit-stops/v1` is the one format for passing stops, ordered routes and their source credit between products.
`readTransitStops(collection, { maxStops, maxBytes }?)` from `agentic-geo/transit-stops` checks a parsed collection and
returns `{ kind, credit, stops, routes }`. It throws on a malformed collection. Callers can tighten the limits of
1,000 stops and 499,999 bytes. `writeTransitStops(network)` produces the format and leaves out timetable runs.

```js
import { readFileSync } from 'node:fs'
import { indexTransit } from 'agentic-geo/transit'
import { readTransitStops } from 'agentic-geo/transit-stops'
const file = new URL(import.meta.resolve('agentic-geo/data/sg/rail.geojson'))
const rail = indexTransit(readTransitStops(JSON.parse(readFileSync(file, 'utf8'))))
```

`agentic-geo/data/sg/rail.geojson` holds Singapore's MRT and LRT stations. See
[its source, licence and known gap](data/sg/rail/README.md) before using it.

## On-device street routing

`indexRouting(network)` from `agentic-geo/routing` validates one caller-supplied street network and returns three
queries. It makes no request and stores nothing.

```js
import { indexRouting } from 'agentic-geo/routing'
const streets = indexRouting(network)
streets.route({ from: [103.8, 1.3], to: [103.81, 1.3], profile: { mode: 'walk', avoid: ['steps'] } })
streets.matrix({ origins: [venue], destinations: places })
streets.reach({ from: venue, seconds: 600 })
```

- `route` returns metres, seconds, geometry, street steps and source credit. `matrix` returns the same totals for
  up to 2,500 pairs. `reach` returns the streets reachable within a time limit, clipped at that limit.
- A place joins the nearest permitted street within `maxSnapMeters` (150 by default, 500 at most). If that street belongs
  to a cut-off fragment (connected streets under 1 km in total) that the other place does not share, the place joins the
  nearest street outside any fragment instead, still within the limit. Separate networks of 1 km or more are never bridged.
  The straight line to the chosen street is reported as `accessMeters` and excluded from the totals.
- `status` is `ok`, `off-network` or `unreachable`. Hosts show the last two as missing. A host that falls back
  to straight-line distance must label it as an estimate.
- `avoid` removes street kinds. `factors` (1 or more) make a kind less preferred without changing reported time.
  Modes are `walk` and `cycle`. Driving is refused because turn restrictions are not modelled.
- `routingAssumptions` lists what times leave out: waiting, signals, gradients and stairs.
- The network format is `agentic-geo/routing-network/v1`. Each network carries its ID, source date, attribution and
  licence. `agentic-gateway/connectors/osm-street-network` compiles one from an OpenStreetMap JSON extract.

## Offline transit reach

Use `indexTransit(network)` from `agentic-geo/transit` with WGS84 stops and service patterns.
`nearby([longitude, latitude])` returns access candidates ordered by direct distance.
`reach({origin,minutes,departure},places)` returns reachable stops, the remaining walking radius per stop
and the fastest eligible itinerary for each place. Times are seconds, distances are metres and the origin is a stop ID.

- A `model` treats each pair in a pattern as bidirectional. The shortest path retains the incoming line so
  a through ride can beat an earlier arrival with a change. Assumptions are exported in `transitAssumptions`.
- A `schedule` uses directed runs on one selected service day. Departure is measured from local midnight.
  The scan observes pickup, drop-off, continued rides, wait time and same-stop transfers. Supply any
  after-midnight calls on that same service day.
- The last leg is a straight-line approximation capped at 1,500 m. Water, crossings, physical access,
  wheelchair routing, fares and live disruptions remain outside the result. Label estimates explicitly.
