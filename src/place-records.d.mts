import type { PoiGeometry } from './local-poi.mjs'

export type PlaceRecord = {
  /** Stable within its source, such as `nea-149644` or `osm-node-10946617822`. */
  id: string
  name: string
  /** The source's own label. Grouping categories is each product's choice. */
  category: string
  area: string | null
  /** A shared area ID, such as `sg-planning-area:bedok` or `my-state:johor`. */
  areaId: string | null
  summary: string | null
  geometry: PoiGeometry
}
/** The dataset credit form, except that a file whose source is not on the web can leave out the links. */
export type PlaceCredit = {
  source: string; licence: string; asOf: string; accessedOn: string
  sourceUrl?: string; licenceUrl?: string
  inputSha256?: string; inputRevision?: string; inputPackage?: string; inputNote?: string
  [key: string]: unknown
}
export type PlaceRecords = { credit: PlaceCredit; places: PlaceRecord[] }

export declare const PLACE_RECORDS_SCHEMA: 'place-records/v1'
export declare const PLACE_RECORDS_LIMITS: Readonly<{ maxPlaces: 5000; maxBytes: 499999 }>
export declare function readPlaceRecords(collection: unknown, options?: { maxPlaces?: number; maxBytes?: number }): PlaceRecords
