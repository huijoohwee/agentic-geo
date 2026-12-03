import { strict as assert } from 'node:assert'
import test from 'node:test'
import { geographicBounds } from '../src/core.mjs'

test('a directory or scene can fit an iterable across the dateline', () => {
  const points = Object.freeze([Object.freeze([179, 5]), Object.freeze([182, -3]), Object.freeze([-179, 7])])
  const bounds = geographicBounds(points.values())
  assert.deepEqual(bounds, [[179, -3], [182, 7]])
  assert.ok(Object.isFrozen(bounds) && bounds.every(Object.isFrozen))
  assert.deepEqual(geographicBounds([[-180, 90], [180, 90]]), [[-180, 90], [-180, 90]])
  assert.deepEqual(geographicBounds([[103.8, 1.3]]), [[103.8, 1.3], [103.8, 1.3]])
})

test('empty, malformed or non-finite coordinates fail before camera use', () => {
  for (const points of [[], [null], [[1, 2, 3]]]) assert.throws(() => geographicBounds(points), TypeError)
  for (const point of [[Infinity, 0], [0, NaN], [0, -91], ['10', 0]]) {
    assert.throws(() => geographicBounds([point]), RangeError)
  }
})
