import { sphericalDistanceMeters } from './core.mjs'

// On-device street routing over a caller-supplied network. No network requests, storage or DOM access.
export const ROUTING_NETWORK_SCHEMA = 'agentic-geo/routing-network/v1'

export const routingLimits = Object.freeze({
  nodes: 100_000, edges: 200_000, vertices: 1_000_000, matrixPairs: 2_500, snapMeters: 500, reachSeconds: 7_200,
})

export const routingAssumptions = Object.freeze([
  'Times use one constant speed per profile and exclude waiting, signals, gradients and stairs.',
  'The straight line between a place and its nearest mapped street is reported as access and excluded from totals.',
  'Mapped streets can be incomplete or out of date. Physical access is unverified.',
])

const EARTH_RADIUS_METERS = 6371008.8
const CELL_DEGREES = 0.0025
// Connected streets shorter than this in total are a cut-off fragment, such as a path that meets a plaza missing from the map.
const FRAGMENT_METERS = 1_000
const MAX_COMPONENT_SETS = 16
const MODES = Object.freeze({ walk: 80 / 60, cycle: 250 / 60 })
const DIRECTIONS = new Set(['both', 'forward', 'backward'])

const clean = value => (Object.is(value, -0) ? 0 : value)
const distance = (a, b) => sphericalDistanceMeters(a, b, EARTH_RADIUS_METERS)
const cellOf = value => Math.floor(value / CELL_DEGREES)

function readPoint(point, label) {
  if (!Array.isArray(point) || point.length !== 2 || !point.every(value => typeof value === 'number')) {
    throw new TypeError(`${label} must be [longitude, latitude]`)
  }
  const [longitude, latitude] = point
  if (!Number.isFinite(longitude) || Math.abs(longitude) > 180 || !Number.isFinite(latitude) || Math.abs(latitude) > 90) {
    throw new RangeError(`${label} must be finite longitude and latitude in degrees`)
  }
  return Object.freeze([clean(longitude), clean(latitude)])
}

function readText(value, label) {
  if (typeof value !== 'string' || !value.trim() || value.length > 500) throw new TypeError(`${label} must be nonempty text`)
  return value
}

function readProfile(profile = {}) {
  if (profile === null || typeof profile !== 'object') throw new TypeError('Expected a routing profile object')
  const { mode = 'walk', avoid = [], factors = {} } = profile
  if (!Object.hasOwn(MODES, mode)) throw new RangeError(`Unsupported routing mode: ${mode}`)
  const { metersPerSecond = MODES[mode] } = profile
  if (!Number.isFinite(metersPerSecond) || metersPerSecond <= 0) throw new RangeError('Speed must be positive and finite')
  if (!Array.isArray(avoid) || avoid.some(kind => typeof kind !== 'string')) throw new TypeError('avoid must list street kinds')
  if (factors === null || typeof factors !== 'object') throw new TypeError('factors must map street kinds to numbers')
  // A factor below 1 would break the straight-line bound used by the search.
  for (const value of Object.values(factors)) {
    if (!Number.isFinite(value) || value < 1) throw new RangeError('Preference factors must be finite and at least 1')
  }
  return { mode, metersPerSecond, avoid: new Set(avoid), factors: new Map(Object.entries(factors)) }
}

function createQueue() {
  const heap = []
  return {
    get size() { return heap.length },
    push(cost, node) {
      let index = heap.length
      heap.push([cost, node])
      while (index > 0) {
        const parent = (index - 1) >> 1
        if (heap[parent][0] <= heap[index][0]) break
        ;[heap[parent], heap[index]] = [heap[index], heap[parent]]
        index = parent
      }
    },
    pop() {
      const top = heap[0], last = heap.pop()
      if (heap.length) {
        heap[0] = last
        for (let index = 0; ;) {
          let least = index
          for (const child of [2 * index + 1, 2 * index + 2]) {
            if (child < heap.length && heap[child][0] < heap[least][0]) least = child
          }
          if (least === index) break
          ;[heap[least], heap[index]] = [heap[index], heap[least]]
          index = least
        }
      }
      return top
    },
  }
}

