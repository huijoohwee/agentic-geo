export const LOCAL_POI_MAX_BYTES: 500000
type Position = [number, number]
export type PoiGeometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Position[][][] }
export function normalizePoiGeometry(value: unknown): PoiGeometry | null

type Fields = Record<string, unknown>
export interface LocalPoiImportPolicy<P> {
  attribution: string
  /** Withhold unapproved records before examining their coordinates. */
  accepts(type: PoiGeometry['type'], properties: Fields): boolean
  /** Return only the caller's approved output fields, or a diagnostic that rejects the file. */
  project(feature: Fields, properties: Fields, role: 'place' | 'region', featureNumber: number):
    { id: string | number; properties: P } | { error: string }
}
export type PoiProvenance = {
  inputBytes: number; outputBytes: number; inputSha256: string; outputSha256: string
  pointCount: number; regionCount: number; withheldCount: number
}
/** Imports local UTF-8 bytes without I/O. A review error blocks import before parsing.
 * expectedText binds a separately decoded preview to the selected file. The output digest
 * covers the UTF-8 bytes of JSON.stringify(featureCollection), without a trailing newline.
 */
export function importLocalPoiGeoJson<P>(
  bytes: Uint8Array, policy: LocalPoiImportPolicy<P> | { error: string }, expectedText?: string,
): Promise<{ ok: false; error: string } | {
  ok: true
  featureCollection: {
    type: 'FeatureCollection'; attribution: string
    features: { type: 'Feature'; id: string | number; properties: P; geometry: PoiGeometry }[]
  }
  provenance: PoiProvenance
}>
