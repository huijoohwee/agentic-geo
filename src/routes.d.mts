/** Decodes latitude-first polyline6 into longitude/latitude vertices. Strict mode rejects malformed tracks. */
export function decodePolyline6ToLngLatPairs(encoded: string, options?: { strict?: boolean }): Array<[number, number]>

/** Decodes Google Maps E5 (1e5) latitude-first polylines into [longitude, latitude] vertices. */
export function decodePolyline5ToLngLatPairs(encoded: string, options?: { strict?: boolean }): Array<[number, number]>

/** Encodes [longitude, latitude] vertices into a Google Maps E5 (1e5) latitude-first polyline. */
export function encodeLngLatPairsToPolyline5(points: Iterable<readonly [longitude: number, latitude: number]>): string
