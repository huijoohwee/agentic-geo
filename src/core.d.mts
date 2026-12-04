export type RegionalPoiLongitudeSpan = Readonly<{
  center: number
  east: number
  spanDegrees: number
  west: number
}>

export declare function normalizeRegionalPoiLongitude(longitude: number): number
export declare function deriveRegionalPoiLongitudeSpan(longitudes: readonly number[]): RegionalPoiLongitudeSpan
export declare function unwrapRegionalPoiLongitude(
  longitude: number,
  span: Pick<RegionalPoiLongitudeSpan, 'west'>,
): number

export declare function sphericalDistanceMeters(
  from: readonly [longitude: number, latitude: number],
  to: readonly [longitude: number, latitude: number],
  radiusMeters: number,
): number

/** OpenStreetMap web link for one point. Zoom is an integer from 0 to 19 (default 17). */
export declare function openStreetMapPointLink(
  point: readonly [longitude: number, latitude: number],
  zoom?: number,
): string

export declare function geographicBounds(
  points: Iterable<readonly [longitude: number, latitude: number]>,
): readonly [readonly [west: number, south: number], readonly [east: number, north: number]]

export type ScreenPoint<Id = string> = Readonly<{ id: Id, x: number, y: number }>

export type ScreenPointGroup<Id = string> = Readonly<{
  ids: readonly Id[]
  x: number
  y: number
}>

export declare function groupScreenPoints<Id = string>(
  points: Iterable<ScreenPoint<Id>>,
  radiusPixels: number,
): ScreenPointGroup<Id>[]
