import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PLACE_RECORDS_LIMITS, PLACE_RECORDS_SCHEMA, readPlaceRecords } from 'agentic-geo/place-records'

const credit = () => ({ source: 'Test', sourceUrl: 'https://example.com/data', licence: 'Fixture', licenceUrl: 'https://example.com/licence',
  asOf: '2025-12', accessedOn: '2026-01-01', inputSha256: 'b'.repeat(64) })
const ring = [[103.8, 1.3], [103.9, 1.3], [103.9, 1.4], [103.8, 1.3]]
const collection = () => ({
  type: 'FeatureCollection', attribution: credit(), features: [
    { type: 'Feature', id: 'nea-100001', geometry: { type: 'Point', coordinates: [103.8, 1.3] }, properties: { name: 'First market',
      category: 'Hawker centre', area: 'Bedok', areaId: 'sg-planning-area:bedok', summary: '1 Test Street, Singapore 100001', units: [{ id: 'private' }] } },
    { type: 'Feature', id: 'osm-way-2', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { name: 'Second place', category: 'amenity:cafe' } },
  ],
})

test('places return the shared fields, with null where the source gives none', () => {
  const input = collection(), before = structuredClone(input), result = readPlaceRecords(input)
  assert.deepEqual(result, { credit: credit(), places: [
    { id: 'nea-100001', name: 'First market', category: 'Hawker centre', area: 'Bedok', areaId: 'sg-planning-area:bedok',
      summary: '1 Test Street, Singapore 100001', geometry: { type: 'Point', coordinates: [103.8, 1.3] } },
    { id: 'osm-way-2', name: 'Second place', category: 'amenity:cafe', area: null, areaId: null, summary: null,
      geometry: { type: 'Polygon', coordinates: [ring] } },
  ] })
  result.credit.source = 'changed'; result.places[0].geometry.coordinates[0] = 0
  assert.deepEqual(input, before)
})

test('a named schema is accepted and a later one is refused', () => {
  assert.equal(readPlaceRecords({ ...collection(), schema: PLACE_RECORDS_SCHEMA }).places.length, 2)
  for (const schema of ['place-records/v2', '', null]) assert.throws(() => readPlaceRecords({ ...collection(), schema }), /Invalid place records: schema/)
})

test('incomplete or unsafe records are rejected with their position', () => {
  const cases = {
    'place 2 ID': [f => { f.id = 'nea-100001' }, f => { delete f.id }, f => { f.id = 7 }, f => { f.id = 'two words' }, f => { f.id = 'a'.repeat(121) }],
    'place 2 name': [f => { delete f.properties.name }, f => { f.properties.name = ' ' }, f => { f.properties.name = 'Line\nbreak' }, f => { f.properties.name = 'a'.repeat(601) }],
    'place 2 category': [f => { delete f.properties.category }, f => { f.properties.category = 3 }],
    'place 2 area': [f => { f.properties.areaId = 'my-state:johor' }, f => { f.properties.area = '' }, f => { Object.assign(f.properties, { area: 'Johor', areaId: 'a b' }) }],
    'place 2 summary': [f => { f.properties.summary = '' }],
    'place 2 geometry': [f => { f.geometry = null }, f => { f.geometry = { type: 'LineString', coordinates: ring } },
      f => { f.geometry = { type: 'Point', coordinates: [181, 0] } }, f => { f.geometry = { type: 'Polygon', coordinates: [ring.slice(0, 3)] } }],
    'place 2': [f => { f.type = 'Place' }, f => { f.properties = null }],
  }
  for (const [message, changes] of Object.entries(cases)) for (const [index, change] of changes.entries()) {
    const input = collection(); change(input.features[1])
    assert.throws(() => readPlaceRecords(input), { name: 'RangeError', message: 'Invalid place records: ' + message }, `${message} ${index}`)
  }
  const missing = collection(); missing.features[1] = null
  assert.throws(() => readPlaceRecords(missing), /Invalid place records: place 2$/)
})

test('the source credit follows the dataset rule and names the right file', () => {
  for (const change of [c => { delete c.attribution }, c => { c.attribution.licence = '' }]) {
    const input = collection(); change(input)
    assert.throws(() => readPlaceRecords(input), { message: 'Invalid place records: attribution source or licence' })
  }
  const nested = collection(); nested.attribution.units = { source: 'Other' }
  assert.throws(() => readPlaceRecords(nested), { message: 'Invalid place records: attribution.units source or licence' })
})

test('a private source may have no link, but a link that is given must be secure', () => {
  const input = collection(); delete input.attribution.sourceUrl; delete input.attribution.licenceUrl
  assert.equal(readPlaceRecords(input).credit.sourceUrl, undefined)
  for (const key of ['sourceUrl', 'licenceUrl']) for (const value of ['http://example.com', 'javascript:alert(1)', '', null]) {
    const bad = collection(); bad.attribution[key] = value
    assert.throws(() => readPlaceRecords(bad), { message: 'Invalid place records: attribution links' }, `${key} ${value}`)
  }
})

test('collections stay within the format limits or a tighter budget', () => {
  assert.throws(() => readPlaceRecords(collection(), { maxPlaces: 1 }), /number of places/)
  assert.throws(() => readPlaceRecords(collection(), { maxBytes: 200 }), /size/)
  assert.throws(() => readPlaceRecords({ ...collection(), features: [] }), /number of places/)
  for (const options of [{ maxPlaces: 0 }, { maxPlaces: 1.5 }, { maxPlaces: PLACE_RECORDS_LIMITS.maxPlaces + 1 }, { maxBytes: 500_000 }])
    assert.throws(() => readPlaceRecords(collection(), options), /^RangeError: Expected max/)
  for (const value of [null, [], 'text', {}, { type: 'FeatureCollection' }]) assert.throws(() => readPlaceRecords(value), /Invalid place records: collection/)
})
