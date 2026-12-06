export type LngLatTuple = readonly [longitude: number, latitude: number]
export type GeographicBoundsTuple = readonly [
  southwest: readonly [west: number, south: number],
  northeast: readonly [east: number, north: number],
]

export type PolygonGeometry = Readonly<{
  type: 'Polygon'
  coordinates: readonly (readonly (readonly [number, number])[])[]
}>

export type MultiPolygonGeometry = Readonly<{
  type: 'MultiPolygon'
  coordinates: readonly (readonly (readonly (readonly [number, number])[])[])[]
}>

export type BoundaryGeometry = PolygonGeometry | MultiPolygonGeometry

export type BoundaryFeature<P extends Record<string, unknown> = Record<string, unknown>> = Readonly<{
  type: 'Feature'
  id?: string | number
  properties?: P | null
  geometry: BoundaryGeometry
}>

export type BoundaryFeatureCollection<P extends Record<string, unknown> = Record<string, unknown>> = Readonly<{
  type: 'FeatureCollection'
  attribution?: string
  features: readonly BoundaryFeature<P>[]
}>

export type BoundaryRecord<P extends Record<string, unknown> = Record<string, unknown>> = Readonly<{
  id: string
  name: string
  group: string | null
  bounds: GeographicBoundsTuple
  centroid: LngLatTuple
  properties: Readonly<P>
}>

export type NearestBoundaryRecord<P extends Record<string, unknown> = Record<string, unknown>> = BoundaryRecord<P> & Readonly<{
  distanceMeters: number
  contains: boolean
}>

export type BoundaryIndexOptions<M = Record<string, unknown>> = Readonly<{
  idProperty?: string | null
  nameProperty?: string | null
  groupProperty?: string | null
  radiusMeters?: number
  metadata?: M | null
}>

export type BoundaryListFilters = Readonly<{
  group?: string | null
  query?: string | null
}>

export type BoundaryNearestOptions = Readonly<{
  limit?: number
  maxMeters?: number
}>

export type BoundaryIndex<
  P extends Record<string, unknown> = Record<string, unknown>,
  M = Record<string, unknown> | null,
> = Readonly<{
  count: number
  groups: readonly string[]
  bounds: GeographicBoundsTuple | null
  metadata: M
  list(filters?: BoundaryListFilters): readonly BoundaryRecord<P>[]
  describe(idOrName: string): BoundaryRecord<P> | null
  lookupPoint(point: LngLatTuple): BoundaryRecord<P> | null
  nearest(point: LngLatTuple, options?: BoundaryNearestOptions): readonly NearestBoundaryRecord<P>[]
}>

export type SgPlanningAreaProperties = Readonly<{
  name: string
  region: string
  role: 'region'
  precision: 'coarse'
  updated: string
}>

export type SgPlanningAreaMetadata = Readonly<{
  schemaVersion: 1
  id: 'sg-planning-areas'
  maintainer: 'agentic-geo'
  dataset: string
  publisher: string
  sourceUrl: string
  sourceAsOf: string
  sourceAccessedOn: string
  sourceSha256: string
  license: 'Singapore Open Data Licence'
  licenseUrl: string
  attribution: string
  geometry: string
  caveat: string
  artifact: Readonly<{
    path: 'planning-areas.geojson'
    bytes: number
    sha256: string
    featureCount: 55
  }>
}>

export type SgPlanningAreaIndexOptions<M = SgPlanningAreaMetadata> = Readonly<{
  radiusMeters?: number
  metadata?: M
}>

export declare const BOUNDARY_EARTH_RADIUS_METERS: 6371008.8
export declare const SG_PLANNING_AREA_METADATA: SgPlanningAreaMetadata

export declare function pointInPolygon(
  point: LngLatTuple,
  featureOrGeometry: BoundaryGeometry | BoundaryFeature,
): boolean

export declare function featureBounds(
  featureOrGeometry: BoundaryGeometry | BoundaryFeature,
): GeographicBoundsTuple

export declare function featureCentroid(
  featureOrGeometry: BoundaryGeometry | BoundaryFeature,
): LngLatTuple

export declare function createBoundaryIndex<
  P extends Record<string, unknown> = Record<string, unknown>,
  M = null,
>(
  featureCollection: BoundaryFeatureCollection<P> | string | Uint8Array,
  options?: BoundaryIndexOptions<M>,
): BoundaryIndex<P, M | null>

export declare function createSgPlanningAreaIndex<M = SgPlanningAreaMetadata>(
  featureCollection?: BoundaryFeatureCollection<SgPlanningAreaProperties> | string | Uint8Array,
  options?: SgPlanningAreaIndexOptions<M>,
): BoundaryIndex<SgPlanningAreaProperties, M>
