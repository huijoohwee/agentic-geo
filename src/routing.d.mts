type Point = readonly [longitude: number, latitude: number]
export type RoutingMode = 'walk' | 'cycle'
export type RoutingDirection = 'both' | 'forward' | 'backward'

export type RoutingNetwork = Readonly<{
  schema: 'agentic-geo/routing-network/v1'
  id: string
  attribution: string
  licence: string
  sourceDate: string
  nodes: readonly Point[]
  edges: readonly Readonly<{
    id: string
    /** Node indexes. */
    from: number
    to: number
    /** Interior vertices from `from` to `to`. */
    via?: readonly Point[]
    kind: string
    name?: string
    modes: Readonly<Partial<Record<RoutingMode, RoutingDirection>>>
  }>[]
}>

export type RoutingProfile = Readonly<{
  /** Defaults to walk. */
  mode?: RoutingMode
  metersPerSecond?: number
  /** Street kinds the route must not use. */
  avoid?: readonly string[]
  /** Preference per street kind. 1 is neutral and larger values are less preferred. Never changes reported time. */
  factors?: Readonly<Record<string, number>>
}>

export type RoutingSource = Readonly<{ id: string, attribution: string, licence: string, sourceDate: string }>
/** The street a place joined. It can differ by trip when the nearest street is a cut-off fragment. */
export type RoutingPlace = Readonly<{ edge: string, point: Point, accessMeters: number }>
export type OffNetwork = Readonly<{ status: 'off-network', side: 'from' | 'to', source: RoutingSource }>

export type StreetRoute = Readonly<{
  status: 'ok'
  basis: 'street-network'
  mode: RoutingMode
  meters: number
  seconds: number
  coordinates: readonly Point[]
  steps: readonly Readonly<{ name: string, kind: string, meters: number }>[]
  from: RoutingPlace
  to: RoutingPlace
  source: RoutingSource
}>

export type MatrixCell =
  | Readonly<{ status: 'ok', meters: number, seconds: number, accessMeters: number }>
  | Readonly<{ status: 'off-network', side: 'from' | 'to' }>
  | Readonly<{ status: 'unreachable' }>

export type StreetReach = Readonly<{
  status: 'ok'
  basis: 'street-network'
  mode: RoutingMode
  seconds: number
  from: RoutingPlace
  lines: readonly (readonly Point[])[]
  source: RoutingSource
}>

export declare const ROUTING_NETWORK_SCHEMA: 'agentic-geo/routing-network/v1'
export declare const routingAssumptions: readonly string[]
export declare const routingLimits: Readonly<{
  nodes: number, edges: number, vertices: number, matrixPairs: number, snapMeters: number, reachSeconds: number
}>

/** Validates and indexes one network. Throws on malformed input and never makes a request. */
export declare function indexRouting(network: RoutingNetwork): Readonly<{
  source: RoutingSource
  counts: Readonly<{ nodes: number, edges: number }>
  route(input: { from: Point, to: Point, profile?: RoutingProfile, maxSnapMeters?: number }):
    StreetRoute | OffNetwork | Readonly<{ status: 'unreachable', source: RoutingSource }>
  matrix(input: {
    origins: readonly Point[], destinations: readonly Point[], profile?: RoutingProfile, maxSnapMeters?: number
  }): Readonly<{ basis: 'street-network', mode: RoutingMode, rows: readonly (readonly MatrixCell[])[], source: RoutingSource }>
  reach(input: { from: Point, seconds: number, profile?: RoutingProfile, maxSnapMeters?: number }): StreetReach | OffNetwork
}>
