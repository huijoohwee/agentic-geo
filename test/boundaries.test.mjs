import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import test from 'node:test'
import { sphericalDistanceMeters } from 'agentic-geo/core'
import * as boundaries from 'agentic-geo/boundaries'
import {
  BOUNDARY_EARTH_RADIUS_METERS,
  SG_PLANNING_AREA_METADATA,
  createBoundaryIndex,
  createSgPlanningAreaIndex,
  featureBounds,
  featureCentroid,
  pointInPolygon,
} from 'agentic-geo/boundaries'

const squareWithHole = {
  type: 'Polygon',
  coordinates: [
    [[10, 10], [20, 10], [20, 20], [10, 20], [10, 10]],
    [[13, 13], [17, 13], [17, 17], [13, 17], [13, 13]],
  ],
}

const concaveLShape = {
  type: 'Polygon',
  coordinates: [[
    [0, 0], [6, 0], [6, 2], [2, 2], [2, 6], [0, 6], [0, 0],
  ]],
}

const disjointIslands = {
  type: 'MultiPolygon',
  coordinates: [
    [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]],
    [[[10, 0], [11, 0], [11, 1], [10, 1], [10, 0]]],
  ],
}

const datelineBox = {
  type: 'Polygon',
  coordinates: [[[179, -2], [-179, -2], [-179, 2], [179, 2], [179, -2]]],
}

test('pointInPolygon handles exterior edges, concave shapes, interior holes, MultiPolygon, and antimeridian seams', () => {
  assert.equal(pointInPolygon([11, 11], squareWithHole), true)
  assert.equal(pointInPolygon([15, 15], squareWithHole), false)
  assert.equal(pointInPolygon([10, 15], squareWithHole), true)
  assert.equal(pointInPolygon([13, 15], squareWithHole), true)
  assert.equal(pointInPolygon([25, 15], squareWithHole), false)
  assert.equal(pointInPolygon([11, 11], { type: 'Feature', properties: {}, geometry: squareWithHole }), true)

  assert.equal(pointInPolygon([1, 5], concaveLShape), true)
  assert.equal(pointInPolygon([5, 1], concaveLShape), true)
  assert.equal(pointInPolygon([4, 4], concaveLShape), false)
  assert.equal(pointInPolygon([2, 2], concaveLShape), true)

  assert.equal(pointInPolygon([2, 2], disjointIslands), true)
  assert.equal(pointInPolygon([10.5, 0.5], disjointIslands), true)
  assert.equal(pointInPolygon([7, 2], disjointIslands), false)

  assert.equal(pointInPolygon([179.5, 0], datelineBox), true)
  assert.equal(pointInPolygon([-179.5, 0], datelineBox), true)
  assert.equal(pointInPolygon([180, 0], datelineBox), true)
  assert.equal(pointInPolygon([-180, 0], datelineBox), true)
  assert.equal(pointInPolygon([0, 0], datelineBox), false)

  const eastSeamBox = { type: 'Polygon', coordinates: [[[175, 0], [180, 0], [180, 5], [175, 5], [175, 0]]] }
  assert.equal(pointInPolygon([180, 2.5], eastSeamBox), true)
  assert.equal(pointInPolygon([-180, 2.5], eastSeamBox), true)
})

test('pointInPolygon, featureBounds, and featureCentroid reject malformed coordinates and geometries', () => {
  for (const badPoint of [null, [], [1], [1, 2, 3], ['1', 2], [NaN, 0], [181, 0], [0, -91], [Infinity, 0]]) {
    assert.throws(() => pointInPolygon(badPoint, squareWithHole), err => err instanceof TypeError || err instanceof RangeError)
  }
  for (const badGeom of [
    null,
    {},
    { type: 'Point', coordinates: [0, 0] },
    { type: 'Polygon', coordinates: [] },
    { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [0, 0]]] },
    { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1]]] },
    { type: 'Polygon', coordinates: [[[0, 0], [1, 95], [1, 1], [0, 0]]] },
  ]) {
    assert.throws(() => pointInPolygon([0, 0], badGeom), err => err instanceof TypeError || err instanceof RangeError)
    assert.throws(() => featureBounds(badGeom), err => err instanceof TypeError || err instanceof RangeError)
    assert.throws(() => featureCentroid(badGeom), err => err instanceof TypeError || err instanceof RangeError)
  }
})

