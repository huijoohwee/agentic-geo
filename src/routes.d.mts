export type LngLatPair = readonly [longitude: number, latitude: number]

/** Decodes latitude-first polyline6 into longitude/latitude vertices. Strict mode rejects malformed tracks. */
export function decodePolyline6ToLngLatPairs(encoded: string, options?: { strict?: boolean }): Array<[number, number]>

/** Decodes Google Maps E5 (1e5) latitude-first polylines into [longitude, latitude] vertices. */
export function decodePolyline5ToLngLatPairs(encoded: string, options?: { strict?: boolean }): Array<[number, number]>

/** Encodes [longitude, latitude] vertices into a Google Maps E5 (1e5) latitude-first polyline. */
export function encodeLngLatPairsToPolyline5(points: Iterable<LngLatPair>): string

/** Cumulative spherical path length in metres across two or more WGS84 [longitude, latitude] vertices. */
export function polylineLengthMeters(points: Iterable<LngLatPair>, options?: { radiusMeters?: number }): number

/** Frozen [longitude, latitude] midpoint interpolated at 50% cumulative spherical arc length. */
export function polylineMidpoint(points: Iterable<LngLatPair>, options?: { radiusMeters?: number }): readonly [number, number]

/** Rounded walking duration in minutes (0 for 0 metres, minimum 1 minute for any positive distance). */
export function estimateWalkingMinutes(meters: number, options?: { metersPerMinute?: number }): number
