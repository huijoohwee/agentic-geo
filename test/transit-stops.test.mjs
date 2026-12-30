import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createSgPlanningAreaIndex } from '../src/boundaries.mjs'
import { indexTransit } from '../src/transit.mjs'
import { TRANSIT_STOPS_LIMITS, readTransitStops, writeTransitStops } from 'agentic-geo/transit-stops'

const directory = new URL('../data/sg/rail/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('manifest.json', directory), 'utf8'))
const bytes = readFileSync(new URL('stations.geojson', directory))
const pack = JSON.parse(bytes)

const credit = { source: 'Test', licence: 'Fixture', accessedOn: '2026-01-01', inputSha256: 'a'.repeat(64) }
const network = () => ({
  kind: 'schedule', credit: { ...credit }, serviceDate: '20260102',
  stops: [{ id: '07', name: 'First', codes: ['07', 'X7'], coords: [103.8, 1.3] }, { id: '7', name: 'Second', coords: [103.9, 1.3] }],
  routes: [{ id: 'L', name: 'Local', mode: 'Bus', stops: ['07', '7'] }],
})

test('the Singapore rail pack matches its manifest and credit', () => {
  assert.equal(bytes.length, manifest.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest.sha256)
  assert.equal(manifest.path, 'data/sg/rail/stations.geojson')
  assert.deepEqual(pack.attribution, manifest.attribution)
  for (const key of ['source', 'sourceUrl', 'licence', 'licenceUrl', 'asOf', 'accessedOn']) assert.ok(manifest.attribution[key], key)
  assert.equal(pack.features.length, manifest.review.stopCount)
  assert.equal(pack.transit.routes.length, manifest.review.routeCount)
})

test('the pack holds stations and routes only', () => {
  assert.deepEqual(Object.keys(pack).sort(), ['attribution', 'features', 'transit', 'type'])
  for (const feature of pack.features) assert.deepEqual(Object.keys(feature.properties), ['name', 'category', 'codes'])
})

test('the pack reads as a rail model within the tightest consumer budget', () => {
  const rail = readTransitStops(pack, { maxStops: 250, maxBytes: 65_536 })
  const codes = rail.stops.flatMap(stop => stop.codes)
  assert.equal(new Set(codes).size, codes.length, 'a station code belongs to one station')
  // LTA's own totals of open stations, after the December 2026 extension.
  const onLine = prefix => codes.filter(code => code.startsWith(prefix)).length
  assert.deepEqual([onLine('TE'), onLine('DT')], [29, 37])
  const areas = createSgPlanningAreaIndex()
  for (const stop of rail.stops) assert.ok(areas.lookupPoint(stop.coords), stop.name)
  const find = name => rail.stops.find(stop => stop.name === name)
  assert.deepEqual(find('Marina Bay').codes, ['NS27', 'CC33', 'TE20'])
  assert.equal(areas.lookupPoint(find('Bedok').coords).name, 'Bedok')
  const index = indexTransit(rail)
  assert.equal(index.nearby(find('Bedok').coords)[0].id, find('Bedok').id)
  const reached = index.reach({ origin: find('Bedok').id, minutes: 60 }, [find('Tampines')]).results
  assert.equal(reached.length, 1)
})

test('writing and reading keep stops, order, credit and service day, and leave runs out', () => {
  const input = { ...network(), runs: [{ id: 'private' }] }
  input.stops[0].note = 'private'
  input.routes[0].operator = 'private'
  const before = structuredClone(input)
  const written = writeTransitStops(input)
  assert.deepEqual(input, before)
  assert.equal(JSON.stringify(written).includes('private'), false)
  assert.deepEqual(readTransitStops(JSON.parse(JSON.stringify(written))), network())
  assert.deepEqual(writeTransitStops(readTransitStops(pack)), pack)
  const { routes: _routes, serviceDate: _day, ...points } = network()
  assert.deepEqual(readTransitStops(writeTransitStops({ ...points, kind: 'points' })), { ...points, kind: 'points', routes: [] })
})

test('malformed collections are rejected', () => {
  const cases = {
    'no features': c => { c.features = [] },
    'wrong type': c => { c.type = 'Feature' },
    'another schema': c => { c.transit.schema = 'transit-stops/v2' },
    'unknown kind': c => { c.transit.kind = 'live' },
    'blank licence': c => { c.attribution.licence = '' },
    'missing source': c => { delete c.attribution.source },
    'impossible date': c => { c.attribution.accessedOn = '2026-02-30' },
    'bad digest': c => { c.attribution.inputSha256 = 'A'.repeat(64) },
    'empty feature': c => { c.features[0] = null },
    'another category': c => { c.features[0].properties.category = 'Food' },
    'blank name': c => { c.features[0].properties.name = ' ' },
    'numeric ID': c => { c.features[1].id = 7 },
    'padded ID': c => { c.features[1].id = '7 ' },
    'repeated ID': c => { c.features[1].id = '07' },
    'codes without the ID': c => { c.features[0].properties.codes = ['X7'] },
    'longitude out of range': c => { c.features[0].geometry.coordinates = [181, 1.3] },
    'text coordinate': c => { c.features[0].geometry.coordinates = ['103.8', 1.3] },
    'line geometry': c => { c.features[0].geometry.type = 'LineString' },
    'no routes': c => { delete c.transit.routes },
    'empty routes': c => { c.transit.routes = [] },
    'unnamed route': c => { delete c.transit.routes[0].name },
    'one-stop route': c => { c.transit.routes[0].stops = ['07'] },
    'unknown route stop': c => { c.transit.routes[0].stops.push('unknown') },
    'repeated route stop': c => { c.transit.routes[0].stops = ['07', '07'] },
    'routes on points': c => { c.transit.kind = 'points'; delete c.transit.serviceDate },
    'service day on a model': c => { c.transit.kind = 'model' },
    'malformed service day': c => { c.transit.serviceDate = '2026-01-02' },
  }
  for (const [name, change] of Object.entries(cases)) {
    const collection = writeTransitStops(network())
    change(collection)
    assert.throws(() => readTransitStops(collection), /Invalid transit stops/, name)
  }
  for (const value of [null, undefined, [], 'text', {}]) assert.throws(() => readTransitStops(value), /Invalid transit stops/)
  for (const value of [undefined, {}, { ...network(), stops: [null] }, { ...network(), routes: undefined }, { ...network(), routes: [null] }])
    assert.throws(() => writeTransitStops(value), /Invalid transit stops/)
})

test('callers can tighten the size limits but not raise them', () => {
  const collection = writeTransitStops(network())
  assert.throws(() => readTransitStops(collection, { maxStops: 1 }), /number of stops/)
  const size = Buffer.byteLength(JSON.stringify(collection))
  assert.equal(readTransitStops(collection, { maxBytes: size }).stops.length, 2)
  assert.throws(() => readTransitStops(collection, { maxBytes: size - 1 }), /size/)
  for (const [key, most] of Object.entries(TRANSIT_STOPS_LIMITS))
    for (const value of [0, -1, 1.5, most + 1, '5', null]) assert.throws(() => readTransitStops(collection, { [key]: value }), /Expected/)
})