function readNetwork(network) {
  if (network?.schema !== ROUTING_NETWORK_SCHEMA) throw new TypeError(`Expected ${ROUTING_NETWORK_SCHEMA}`)
  const source = Object.freeze({
    id: readText(network.id, 'Network id'),
    attribution: readText(network.attribution, 'Network attribution'),
    licence: readText(network.licence, 'Network licence'),
    sourceDate: readText(network.sourceDate, 'Network source date'),
  })
  if (!Array.isArray(network.nodes) || network.nodes.length < 2 || network.nodes.length > routingLimits.nodes ||
      !Array.isArray(network.edges) || !network.edges.length || network.edges.length > routingLimits.edges) {
    throw new RangeError('Routing network is empty or exceeds its limits')
  }
  const nodes = network.nodes.map((point, index) => readPoint(point, `Node ${index}`))
  const ids = new Set()
  let vertices = 0
  const edges = network.edges.map((edge, index) => {
    const { id, from, to, kind, name = '', modes, via = [] } = edge ?? {}
    readText(id, `Edge ${index} id`)
    readText(kind, `Edge ${id} kind`)
    if (ids.has(id)) throw new TypeError(`Duplicate edge: ${id}`)
    ids.add(id)
    if (![from, to].every(node => Number.isInteger(node) && node >= 0 && node < nodes.length)) {
      throw new RangeError(`Edge ${id} names an unknown node`)
    }
    if (typeof name !== 'string' || !Array.isArray(via)) throw new TypeError(`Edge ${id} is malformed`)
    if (modes === null || typeof modes !== 'object' || !Object.entries(modes).length ||
        Object.entries(modes).some(([mode, way]) => !Object.hasOwn(MODES, mode) || !DIRECTIONS.has(way))) {
      throw new TypeError(`Edge ${id} has invalid modes`)
    }
    const line = [nodes[from], ...via.map(point => readPoint(point, `Edge ${id} vertex`)), nodes[to]]
    vertices += line.length
    if (vertices > routingLimits.vertices) throw new RangeError('Routing network exceeds its vertex limit')
    const marks = [0]
    for (let at = 1; at < line.length; at += 1) {
      if (Math.abs(line[at][0] - line[at - 1][0]) > 1) throw new RangeError(`Edge ${id} spans too much longitude`)
      marks.push(marks[at - 1] + distance(line[at - 1], line[at]))
    }
    return { id, from, to, kind, name, modes: { ...modes }, line, marks, meters: marks.at(-1) }
  })
  return { source, nodes, edges }
}

const interpolate = (a, b, ratio) => [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio]

function pointAt({ line, marks, meters }, along) {
  if (along <= 0) return line[0]
  if (along >= meters) return line.at(-1)
  let at = 1
  while (marks[at] < along) at += 1
  return interpolate(line[at - 1], line[at], (along - marks[at - 1]) / (marks[at] - marks[at - 1]))
}

/** Edge geometry between two positions in metres, reversed when start is after end. */
function slice(edge, start, end) {
  const low = Math.min(start, end), high = Math.max(start, end)
  const points = [pointAt(edge, low)]
  edge.line.forEach((point, index) => { if (edge.marks[index] > low && edge.marks[index] < high) points.push(point) })
  points.push(pointAt(edge, high))
  return start <= end ? points : points.reverse()
}

function appendLine(target, points) {
  for (const point of points) {
    const last = target.at(-1)
    if (!last || last[0] !== point[0] || last[1] !== point[1]) target.push(point)
  }
}

const freezeLine = points => Object.freeze(points.map(point => Object.freeze([...point])))

