import assert from 'node:assert/strict'
import test from 'node:test'
import { sphericalDistanceMeters } from 'agentic-geo/core'
import {
  estimateWalkingMinutes,
  polylineLengthMeters,
  polylineMidpoint,
} from 'agentic-geo/routes'

test('polylineLengthMeters sums multi-segment spherical arcs without mutating inputs', () => {
  const path = Object.freeze([
    Object.freeze([103.8415, 1.2841]),
    Object.freeze([103.8462, 1.2868]),
    Object.freeze([103.8511, 1.2904]),
  ])
  const snapshot = structuredClone(path)
  const expected =
    sphericalDistanceMeters(path[0], path[1], 6371008.8) +
    sphericalDistanceMeters(path[1], path[2], 6371008.8)
  const actual = polylineLengthMeters(new Set(path))
  assert.ok(Math.abs(actual - expected) < 1e-9)
  assert.deepEqual(path, snapshot)

  assert.equal(polylineLengthMeters([[103.85, 1.29], [103.85, 1.29], [103.85, 1.29]]), 0)
  assert.equal(polylineLengthMeters([[-180, 12], [180, 12]]), 0)

  const unit = polylineLengthMeters([[0, 0], [0, 90]], { radiusMeters: 2 })
  assert.ok(Math.abs(unit - Math.PI) < 1e-12)
})

test('polylineMidpoint interpolates 50% cumulative arc length, wraps across the dateline, and freezes output', () => {
  const multi = polylineMidpoint([[0, 0], [0, 1], [0, 3]])
  assert.equal(Object.isFrozen(multi), true)
  assert.equal(multi[0], 0)
  assert.ok(Math.abs(multi[1] - 1.5) < 1e-9)

  const dateline = polylineMidpoint([[179, 2], [-177, 6]])
  assert.equal(Object.isFrozen(dateline), true)
  assert.ok(Math.abs(dateline[0] - -179) < 1e-9)
  assert.ok(Math.abs(dateline[1] - 4) < 1e-9)

  const antimeridian = polylineMidpoint([[179, 10], [-179, 10]])
  assert.equal(Math.abs(antimeridian[0]), 180)
  assert.ok(antimeridian[0] >= -180 && antimeridian[0] <= 180)
  assert.ok(Math.abs(antimeridian[1] - 10) < 1e-9)

  const withZeroSegment = polylineMidpoint([[103.84, 1.28], [103.84, 1.28], [103.86, 1.30]])
  assert.ok(Math.abs(withZeroSegment[0] - 103.85) < 1e-9)
  assert.ok(Math.abs(withZeroSegment[1] - 1.29) < 1e-9)

  const coincident = polylineMidpoint([[-0, -0], [0, 0]])
  assert.equal(Object.isFrozen(coincident), true)
  assert.equal(Object.is(coincident[0], 0), true)
  assert.equal(Object.is(coincident[1], 0), true)
})

test('estimateWalkingMinutes handles zero, sub-minute clamping, custom pace, and invalid inputs', () => {
  assert.equal(estimateWalkingMinutes(0), 0)
  assert.equal(Object.is(estimateWalkingMinutes(-0), 0), true)
  assert.equal(estimateWalkingMinutes(5), 1)
  assert.equal(estimateWalkingMinutes(80), 1)
  assert.equal(estimateWalkingMinutes(420), 5)
  assert.equal(estimateWalkingMinutes(450), 6)
  assert.equal(estimateWalkingMinutes(300, { metersPerMinute: 75 }), 4)

  for (const badMeters of [-1, NaN, Infinity, -Infinity, '80', null, undefined]) {
    assert.throws(() => estimateWalkingMinutes(badMeters))
  }
  for (const badSpeed of [0, -80, NaN, Infinity, '80']) {
    assert.throws(() => estimateWalkingMinutes(100, { metersPerMinute: badSpeed }))
  }
  assert.throws(() => estimateWalkingMinutes(100, null), TypeError)
  assert.throws(() => estimateWalkingMinutes(Number.MAX_VALUE, { metersPerMinute: 0.1 }), RangeError)
})

test('route metric helpers reject too-short, malformed, out-of-range, and overflowing inputs', () => {
  for (const fn of [polylineLengthMeters, polylineMidpoint]) {
    for (const badPoints of [null, undefined, '0,0', 42, [], [[103.85, 1.29]]]) {
      assert.throws(() => fn(badPoints))
    }
    for (const badVertex of [null, [], [103.85], [103.85, 1.29, 0], ['103.85', 1.29], [181, 0], [0, -91], [NaN, 0]]) {
      assert.throws(() => fn([[0, 0], badVertex]))
    }
    for (const badRadius of [0, -1, NaN, Infinity, '6371008.8']) {
      assert.throws(() => fn([[0, 0], [1, 1]], { radiusMeters: badRadius }), RangeError)
    }
    assert.throws(() => fn([[0, 0], [1, 1]], null), TypeError)
    assert.throws(
      () => fn([[0, 0], [180, 0], [0, 0]], { radiusMeters: Number.MAX_VALUE / 4 }),
      RangeError,
    )
  }
})