test('featureBounds and featureCentroid weight polygon areas, subtract holes, clean -0, and freeze tuples', () => {
  const bounds = featureBounds(squareWithHole)
  assert.deepEqual(bounds, [[10, 10], [20, 20]])
  assert.ok(Object.isFrozen(bounds) && bounds.every(Object.isFrozen))

  const symmetricCenter = featureCentroid(squareWithHole)
  assert.ok(Math.abs(symmetricCenter[0] - 15) < 1e-9 && Math.abs(symmetricCenter[1] - 15) < 1e-9)
  assert.ok(Object.isFrozen(symmetricCenter))

  // Asymmetric hole on the right side shifts area-weighted centroid left of x=5.
  const asymmetricHole = {
    type: 'Polygon',
    coordinates: [
      [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
      [[6, 2], [9, 2], [9, 8], [6, 8], [6, 2]],
    ],
  }
  const shifted = featureCentroid(asymmetricHole)
  assert.ok(shifted[0] < 4.5, `expected centroid x < 4.5, got ${shifted[0]}`)
  assert.ok(Math.abs(shifted[1] - 5) < 1e-9)

  // MultiPolygon area weighting: 4x4 square (area 16, cx=2) + 1x1 square (area 1, cx=10.5) => cx = (32 + 10.5)/17 = 2.5
  const weighted = featureCentroid(disjointIslands)
  assert.ok(Math.abs(weighted[0] - 2.5) < 1e-9)
  assert.ok(Math.abs(weighted[1] - (16 * 2 + 1 * 0.5) / 17) < 1e-9)

  // Degenerate zero-area collapsed ring falls back to bounds midpoint without NaN or -0.
  const collapsed = {
    type: 'Polygon',
    coordinates: [[[-0, -0], [-0, -0], [-0, -0], [-0, -0]]],
  }
  const collapsedCenter = featureCentroid(collapsed)
  assert.deepEqual(collapsedCenter, [0, 0])
  assert.ok(Object.is(collapsedCenter[0], 0) && Object.is(collapsedCenter[1], 0))
})

test('createBoundaryIndex indexes custom schemas, JSON text/bytes, filters, aliases, and nearest distances without mutating inputs', () => {
  const rawCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { code: 'zone:harbour', title: 'Harbour Ward', district: 'South', tags: ['port'] },
        geometry: { type: 'Polygon', coordinates: [[[10, 0], [11, 0], [11, 1], [10, 1], [10, 0]]] },
      },
      {
        type: 'Feature',
        properties: { code: 'zone:hill', title: 'Hill Ward', district: 'North', tags: ['ridge'] },
        geometry: { type: 'Polygon', coordinates: [[[10, 2], [11, 2], [11, 3], [10, 3], [10, 2]]] },
      },
    ],
  }
  const snapshot = structuredClone(rawCollection)
  const meta = { source: 'Synthetic municipal pack' }
  const index = createBoundaryIndex(rawCollection, {
    idProperty: 'code',
    nameProperty: 'title',
    groupProperty: 'district',
    metadata: meta,
  })
  assert.deepEqual(rawCollection, snapshot)
  assert.equal(Object.isFrozen(rawCollection.features[0].properties.tags), false)
  assert.equal(Object.isFrozen(index), true)
  assert.equal(index.count, 2)
  assert.deepEqual(index.groups, ['North', 'South'])
  assert.deepEqual(index.bounds, [[10, 0], [11, 3]])
  assert.deepEqual(index.metadata, { source: 'Synthetic municipal pack' })
  assert.equal(Object.isFrozen(index.metadata), true)

  assert.deepEqual(index.list().map(r => r.id), ['zone:harbour', 'zone:hill'])
  assert.deepEqual(index.list({ group: 'north' }).map(r => r.id), ['zone:hill'])
  assert.deepEqual(index.list({ query: 'harbour' }).map(r => r.id), ['zone:harbour'])
  assert.equal(index.describe('zone:harbour')?.name, 'Harbour Ward')
  assert.equal(index.describe('HILL WARD')?.id, 'zone:hill')
  assert.equal(index.describe('harbour')?.id, 'zone:harbour')
  assert.equal(index.describe(''), null)
  assert.equal(index.describe('missing'), null)

  assert.equal(index.lookupPoint([10.5, 0.5])?.id, 'zone:harbour')
  assert.equal(index.lookupPoint([10.5, 1.5]), null)

  const near = index.nearest([10.5, 0.4], { limit: 2 })
  assert.equal(near.length, 2)
  assert.equal(near[0].id, 'zone:harbour')
  assert.equal(near[0].contains, true)
  assert.equal(near[1].id, 'zone:hill')
  assert.equal(near[1].contains, false)
  assert.equal(near[0].distanceMeters, sphericalDistanceMeters([10.5, 0.4], near[0].centroid, BOUNDARY_EARTH_RADIUS_METERS))
  assert.ok(near[0].distanceMeters < near[1].distanceMeters)
  assert.equal(index.nearest([10.5, 0.4], { maxMeters: 1 }).length, 0)

  // UTF-8 BOM Uint8Array and empty FeatureCollection support
  const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(JSON.stringify({ type: 'FeatureCollection', features: [] }))])
  const empty = createBoundaryIndex(bom)
  assert.equal(empty.count, 0)
  assert.deepEqual(empty.groups, [])
  assert.equal(empty.bounds, null)
  assert.deepEqual(empty.list(), [])
  assert.equal(empty.lookupPoint([0, 0]), null)
  assert.deepEqual(empty.nearest([0, 0]), [])

  assert.throws(() => createBoundaryIndex(rawCollection, { unknownOption: true }), TypeError)
  assert.throws(() => index.list({ badFilter: 'x' }), TypeError)
  assert.throws(() => index.nearest([0, 0], { limit: 0 }), RangeError)
  assert.throws(() => index.nearest([0, 0], { maxMeters: -1 }), RangeError)
  assert.throws(() => createBoundaryIndex({
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', id: 'dup', properties: { name: 'A' }, geometry: datelineBox },
      { type: 'Feature', id: 'dup', properties: { name: 'B' }, geometry: datelineBox },
    ],
  }), RangeError)
})

