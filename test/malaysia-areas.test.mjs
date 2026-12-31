import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadMalaysiaDistricts, loadMalaysiaStates } from 'agentic-geo/malaysia-administrative'
import { MY_AREA_METADATA, MY_DISTRICTS, MY_STATES, malaysiaDistrict, malaysiaState } from 'agentic-geo/malaysia-areas'

const names = collection => collection.features.map(feature => feature.properties.name).sort()

test('every boundary has exactly one area with the same name', async () => {
  assert.deepEqual(MY_STATES.map(state => state.name).sort(), names(await loadMalaysiaStates()))
  assert.equal(MY_STATES.length, 16)
  assert.equal(MY_DISTRICTS.length, 160)
  for (const state of MY_STATES)
    assert.deepEqual(MY_DISTRICTS.filter(district => district.state === state.id).map(district => district.name).sort(),
      names(await loadMalaysiaDistricts(state.name)), state.name)
})

test('state codes follow the published ISO list', () => {
  // Transcribed from the source by code, separately from the table under test.
  assert.deepEqual(Object.fromEntries(MY_STATES.map(({ iso, name }) => [iso, name])), {
    'MY-01': 'Johor', 'MY-02': 'Kedah', 'MY-03': 'Kelantan', 'MY-04': 'Melaka', 'MY-05': 'Negeri Sembilan', 'MY-06': 'Pahang',
    'MY-07': 'Pulau Pinang', 'MY-08': 'Perak', 'MY-09': 'Perlis', 'MY-10': 'Selangor', 'MY-11': 'Terengganu', 'MY-12': 'Sabah',
    'MY-13': 'Sarawak', 'MY-14': 'Kuala Lumpur', 'MY-15': 'Labuan', 'MY-16': 'Putrajaya',
  })
})

test('every ID, code, name and alias finds its own area only', () => {
  for (const [areas, look] of [[MY_STATES, malaysiaState], [MY_DISTRICTS, malaysiaDistrict]]) {
    assert.equal(new Set(areas.map(area => area.id)).size, areas.length)
    for (const area of areas) {
      assert.match(area.id, /^my-(?:state|district):[a-z]+(?:-[a-z]+)*$/u)
      for (const value of [area.id, area.iso, area.name, ...area.aliases].filter(Boolean)) assert.equal(look(value), area, value)
      for (const name of [area.name, ...area.aliases]) assert.equal(look(` ${name.toUpperCase()} `), area, name)
    }
  }
})

test('spellings found in source data resolve', () => {
  for (const [value, id] of Object.entries({ Penang: 'pulau-pinang', malacca: 'melaka', KL: 'kuala-lumpur', 'W.P. Kuala Lumpur': 'kuala-lumpur',
    'W.P. Labuan': 'labuan', 'Wilayah Persekutuan Putrajaya': 'putrajaya', 'NEGERI  SEMBILAN': 'negeri-sembilan' }))
    assert.equal(malaysiaState(value)?.id, 'my-state:' + id, value)
  for (const [value, id] of Object.entries({ 'S.P.Selatan': 'seberang-perai-selatan', 'S.P. Utara': 'seberang-perai-utara', 'Ulu Langat': 'hulu-langat',
    'Larut Dan Matang': 'larut-and-matang', 'Manjung (Dinding)': 'manjung', Ledang: 'tangkak', 'WP. Kuala Lumpur': 'kuala-lumpur', Meradong: 'maradong' }))
    assert.equal(malaysiaDistrict(value)?.id, 'my-district:' + id, value)
})

test('a similar code from another list is refused instead of naming the wrong state', () => {
  assert.equal(malaysiaState('MY-04').name, 'Melaka')
  for (const value of ['MY04', 'MY0401', 'my-04', '04', 4, '', ' ', 'Singapore', null, undefined, {}, ['Johor']]) assert.equal(malaysiaState(value), null, String(value))
  for (const value of ['MY0904', 'MY-04', 'Johor', '', null, undefined, 1]) assert.equal(malaysiaDistrict(value), null, String(value))
})

test('a district must be in the state it is asked for', () => {
  const district = malaysiaDistrict('Batu Pahat')
  assert.equal(district.state, 'my-state:johor')
  for (const state of ['Johor', 'MY-01', 'my-state:johor']) assert.equal(malaysiaDistrict('Batu Pahat', state), district)
  for (const state of ['Kedah', 'Unknown', '', null]) assert.equal(malaysiaDistrict('Batu Pahat', state), null, String(state))
})

test('the tables are immutable and name their source', () => {
  for (const areas of [MY_STATES, MY_DISTRICTS]) assert.ok(Object.isFrozen(areas) && areas.every(area => Object.isFrozen(area) && Object.isFrozen(area.aliases)))
  for (const key of ['source', 'sourceUrl', 'accessedOn', 'caveat']) assert.ok(MY_AREA_METADATA[key], key)
})
