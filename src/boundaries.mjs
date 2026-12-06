import { geographicBounds, normalizeRegionalPoiLongitude, sphericalDistanceMeters, unwrapRegionalPoiLongitude } from './core.mjs'

const freeze = Object.freeze
const EPS = 1e-11
const AREA_EPS = 1e-18

export const BOUNDARY_EARTH_RADIUS_METERS = 6_371_008.8
export const SG_PLANNING_AREA_METADATA = freeze({
  schemaVersion: 1,
  id: 'sg-planning-areas',
  maintainer: 'agentic-geo',
  dataset: 'Master Plan 2019 Planning Area Boundary (No Sea)',
  publisher: 'Urban Redevelopment Authority',
  sourceUrl: 'https://data.gov.sg/datasets/d_4765db0e87b9c86336792efe8a1f7a66/view',
  sourceAsOf: '2019-12',
  sourceAccessedOn: '2026-12-03',
  sourceSha256: 'f23856251b467089f788d0fff72ef5a38e753f21aa69b4352401d7ed50d380cc',
  license: 'Singapore Open Data Licence',
  licenseUrl: 'https://data.gov.sg/open-data-licence',
  attribution: 'Contains information from Master Plan 2019 Planning Area Boundary (No Sea), accessed on 3 December 2026 from the Urban Redevelopment Authority and made available under the Singapore Open Data Licence.',
  geometry: 'Indicative WGS84 boundaries. Rings simplified at 0.00012 degrees and rounded to five decimal places.',
  caveat: 'Indicative planning-area boundaries simplified from Master Plan 2019 (No Sea); do not use for cadastral, legal, or survey boundary determination.',
  artifact: freeze({
    path: 'planning-areas.geojson',
    bytes: 107020,
    sha256: 'bab4ff19ca7c123f821b75d84fbf61832ba45f1e453a76757378b5854ad3055d',
    featureCount: 55,
  }),
})

const cleanZero = v => (Object.is(v, -0) ? 0 : v)
const isRecord = v => v !== null && typeof v === 'object' && !Array.isArray(v) && [Object.prototype, null].includes(Object.getPrototypeOf(v))
const onlyKeys = (obj, allowed) => Object.keys(obj).every(k => allowed.includes(k))
const fold = s => s.trim().toLowerCase()
const slugify = s => fold(s).replace(/^[^:]+:/u, '').replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '')

function deepFreezeData(v) {
  if (!v || typeof v !== 'object' || Object.isFrozen(v)) return v
  for (const child of Object.values(v)) deepFreezeData(child)
  return freeze(v)
}

function validatePoint(point) {
  if (!Array.isArray(point) || point.length !== 2 || typeof point[0] !== 'number' || typeof point[1] !== 'number') {
    throw new TypeError('Expected [longitude, latitude] numbers')
  }
  const [lng, lat] = point
  if (!Number.isFinite(lng) || Math.abs(lng) > 180 || !Number.isFinite(lat) || Math.abs(lat) > 90) {
    throw new RangeError('Coordinates must be finite longitude [-180, 180] and latitude [-90, 90]')
  }
  return [cleanZero(lng), cleanZero(lat)]
}

function validateRing(ring) {
  if (!Array.isArray(ring) || ring.length < 4) throw new RangeError('Polygon linear ring requires at least 4 positions')
  const points = ring.map(pos => {
    if (!Array.isArray(pos) || pos.length !== 2 || typeof pos[0] !== 'number' || typeof pos[1] !== 'number') {
      throw new TypeError('Polygon position must be [longitude, latitude] numbers')
    }
    if (!Number.isFinite(pos[0]) || !Number.isFinite(pos[1]) || Math.abs(pos[1]) > 90) {
      throw new RangeError('Polygon position must have finite longitude and latitude in [-90, 90]')
    }
    return [cleanZero(pos[0]), cleanZero(pos[1])]
  })
  const first = points[0], last = points[points.length - 1]
  const sameLng = first[0] === last[0] || normalizeRegionalPoiLongitude(first[0]) === normalizeRegionalPoiLongitude(last[0])
  if (!sameLng || first[1] !== last[1]) throw new RangeError('Polygon linear ring must close at its starting position')
  return points
}

