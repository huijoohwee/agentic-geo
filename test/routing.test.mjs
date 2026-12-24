import assert from 'node:assert/strict'
import test from 'node:test'
import { indexRouting, ROUTING_NETWORK_SCHEMA, routingLimits } from 'agentic-geo/routing'
import { polylineLengthMeters } from 'agentic-geo/routes'

// Synthetic streets around an arbitrary origin. No real place or source data.
const at = (x, y) => [103 + x / 1000, 1 + y / 1000]
const both = { walk: 'both', cycle: 'both' }
const network = (nodes, edges, extra = {}) => ({
  schema: ROUTING_NETWORK_SCHEMA, id: 'synthetic', attribution: 'Synthetic fixture', licence: 'MIT', sourceDate: '2026-12-24',
  nodes, edges: edges.map((edge, index) => ({ id: 'e' + index, kind: 'residential', modes: both, ...edge })), ...extra,
})
const near = (actual, expected, tolerance = 0.01) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`)

// 0-1-2 along the bottom, 3-4-5 along the top; 1-4 is a stepped shortcut.
const nodes = [at(0, 0), at(1, 0), at(2, 0), at(0, 1), at(1, 1), at(2, 1)]
const grid = network(nodes, [
  { from: 0, to: 1, name: 'Low Street' }, { from: 1, to: 2, name: 'Low Street' },
  { from: 0, to: 3, name: 'West Lane' }, { from: 3, to: 4, name: 'High Street' }, { from: 4, to: 5, name: 'High Street' },
  { from: 1, to: 4, kind: 'steps' }, { from: 2, to: 5, name: 'East Lane' },
])

test('a route follows streets, keeps partial edges and reports access separately', () => {
  const router = indexRouting(grid)
  const result = router.route({ from: at(0.5, -0.1), to: at(1, 0.5) })
  assert.equal(result.status, 'ok')
  assert.equal(result.basis, 'street-network')
  near(result.meters, polylineLengthMeters([at(0.5, 0), at(1, 0), at(1, 0.5)]))
  near(result.meters, polylineLengthMeters(result.coordinates))
  near(result.seconds, result.meters / (80 / 60))
  near(result.from.accessMeters, 11.12, 0.05)
  assert.equal(result.to.accessMeters < 0.01, true)
  assert.deepEqual(result.steps.map(step => [step.name, step.kind]), [['Low Street', 'residential'], ['', 'steps']])
  assert.equal(result.source.attribution, 'Synthetic fixture')
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.coordinates[0]))
})

test('avoid removes a street kind; factors change the choice but not the reported time', () => {
  const router = indexRouting(grid)
  const trip = { from: at(1, 0), to: at(1, 1) }
  const plain = router.route(trip)
  const avoided = router.route({ ...trip, profile: { avoid: ['steps'] } })
  const disliked = router.route({ ...trip, profile: { factors: { steps: 10 } } })
  assert.equal(plain.steps[0].kind, 'steps')
  near(avoided.meters / plain.meters, 3, 0.01)
  assert.deepEqual(disliked.coordinates, avoided.coordinates)
  near(disliked.seconds, disliked.meters / (80 / 60))
  near(router.route({ ...trip, profile: { factors: { steps: 2 } } }).seconds, plain.seconds)
})

test('one-way streets apply per mode, including a trip backwards along one street', () => {
  const router = indexRouting(network(nodes.slice(0, 2).concat([at(0.5, 1)]), [
    { from: 0, to: 1, modes: { walk: 'both', cycle: 'forward' } }, { from: 1, to: 2 }, { from: 2, to: 0 },
  ]))
  const back = { from: at(0.8, 0), to: at(0.2, 0) }
  const walk = router.route(back), cycle = router.route({ ...back, profile: { mode: 'cycle' } })
  near(walk.meters, polylineLengthMeters([back.from, back.to]))
  assert.ok(cycle.meters > walk.meters * 4)
  near(cycle.meters, polylineLengthMeters(cycle.coordinates))
})

test('a place on a junction can leave by any street there', () => {
  const router = indexRouting(network([at(0, 0), at(1, 0), at(1, 1)], [
    { from: 1, to: 0, modes: { walk: 'forward' } }, { from: 1, to: 2 },
  ]))
  // The first street is one-way towards the west end, so nothing leaves that end.
  assert.equal(router.route({ from: at(0, 0), to: at(1, 1) }).status, 'unreachable')
  near(router.route({ from: at(1, 0), to: at(1, 1) }).meters, polylineLengthMeters([at(1, 0), at(1, 1)]))
  assert.equal(router.route({ from: at(1, 0), to: at(1, 0) }).meters, 0)
})

test('a loop street enters and leaves by the permitted end', () => {
  const router = indexRouting(network([at(0, 0), at(-1, 0)], [
    { from: 1, to: 0 }, { from: 0, to: 0, via: [at(1, 0), at(1, 1), at(0, 1)], modes: { walk: 'forward' } },
  ]))
  const into = router.route({ from: at(-1, 0), to: at(0, 0.5) })
  near(into.meters, polylineLengthMeters([at(-1, 0), at(0, 0), at(1, 0), at(1, 1), at(0, 1), at(0, 0.5)]))
  near(into.meters, polylineLengthMeters(into.coordinates))
  const out = router.route({ from: at(1, 0.5), to: at(-1, 0) })
  near(out.meters, polylineLengthMeters([at(1, 0.5), at(1, 1), at(0, 1), at(0, 0), at(-1, 0)]))
  near(out.meters, polylineLengthMeters(out.coordinates))
})

test('missing streets and disconnected streets are distinct, visible outcomes', () => {
  const router = indexRouting(network([at(0, 0), at(1, 0), at(0, 5), at(1, 5)], [{ from: 0, to: 1 }, { from: 2, to: 3 }]))
  assert.equal(router.route({ from: at(0, 0), to: at(1, 5) }).status, 'unreachable')
  const far = router.route({ from: at(0, 0), to: at(50, 50) })
  assert.deepEqual([far.status, far.side], ['off-network', 'to'])
  assert.equal(router.reach({ from: at(50, 50), seconds: 60 }).status, 'off-network')
})

// A long street with a side street, and a 30 m path near its west end that joins nothing.
const stub = (extraNodes = [], extraEdges = []) => indexRouting(network(
  [at(0, 0), at(12, 0), at(12, 1), at(1, 0.3), at(1.3, 0.3), ...extraNodes],
  [{ from: 0, to: 1, name: 'Main Street' }, { from: 1, to: 2 }, { from: 3, to: 4, kind: 'footway' }, ...extraEdges]))

test('a place beside a cut-off path joins the nearest connected street and reports the longer gap', () => {
  const router = stub(), beside = at(1.1, 0.35), far = at(5, 0)
  const result = router.route({ from: beside, to: far })
  assert.equal(result.status, 'ok')
  assert.equal(result.from.edge, 'e0')
  near(result.from.accessMeters, polylineLengthMeters([beside, at(1.1, 0)]), 0.05)
  near(result.meters, polylineLengthMeters([at(1.1, 0), far]), 0.05)
  const back = router.route({ from: far, to: beside })
  near(back.meters, result.meters)
  assert.equal(back.to.edge, 'e0')
  const cells = router.matrix({ origins: [beside, far], destinations: [far, beside, at(1.25, 0.3)] }).rows
  near(cells[0][0].meters, result.meters)
  near(cells[0][0].accessMeters, result.from.accessMeters + result.to.accessMeters)
  near(cells[1][1].meters, result.meters)
  // Reach starts from the same connected street, so it agrees with the listed times.
  const reached = router.reach({ from: beside, seconds: 120 })
  assert.equal(reached.from.edge, 'e0')
  // Two places on the same cut-off path still use it.
  const local = router.route({ from: beside, to: at(1.25, 0.3) })
  assert.equal(local.from.edge, 'e2')
  near(local.meters, cells[0][2].meters)
  near(local.meters, polylineLengthMeters([at(1.1, 0.3), at(1.25, 0.3)]), 0.05)
})

test('the connected street must be within the snap limit', () => {
  const router = stub(), trip = { from: at(1.1, 0.35), to: at(5, 0), maxSnapMeters: 20 }
  assert.equal(router.route(trip).status, 'unreachable')
  assert.equal(router.matrix({ origins: [trip.from], destinations: [trip.to], maxSnapMeters: 20 }).rows[0][0].status, 'unreachable')
  assert.equal(router.reach({ from: trip.from, seconds: 60, maxSnapMeters: 20 }).from.edge, 'e2')
})

test('two sizeable separate networks are never bridged', () => {
  const router = stub([at(0, 0.6), at(12, 0.6)], [{ from: 5, to: 6, name: 'Far Bank' }])
  // The start is 11 m from the far bank and 56 m from Main Street.
  assert.equal(router.route({ from: at(3, 0.5), to: at(5, 0) }).status, 'unreachable')
  assert.equal(router.matrix({ origins: [at(3, 0.5)], destinations: [at(5, 0)] }).rows[0][0].status, 'unreachable')
})

test('an avoided kind can cut a path off for one profile only', () => {
  const router = indexRouting(network([at(0, 0), at(12, 0), at(1, 0.2), at(1.5, 0.2), at(1, 0)], [
    { from: 0, to: 4 }, { from: 4, to: 1 }, { from: 4, to: 2, kind: 'steps' }, { from: 2, to: 3, kind: 'footway' }]))
  const trip = { from: at(1.4, 0.21), to: at(5, 0) }
  assert.equal(router.route(trip).from.edge, 'e3')
  const level = router.route({ ...trip, profile: { avoid: ['steps'] } })
  assert.equal(level.from.edge, 'e1')
  assert.ok(level.steps.every(step => step.kind !== 'steps'))
  assert.equal(router.route(trip).from.edge, 'e3')
})

test('the matrix matches single routes and a brute-force reference on random networks', () => {
  let seed = 7
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let round = 0; round < 12; round += 1) {
    const points = Array.from({ length: 25 }, () => at(random() * 10, random() * 10))
    const edges = Array.from({ length: 50 }, () => {
      const from = Math.floor(random() * 25), to = (from + 1 + Math.floor(random() * 24)) % 25
      return { from, to, kind: random() < 0.3 ? 'steps' : 'path',
        modes: { walk: ['both', 'forward', 'backward'][Math.floor(random() * 3)] } }
    })
    const profile = { factors: { steps: 1.7 } }
    const cost = points.map((_, a) => points.map((_, b) => a === b ? 0 : Infinity))
    for (const { from, to, kind, modes } of edges) {
      const weight = polylineLengthMeters([points[from], points[to]]) * (kind === 'steps' ? 1.7 : 1)
      if (modes.walk !== 'backward') cost[from][to] = Math.min(cost[from][to], weight)
      if (modes.walk !== 'forward') cost[to][from] = Math.min(cost[to][from], weight)
    }
    for (let k = 0; k < 25; k += 1) for (let a = 0; a < 25; a += 1) for (let b = 0; b < 25; b += 1)
      cost[a][b] = Math.min(cost[a][b], cost[a][k] + cost[k][b])
    const router = indexRouting(network(points, edges))
    const used = [...new Set(edges.flatMap(edge => [edge.from, edge.to]))].slice(0, 12)
    const { rows } = router.matrix({ origins: used.map(i => points[i]), destinations: used.map(i => points[i]), profile })
    used.forEach((a, row) => used.forEach((b, column) => {
      const cell = rows[row][column], single = router.route({ from: points[a], to: points[b], profile })
      assert.equal(cell.status, single.status)
      if (cell.status !== 'ok') return assert.equal(cost[a][b], Infinity)
      near(cell.meters, single.meters, 1e-6)
      near(single.meters, single.steps.reduce((sum, step) => sum + step.meters, 0), 1e-6)
      near(single.steps.reduce((sum, step) => sum + step.meters * (step.kind === 'steps' ? 1.7 : 1), 0), cost[a][b], 0.01)
    }))
  }
})

test('reach clips streets at the time limit and honours direction', () => {
  const router = indexRouting(network([at(0, 0), at(1, 0), at(2, 0)], [{ from: 0, to: 1 }, { from: 1, to: 2, modes: { walk: 'forward' } }]))
  const length = lines => lines.reduce((sum, line) => sum + polylineLengthMeters(line), 0)
  const middle = router.reach({ from: at(0.5, 0), seconds: 30 })
  near(length(middle.lines), 80, 0.01)
  const forward = router.reach({ from: at(1, 0), seconds: 30, profile: { metersPerSecond: 1 } })
  near(length(forward.lines), 60, 0.01)
  near(length(router.reach({ from: at(2, 0), seconds: 30 }).lines), 0)
  near(length(router.reach({ from: at(0.5, 0), seconds: 7200 }).lines), polylineLengthMeters([at(0, 0), at(2, 0)]))
})

test('invalid networks and requests are refused and input is not mutated', () => {
  const before = JSON.stringify(grid)
  const router = indexRouting(grid)
  router.matrix({ origins: [at(0, 0)], destinations: [at(2, 1)] })
  assert.equal(JSON.stringify(grid), before)
  const edge = { from: 0, to: 1 }
  for (const bad of [
    { ...grid, schema: 'other' }, { ...grid, attribution: '' }, { ...grid, licence: undefined }, { ...grid, edges: [] },
    network(nodes, [{ from: 0, to: 9 }]), network(nodes, [{ ...edge, modes: {} }]), network(nodes, [{ ...edge, modes: { drive: 'both' } }]),
    network(nodes, [{ ...edge, id: 'x' }, { ...edge, id: 'x' }]), network([[NaN, 1], at(1, 0)], [edge]),
  ]) assert.throws(() => indexRouting(bad))
  const trip = { from: at(0, 0), to: at(1, 0) }
  assert.throws(() => router.route({ ...trip, profile: { factors: { steps: 0.5 } } }), RangeError)
  assert.throws(() => router.route({ ...trip, profile: { mode: 'drive' } }), RangeError)
  assert.throws(() => router.route({ ...trip, maxSnapMeters: routingLimits.snapMeters + 1 }), RangeError)
  assert.throws(() => router.route({ ...trip, from: [181, 0] }), RangeError)
  assert.throws(() => router.reach({ from: at(0, 0), seconds: 0 }), RangeError)
  assert.throws(() => router.matrix({ origins: Array(51).fill(at(0, 0)), destinations: Array(50).fill(at(1, 0)) }), RangeError)
})
