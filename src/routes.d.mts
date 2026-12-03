/** Decodes latitude-first polyline6 into longitude/latitude vertices. Strict mode rejects malformed tracks. */
export function decodePolyline6ToLngLatPairs(encoded: string, options?: {strict?: boolean}): Array<[number, number]>