function extractPolygons(featureOrGeometry) {
  const geom = isRecord(featureOrGeometry) && featureOrGeometry.type === 'Feature' ? featureOrGeometry.geometry : featureOrGeometry
  if (!isRecord(geom) || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon') || !Array.isArray(geom.coordinates) || !geom.coordinates.length) {
    throw new TypeError('Expected a GeoJSON Polygon or MultiPolygon feature or geometry')
  }
  const rawPolygons = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates
  return rawPolygons.map(rings => {
    if (!Array.isArray(rings) || !rings.length) throw new RangeError('Polygon must contain at least one linear ring')
    return rings.map(validateRing)
  })
}

function compilePolygons(polygons) {
  const allVertices = []
  const compiled = polygons.map(rings => {
    const polyVertices = rings.flat()
    for (const v of polyVertices) allVertices.push(v)
    const [[west, south], [east, north]] = geographicBounds(polyVertices)
    const unwrapped = rings.map(ring => ring.map(([lng, lat]) => [unwrapRegionalPoiLongitude(lng, { west }), lat]))
    return { west, south, east, north, rings: unwrapped }
  })
  return { bounds: geographicBounds(allVertices), compiled }
}

function pointOnSegment(px, py, x1, y1, x2, y2) {
  if (px < Math.min(x1, x2) - EPS || px > Math.max(x1, x2) + EPS || py < Math.min(y1, y2) - EPS || py > Math.max(y1, y2) + EPS) return false
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy)
  return len <= EPS ? Math.hypot(px - x1, py - y1) <= EPS : Math.abs((px - x1) * dy - (py - y1) * dx) <= EPS * len
}

function pointInRing(px, py, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if (pointOnSegment(px, py, xj, yj, xi, yi)) return 'boundary'
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside ? 'inside' : 'outside'
}

function containsInCompiled(compiled, [lng, lat]) {
  for (const poly of compiled) {
    const qx = unwrapRegionalPoiLongitude(lng, { west: poly.west })
    if (qx < poly.west - EPS || qx > poly.east + EPS || lat < poly.south - EPS || lat > poly.north + EPS) continue
    const outer = pointInRing(qx, lat, poly.rings[0])
    if (outer === 'outside') continue
    if (outer === 'boundary') return true
    if (!poly.rings.slice(1).some(hole => pointInRing(qx, lat, hole) === 'inside')) return true
  }
  return false
}

function ringMoments(ring) {
  let twiceArea = 0, mx = 0, my = 0
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i], [x2, y2] = ring[i + 1], cross = x1 * y2 - x2 * y1
    twiceArea += cross; mx += (x1 + x2) * cross; my += (y1 + y2) * cross
  }
  if (Math.abs(twiceArea) <= AREA_EPS) return { area: 0, cx: 0, cy: 0 }
  return { area: Math.abs(twiceArea) * 0.5, cx: mx / (3 * twiceArea), cy: my / (3 * twiceArea) }
}

function centroidFromPolygons(polygons, [[west, south], [east, north]]) {
  let totalArea = 0, sumX = 0, sumY = 0
  for (const rings of polygons) {
    const unwrapped = rings.map(ring => ring.map(([lng, lat]) => [unwrapRegionalPoiLongitude(lng, { west }), lat]))
    const outer = ringMoments(unwrapped[0])
    let netArea = outer.area, wx = outer.area * outer.cx, wy = outer.area * outer.cy
    for (const holeRing of unwrapped.slice(1)) {
      const hole = ringMoments(holeRing)
      netArea -= hole.area; wx -= hole.area * hole.cx; wy -= hole.area * hole.cy
    }
    if (netArea > AREA_EPS) { totalArea += netArea; sumX += wx; sumY += wy }
  }
  if (totalArea > AREA_EPS) {
    return freeze([cleanZero(normalizeRegionalPoiLongitude(sumX / totalArea)), cleanZero(Math.max(-90, Math.min(90, sumY / totalArea)))])
  }
  return freeze([cleanZero(normalizeRegionalPoiLongitude((west + east) * 0.5)), cleanZero((south + north) * 0.5)])
}

export function pointInPolygon(point, featureOrGeometry) {
  return containsInCompiled(compilePolygons(extractPolygons(featureOrGeometry)).compiled, validatePoint(point))
}

export function featureBounds(featureOrGeometry) {
  return compilePolygons(extractPolygons(featureOrGeometry)).bounds
}

