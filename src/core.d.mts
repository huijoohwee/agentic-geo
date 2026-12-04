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
