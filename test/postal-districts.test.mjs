import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SG_POSTAL_DISTRICTS, SG_POSTAL_DISTRICT_METADATA, sgPostalDistrict } from 'agentic-geo/postal-districts'

// Transcribed from the source document in sector order, separately from the district-ordered table under test.
const DISTRICT_BY_SECTOR = {
  1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 9: 4, 10: 4,
  11: 5, 12: 5, 13: 5, 14: 3, 15: 3, 16: 3, 17: 6, 18: 7, 19: 7, 20: 8,
  21: 8, 22: 9, 23: 9, 24: 10, 25: 10, 26: 10, 27: 10, 28: 11, 29: 11, 30: 11,
  31: 12, 32: 12, 33: 12, 34: 13, 35: 13, 36: 13, 37: 13, 38: 14, 39: 14, 40: 14,
  41: 14, 42: 15, 43: 15, 44: 15, 45: 15, 46: 16, 47: 16, 48: 16, 49: 17, 50: 17,
  51: 18, 52: 18, 53: 19, 54: 19, 55: 19, 56: 20, 57: 20, 58: 21, 59: 21, 60: 22,
  61: 22, 62: 22, 63: 22, 64: 22, 65: 23, 66: 23, 67: 23, 68: 23, 69: 24, 70: 24,
  71: 24, 72: 25, 73: 25, 75: 27, 76: 27, 77: 26, 78: 26, 79: 28, 80: 28, 81: 17,
  82: 19,
}
const two = value => String(value).padStart(2, '0')

test('every possible postal sector resolves to its published district or to nothing', () => {
  assert.equal(Object.keys(DISTRICT_BY_SECTOR).length, 81)
  for (let sector = 0; sector < 100; sector++) {
    const expected = DISTRICT_BY_SECTOR[sector]
    assert.deepEqual(sgPostalDistrict(two(sector) + '0001'),
      expected ? { district: two(expected), sector: two(sector) } : null, 'sector ' + two(sector))
  }
})

test('the 28 districts list each sector once', () => {
  assert.deepEqual(SG_POSTAL_DISTRICTS.map(item => item.district), Array.from({ length: 28 }, (_, i) => two(i + 1)))
  const sectors = SG_POSTAL_DISTRICTS.flatMap(item => item.sectors)
  assert.equal(sectors.length, 81)
  assert.equal(new Set(sectors).size, 81)
})

test('only a six-digit postcode string is accepted', () => {
  for (const value of ['', '46001', '4600166', ' 460016', '46001a', '４６００１６', 460016, null, undefined, {}, ['460016']])
    assert.equal(sgPostalDistrict(value), null, String(value))
})

test('the table is immutable and names its source', () => {
  assert.ok(Object.isFrozen(SG_POSTAL_DISTRICTS) && SG_POSTAL_DISTRICTS.every(item => Object.isFrozen(item) && Object.isFrozen(item.sectors)))
  assert.ok(Object.isFrozen(sgPostalDistrict('460016')))
  assert.match(SG_POSTAL_DISTRICT_METADATA.inputSha256, /^[a-f0-9]{64}$/u)
  for (const key of ['source', 'sourceUrl', 'asOf', 'accessedOn', 'caveat']) assert.ok(SG_POSTAL_DISTRICT_METADATA[key], key)
})