export function featureCentroid(featureOrGeometry) {
  const polygons = extractPolygons(featureOrGeometry)
  return centroidFromPolygons(polygons, compilePolygons(polygons).bounds)
}

function parseCollectionInput(input) {
  let value = input
  if (input instanceof Uint8Array) value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(input).replace(/^\uFEFF/u, ''))
  else if (typeof input === 'string') value = JSON.parse(input.replace(/^\uFEFF/u, ''))
  if (!isRecord(value) || value.type !== 'FeatureCollection' || !Array.isArray(value.features)) {
    throw new TypeError('Expected a GeoJSON FeatureCollection')
  }
  return value
}

function assertOptProp(value, label) {
  if (value !== null && (typeof value !== 'string' || !value.trim())) throw new TypeError(`${label} must be a non-empty string or null`)
}

export function createBoundaryIndex(featureCollection, options = {}) {
  if (!isRecord(options) || !onlyKeys(options, ['idProperty', 'nameProperty', 'groupProperty', 'radiusMeters', 'metadata'])) {
    throw new TypeError('Invalid boundary index options')
  }
  const { idProperty = null, nameProperty = 'name', groupProperty = 'region', radiusMeters = BOUNDARY_EARTH_RADIUS_METERS, metadata = null } = options
  if (!Number.isFinite(radiusMeters) || radiusMeters <= 0) throw new RangeError('radiusMeters must be a positive finite number')
  assertOptProp(idProperty, 'idProperty'); assertOptProp(nameProperty, 'nameProperty'); assertOptProp(groupProperty, 'groupProperty')

  const collection = parseCollectionInput(featureCollection), seenIds = new Set()
  const records = collection.features.map((feature, idx) => {
    if (!isRecord(feature) || feature.type !== 'Feature') throw new TypeError(`Feature ${idx} must be a GeoJSON Feature`)
    const props = isRecord(feature.properties) ? feature.properties : {}
    const rawId = idProperty ? props[idProperty] : (feature.id ?? props.id ?? (nameProperty ? props[nameProperty] : undefined))
    if ((typeof rawId !== 'string' && typeof rawId !== 'number') || !String(rawId).trim()) throw new RangeError(`Feature ${idx} requires a non-empty boundary id`)
    const id = String(rawId).trim()
    if (seenIds.has(id)) throw new RangeError(`Duplicate boundary id: ${id}`)
    seenIds.add(id)
    const rawName = nameProperty ? props[nameProperty] : id
    const name = (typeof rawName === 'string' || typeof rawName === 'number') && String(rawName).trim() ? String(rawName).trim() : id
    const rawGroup = groupProperty ? props[groupProperty] : null
    const group = typeof rawGroup === 'string' && rawGroup.trim() ? rawGroup.trim() : null
    const polygons = extractPolygons(feature), { bounds, compiled } = compilePolygons(polygons)
    const summary = freeze({ id, name, group, bounds, centroid: centroidFromPolygons(polygons, bounds), properties: deepFreezeData(structuredClone(props)) })
    return { summary, compiled }
  }).sort((a, b) => fold(a.summary.name).localeCompare(fold(b.summary.name), 'en') || a.summary.name.localeCompare(b.summary.name, 'en') || a.summary.id.localeCompare(b.summary.id, 'en'))

  const byId = new Map(), byFoldedId = new Map(), byFoldedName = new Map(), bySlug = new Map()
  for (const rec of records) {
    const { id, name } = rec.summary
    byId.set(id, rec); byFoldedId.set(fold(id), rec)
    if (!byFoldedName.has(fold(name))) byFoldedName.set(fold(name), rec)
    for (const alias of [slugify(id), slugify(name)]) {
      if (alias) bySlug.set(alias, bySlug.has(alias) && bySlug.get(alias) !== rec ? null : rec)
    }
  }
  const groups = freeze([...new Set(records.map(r => r.summary.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en')))
  const allCorners = records.flatMap(r => r.summary.bounds)
  const indexBounds = allCorners.length ? geographicBounds(allCorners) : null
  const frozenMeta = metadata === null || metadata === undefined ? null : deepFreezeData(structuredClone(metadata))

  return freeze({
    count: records.length,
    groups,
    bounds: indexBounds,
    metadata: frozenMeta,
    list(filters = {}) {
      if (!isRecord(filters) || !onlyKeys(filters, ['group', 'query'])) throw new TypeError('list accepts optional { group, query }')
      const g = filters.group == null ? '' : (typeof filters.group === 'string' ? fold(filters.group) : (() => { throw new TypeError('group must be a string') })())
      const q = filters.query == null ? '' : (typeof filters.query === 'string' ? fold(filters.query) : (() => { throw new TypeError('query must be a string') })())
      return freeze(records.filter(({ summary }) => (!g || (summary.group !== null && fold(summary.group) === g)) && (!q || [summary.name, summary.id, summary.group ?? ''].some(s => fold(s).includes(q)))).map(r => r.summary))
    },
    describe(idOrName) {
      if (typeof idOrName !== 'string') throw new TypeError('describe requires an id or name string')
      const key = idOrName.trim()
      if (!key) return null
      return (byId.get(key) ?? byFoldedId.get(fold(key)) ?? byFoldedName.get(fold(key)) ?? bySlug.get(slugify(key)))?.summary ?? null
    },
    lookupPoint(point) {
      const valid = validatePoint(point)
      for (const rec of records) {
        const [[west, south], [east, north]] = rec.summary.bounds, ux = unwrapRegionalPoiLongitude(valid[0], { west })
        if (ux >= west - EPS && ux <= east + EPS && valid[1] >= south - EPS && valid[1] <= north + EPS && containsInCompiled(rec.compiled, valid)) return rec.summary
      }
      return null
    },
    nearest(point, queryOptions = {}) {
      const valid = validatePoint(point)
      if (!isRecord(queryOptions) || !onlyKeys(queryOptions, ['limit', 'maxMeters'])) throw new TypeError('nearest accepts optional { limit, maxMeters }')
      const { limit = 5, maxMeters = Infinity } = queryOptions
      if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('limit must be a positive integer')
      if (typeof maxMeters !== 'number' || Number.isNaN(maxMeters) || maxMeters < 0) throw new RangeError('maxMeters must be a non-negative number')
      return freeze(records.map(rec => ({ rec, distanceMeters: cleanZero(sphericalDistanceMeters(valid, rec.summary.centroid, radiusMeters)) }))
        .filter(item => item.distanceMeters <= maxMeters)
        .sort((a, b) => a.distanceMeters - b.distanceMeters || a.rec.summary.id.localeCompare(b.rec.summary.id, 'en'))
        .slice(0, limit)
        .map(({ rec, distanceMeters }) => freeze({ ...rec.summary, distanceMeters, contains: containsInCompiled(rec.compiled, valid) })))
    },
  })
}

let cachedSgIndex = null

export function createSgPlanningAreaIndex(featureCollection = undefined, options = {}) {
  if (!isRecord(options) || !onlyKeys(options, ['radiusMeters', 'metadata'])) throw new TypeError('createSgPlanningAreaIndex accepts optional { radiusMeters, metadata }')
  const isDefaultCall = featureCollection === undefined && Object.keys(options).length === 0
  if (isDefaultCall && cachedSgIndex) return cachedSgIndex
  let source = featureCollection
  if (source === undefined) {
    const fsMod = typeof process === 'object' && process !== null && typeof process.getBuiltinModule === 'function' ? process.getBuiltinModule('node:fs') : null
    if (!fsMod?.readFileSync) throw new TypeError('Pass the planning-areas.geojson FeatureCollection in runtimes without local file access')
    source = fsMod.readFileSync(new URL('../data/sg/planning-areas/planning-areas.geojson', import.meta.url), 'utf8')
  }
  const index = createBoundaryIndex(source, { nameProperty: 'name', groupProperty: 'region', radiusMeters: options.radiusMeters ?? BOUNDARY_EARTH_RADIUS_METERS, metadata: options.metadata ?? SG_PLANNING_AREA_METADATA })
  if (index.count !== SG_PLANNING_AREA_METADATA.artifact.featureCount || index.list().some(a => !a.id.startsWith('sg-planning-area:'))) {
    throw new RangeError(`Expected ${SG_PLANNING_AREA_METADATA.artifact.featureCount} sg-planning-area:* features`)
  }
  if (isDefaultCall) cachedSgIndex = index
  return index
}