export function indexRouting(network) {
  const { source, nodes, edges } = readNetwork(network)
  const links = nodes.map(() => [])
  const cells = new Map()
  edges.forEach((edge, index) => {
    links[edge.from].push({ edge: index, to: edge.to, forward: true })
    links[edge.to].push({ edge: index, to: edge.from, forward: false })
    for (let at = 1; at < edge.line.length; at += 1) {
      const [a, b] = [edge.line[at - 1], edge.line[at]]
      for (let x = cellOf(Math.min(a[0], b[0])); x <= cellOf(Math.max(a[0], b[0])); x += 1) {
        for (let y = cellOf(Math.min(a[1], b[1])); y <= cellOf(Math.max(a[1], b[1])); y += 1) {
          const key = x + ':' + y
          if (!cells.has(key)) cells.set(key, [])
          cells.get(key).push([index, at])
        }
      }
    }
  })

  const allows = (edge, profile, forward) => {
    const way = edge.modes[profile.mode]
    return Boolean(way) && !profile.avoid.has(edge.kind) && (way === 'both' || way === (forward ? 'forward' : 'backward'))
  }
  const usable = (edge, profile) => allows(edge, profile, true) || allows(edge, profile, false)
  const weigh = (edge, meters, profile) => meters * (profile.factors.get(edge.kind) ?? 1)

  const componentSets = new Map()
  /** Streets grouped by connection for one mode and set of avoided kinds, ignoring direction. */
  function components(profile) {
    const key = JSON.stringify([profile.mode, ...[...profile.avoid].sort()])
    if (componentSets.has(key)) return componentSets.get(key)
    const parent = nodes.map((_, index) => index), meters = new Map()
    const find = node => {
      while (parent[node] !== node) node = parent[node] = parent[parent[node]]
      return node
    }
    const open = edges.filter(edge => usable(edge, profile))
    for (const edge of open) parent[find(edge.from)] = find(edge.to)
    for (const edge of open) meters.set(find(edge.from), (meters.get(find(edge.from)) ?? 0) + edge.meters)
    const found = {
      of: index => find(edges[index].from),
      fragment: index => meters.get(find(edges[index].from)) < FRAGMENT_METERS,
    }
    if (componentSets.size >= MAX_COMPONENT_SETS) componentSets.clear()
    componentSets.set(key, found)
    return found
  }

  /** The nearest street, plus the nearest one outside any cut-off fragment. Both are within the limit. */
  function snapPoint(input, profile, maxMeters, label) {
    const point = readPoint(input, label), { of, fragment } = components(profile)
    const nearest = nearestStreet(point, profile, maxMeters)
    if (!nearest) return null
    const connected = fragment(nearest.edge) ? nearestStreet(point, profile, maxMeters, index => !fragment(index)) : nearest
    return { nearest, connected: connected ?? nearest, component: of(nearest.edge) }
  }
  // Places on the same connected streets keep their nearest street. Otherwise a cut-off fragment gives way.
  const pair = (start, end) => start.component === end.component
    ? [start.nearest, end.nearest] : [start.connected, end.connected]

  function nearestStreet(point, profile, maxMeters, accept = () => true) {
    if (!Number.isFinite(maxMeters) || maxMeters <= 0 || maxMeters > routingLimits.snapMeters) {
      throw new RangeError(`Snap distance must be within ${routingLimits.snapMeters} metres`)
    }
    const latitudeScale = Math.PI / 180 * EARTH_RADIUS_METERS
    const longitudeScale = latitudeScale * Math.max(0.01, Math.cos(point[1] * Math.PI / 180))
    const dx = maxMeters / longitudeScale, dy = maxMeters / latitudeScale
    let best = null
    for (let x = cellOf(point[0] - dx); x <= cellOf(point[0] + dx); x += 1) {
      for (let y = cellOf(point[1] - dy); y <= cellOf(point[1] + dy); y += 1) {
        for (const [index, at] of cells.get(x + ':' + y) ?? []) {
          const edge = edges[index]
          if (!usable(edge, profile) || !accept(index)) continue
          const a = edge.line[at - 1], b = edge.line[at]
          const ax = (a[0] - point[0]) * longitudeScale, ay = (a[1] - point[1]) * latitudeScale
          const bx = (b[0] - a[0]) * longitudeScale, by = (b[1] - a[1]) * latitudeScale
          const span = bx * bx + by * by
          const ratio = span ? Math.min(1, Math.max(0, -(ax * bx + ay * by) / span)) : 0
          const away = Math.hypot(ax + bx * ratio, ay + by * ratio)
          if (away > maxMeters || (best && (away > best.away || (away === best.away && index >= best.edge)))) continue
          best = { edge: index, along: edge.marks[at - 1] + (edge.marks[at] - edge.marks[at - 1]) * ratio, away }
        }
      }
    }
    if (!best) return null
    const position = pointAt(edges[best.edge], best.along)
    return { ...best, point: position, away: distance(point, position) }
  }

  // A place on a junction can use every street there, whatever the direction of the street it snapped to.
  const junction = ({ edge: index, along }) => {
    const edge = edges[index]
    if (along <= 1e-6) return [{ node: edge.from, end: along, meters: 0 }]
    return edge.meters - along <= 1e-6 ? [{ node: edge.to, end: along, meters: 0 }] : []
  }
  const exits = (place, profile) => {
    const edge = edges[place.edge], list = junction(place)
    if (allows(edge, profile, true)) list.push({ node: edge.to, end: edge.meters, meters: edge.meters - place.along })
    if (allows(edge, profile, false)) list.push({ node: edge.from, end: 0, meters: place.along })
    return list
  }
  const entries = (place, profile) => {
    const edge = edges[place.edge], list = junction(place)
    if (allows(edge, profile, true)) list.push({ node: edge.from, end: 0, meters: place.along })
    if (allows(edge, profile, false)) list.push({ node: edge.to, end: edge.meters, meters: edge.meters - place.along })
    return list
  }

  /** Settles nodes in cost order. `goals` stops the scan early; `bound` is a lower bound toward one goal. */
  function scan(place, profile, { goals = null, bound = () => 0, limit = Infinity, plain = false } = {}) {
    const cost = new Map(), previous = new Map(), settled = new Set(), queue = createQueue()
    const waiting = goals && new Set(goals)
    const edgeCost = (edge, meters) => plain ? meters : weigh(edge, meters, profile)
    const offer = (node, value, step) => {
      if (value > limit || value >= (cost.get(node) ?? Infinity)) return
      cost.set(node, value)
      previous.set(node, step)
      queue.push(value + bound(node), node)
    }
    for (const { node, end, meters } of exits(place, profile)) offer(node, edgeCost(edges[place.edge], meters), { exit: end })
    while (queue.size && !(waiting && !waiting.size)) {
      const [, node] = queue.pop()
      if (settled.has(node)) continue
      settled.add(node)
      waiting?.delete(node)
      for (const link of links[node]) {
        const edge = edges[link.edge]
        if (settled.has(link.to) || !allows(edge, profile, link.forward)) continue
        offer(link.to, cost.get(node) + edgeCost(edge, edge.meters), { node, ...link })
      }
    }
    return { cost, previous, settled }
  }

  function direct(from, to, profile) {
    if (from.edge !== to.edge) return null
    if (from.along === to.along) return 0
    if (!allows(edges[from.edge], profile, to.along > from.along)) return null
    return weigh(edges[from.edge], Math.abs(to.along - from.along), profile)
  }

  function choose(from, to, profile, found) {
    let best = null
    const same = direct(from, to, profile)
    if (same !== null) best = { cost: same, node: null }
    for (const { node, end, meters } of entries(to, profile)) {
      if (!found.settled.has(node)) continue
      const total = found.cost.get(node) + weigh(edges[to.edge], meters, profile)
      if (!best || total < best.cost) best = { cost: total, node, entry: end }
    }
    return best
  }

  /** Ordered pieces of travelled edges as [edge, start metres, end metres]. */
  function trace(from, to, best, found) {
    if (best.node === null) return [[edges[from.edge], from.along, to.along]]
    const pieces = [[edges[to.edge], best.entry, to.along]]
    let step = found.previous.get(best.node)
    for (; step.exit === undefined; step = found.previous.get(step.node)) {
      const edge = edges[step.edge]
      pieces.push(step.forward ? [edge, 0, edge.meters] : [edge, edge.meters, 0])
    }
    pieces.push([edges[from.edge], from.along, step.exit])
    return pieces.reverse()
  }

  const place = value => Object.freeze({
    edge: edges[value.edge].id, point: Object.freeze([...value.point]), accessMeters: value.away,
  })
  const missing = side => Object.freeze({ status: 'off-network', side, source })

  function route({ from, to, profile, maxSnapMeters = 150 } = {}) {
    const rules = readProfile(profile)
    const origin = snapPoint(from, rules, maxSnapMeters, 'Route start')
    const destination = snapPoint(to, rules, maxSnapMeters, 'Route end')
    if (!origin || !destination) return missing(!origin ? 'from' : 'to')
    const [start, end] = pair(origin, destination)
    const goals = entries(end, rules).map(item => item.node)
    const found = scan(start, rules, { goals, bound: node => distance(nodes[node], end.point) * (1 - 1e-6) })
    const best = choose(start, end, rules, found)
    if (!best) return Object.freeze({ status: 'unreachable', source })
    const coordinates = [], steps = []
    let meters = 0
    for (const [edge, begin, finish] of trace(start, end, best, found)) {
      const length = Math.abs(finish - begin)
      if (!length) continue
      meters += length
      appendLine(coordinates, slice(edge, begin, finish))
      const last = steps.at(-1)
      if (last && last.name === edge.name && last.kind === edge.kind) last.meters += length
      else steps.push({ name: edge.name, kind: edge.kind, meters: length })
    }
    if (coordinates.length < 2) coordinates.splice(0, coordinates.length, start.point, end.point)
    return Object.freeze({
      status: 'ok', basis: 'street-network', mode: rules.mode, meters, seconds: meters / rules.metersPerSecond,
      coordinates: freezeLine(coordinates), steps: Object.freeze(steps.map(Object.freeze)),
      from: place(start), to: place(end), source,
    })
  }

  function matrix({ origins, destinations, profile, maxSnapMeters = 150 } = {}) {
    if (!Array.isArray(origins) || !Array.isArray(destinations) || !origins.length || !destinations.length) {
      throw new TypeError('Expected origin and destination points')
    }
    if (origins.length * destinations.length > routingLimits.matrixPairs) {
      throw new RangeError(`A matrix is limited to ${routingLimits.matrixPairs} pairs`)
    }
    const rules = readProfile(profile)
    const ends = destinations.map((point, index) => snapPoint(point, rules, maxSnapMeters, `Destination ${index}`))
    const rows = origins.map((point, index) => {
      const origin = snapPoint(point, rules, maxSnapMeters, `Origin ${index}`)
      const pairs = ends.map(end => origin && end && pair(origin, end))
      // An origin beside a fragment can start from two streets, so each start is scanned once.
      const scans = new Map()
      for (const [start] of pairs.filter(Boolean)) if (!scans.has(start)) {
        const goals = pairs.flatMap(item => item?.[0] === start ? entries(item[1], rules).map(entry => entry.node) : [])
        scans.set(start, scan(start, rules, { goals }))
      }
      return Object.freeze(pairs.map(item => {
        if (!item) return Object.freeze({ status: 'off-network', side: !origin ? 'from' : 'to' })
        const [start, end] = item, found = scans.get(start)
        const best = choose(start, end, rules, found)
        if (!best) return Object.freeze({ status: 'unreachable' })
        const meters = trace(start, end, best, found).reduce((sum, [, begin, finish]) => sum + Math.abs(finish - begin), 0)
        return Object.freeze({ status: 'ok', meters, seconds: meters / rules.metersPerSecond, accessMeters: start.away + end.away })
      }))
    })
    return Object.freeze({ basis: 'street-network', mode: rules.mode, rows: Object.freeze(rows), source })
  }

  /** Streets reachable within a time limit. Preference factors do not apply; avoided kinds do. */
  function reach({ from, seconds, profile, maxSnapMeters = 150 } = {}) {
    const rules = readProfile(profile)
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > routingLimits.reachSeconds) {
      throw new RangeError(`Reach must be within ${routingLimits.reachSeconds} seconds`)
    }
    const origin = snapPoint(from, rules, maxSnapMeters, 'Reach origin')
    if (!origin) return missing('from')
    const start = origin.connected
    const limit = seconds * rules.metersPerSecond
    const { cost, settled } = scan(start, rules, { limit, plain: true })
    const lines = []
    edges.forEach((edge, index) => {
      const spans = []
      const add = (begin, end) => { if (end - begin > 1e-6) spans.push([begin, end]) }
      if (allows(edge, rules, true)) {
        if (settled.has(edge.from)) add(0, Math.min(edge.meters, limit - cost.get(edge.from)))
        if (index === start.edge) add(start.along, Math.min(edge.meters, start.along + limit))
      }
      if (allows(edge, rules, false)) {
        if (settled.has(edge.to)) add(Math.max(0, edge.meters - limit + cost.get(edge.to)), edge.meters)
        if (index === start.edge) add(Math.max(0, start.along - limit), start.along)
      }
      spans.sort((a, b) => a[0] - b[0])
      const merged = []
      for (const span of spans) {
        const last = merged.at(-1)
        if (last && span[0] <= last[1] + 1e-6) last[1] = Math.max(last[1], span[1])
        else merged.push(span)
      }
      for (const [begin, end] of merged) lines.push(freezeLine(slice(edge, begin, end)))
    })
    return Object.freeze({
      status: 'ok', basis: 'street-network', mode: rules.mode, seconds, from: place(start), lines: Object.freeze(lines), source,
    })
  }

  return Object.freeze({ source, counts: Object.freeze({ nodes: nodes.length, edges: edges.length }), route, matrix, reach })
}