test('createSgPlanningAreaIndex indexes all 55 URA planning areas with Open Data Licence metadata and accurate lookups', () => {
  const manifestUrl = new URL('../data/sg/planning-areas/manifest.json', import.meta.url)
  const geojsonUrl = new URL('../data/sg/planning-areas/planning-areas.geojson', import.meta.url)
  const manifest = JSON.parse(fs.readFileSync(manifestUrl, 'utf8'))
  const rawBytes = fs.readFileSync(geojsonUrl)

  // Verify SG_PLANNING_AREA_METADATA stays locked to manifest.json and carries explicit caveat.
  for (const key of ['schemaVersion', 'id', 'maintainer', 'dataset', 'publisher', 'sourceUrl', 'sourceAsOf', 'sourceAccessedOn', 'sourceSha256', 'license', 'licenseUrl', 'attribution', 'geometry']) {
    assert.equal(SG_PLANNING_AREA_METADATA[key], manifest[key], `metadata mismatch for ${key}`)
  }
  assert.deepEqual(SG_PLANNING_AREA_METADATA.artifact, manifest.artifact)
  assert.match(SG_PLANNING_AREA_METADATA.caveat, /Indicative planning-area boundaries/u)

  const sg = createSgPlanningAreaIndex()
  assert.equal(sg, createSgPlanningAreaIndex(), 'zero-argument index is cached and frozen')
  const sgFromBytes = createSgPlanningAreaIndex(new Uint8Array(rawBytes))
  assert.equal(sg.count, 55)
  assert.equal(sgFromBytes.count, 55)
  assert.deepEqual(sg.groups, [
    'Central Region',
    'East Region',
    'North Region',
    'North-East Region',
    'West Region',
  ])
  assert.equal(sg.metadata.license, 'Singapore Open Data Licence')
  assert.match(sg.metadata.attribution, /Urban Redevelopment Authority/u)

  // Describe by full ID, case-insensitive name, and short slug
  const bedok = sg.describe('sg-planning-area:bedok')
  assert.ok(bedok)
  assert.equal(bedok.name, 'Bedok')
  assert.equal(bedok.group, 'East Region')
  assert.equal(sg.describe('bedok'), bedok)
  assert.equal(sg.describe('Bedok'), bedok)
  assert.equal(sg.describe('jurong-east')?.name, 'Jurong East')

  // Region & query filtering
  const eastAreas = sg.list({ group: 'East Region' })
  assert.ok(eastAreas.length >= 5 && eastAreas.every(a => a.group === 'East Region'))
  assert.ok(sg.list({ query: 'jurong' }).map(a => a.name).includes('Jurong East'))

  // Point-in-polygon lookups across Singapore mainland, MultiPolygon islands, and offshore sea
  assert.equal(sg.lookupPoint([103.93, 1.324])?.id, 'sg-planning-area:bedok')
  assert.equal(sg.lookupPoint([103.8515, 1.283])?.id, 'sg-planning-area:downtown-core')
  assert.equal(sg.lookupPoint([103.9915, 1.3644])?.id, 'sg-planning-area:changi')
  assert.equal(sg.lookupPoint([103.742, 1.333])?.id, 'sg-planning-area:jurong-east')
  assert.equal(sg.lookupPoint([104.05, 1.41])?.id, 'sg-planning-area:north-eastern-islands')
  assert.equal(sg.lookupPoint([104.25, 1.15]), null)

  // Nearest planning areas around Raffles Place / Marina Bay
  const nearestCentral = sg.nearest([103.8515, 1.283], { limit: 3, maxMeters: 5_000 })
  assert.equal(nearestCentral.length, 3)
  assert.ok(nearestCentral.some(a => a.id === 'sg-planning-area:downtown-core' && a.contains === true))
  assert.ok(nearestCentral[0].distanceMeters <= nearestCentral[1].distanceMeters)
  assert.ok(nearestCentral[1].distanceMeters <= nearestCentral[2].distanceMeters)

  // Reject truncated non-55 collections in createSgPlanningAreaIndex
  assert.throws(() => createSgPlanningAreaIndex({ type: 'FeatureCollection', features: [] }), RangeError)
})

test('boundaries module obeys <300L budget, .d.mts export parity, zero runtime deps, and untouched core.mjs', () => {
  const mjsSource = fs.readFileSync(new URL('../src/boundaries.mjs', import.meta.url), 'utf8')
  const dtsSource = fs.readFileSync(new URL('../src/boundaries.d.mts', import.meta.url), 'utf8')
  const lineCount = mjsSource.split('\n').length
  assert.ok(lineCount < 300, `src/boundaries.mjs must be <300 lines, got ${lineCount}`)
  assert.ok(Buffer.byteLength(mjsSource) <= 20_000)
  assert.doesNotMatch(
    mjsSource,
    /\b(?:require|fetch|eval|Function|window|document|setTimeout|WebSocket|XMLHttpRequest|console)\s*(?:\b|\()/u,
  )

  const runtimeExports = Object.keys(boundaries).sort()
  const declaredExports = [
    ...dtsSource.matchAll(/^export\s+declare\s+(?:const|function)\s+([A-Za-z0-9_]+)/gmu),
  ].map(m => m[1]).sort()
  assert.deepEqual(declaredExports, runtimeExports)

  const coreBytes = fs.readFileSync(new URL('../src/core.mjs', import.meta.url))
  assert.equal(
    createHash('sha256').update(coreBytes).digest('hex'),
    '9d6b4731065454aa20012746387c0165323040372e2c1ca698adc71fda86c330',
  )
})
