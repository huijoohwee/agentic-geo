import type { Pattern, Stop } from './transit.mjs'

export type TransitCredit = {
  source: string; licence: string; accessedOn: string; inputSha256: string
  sourceUrl?: string; licenceUrl?: string; asOf?: string; [key: string]: unknown
}
export type TransitStopRecord = Stop & { codes?: string[] }
export type TransitStopRoute = Pattern & { name: string }
export type TransitStopNetwork = {
  kind: 'model' | 'schedule' | 'points'
  credit: TransitCredit
  stops: TransitStopRecord[]
  routes: TransitStopRoute[]
  /** The timetable day, as YYYYMMDD. Only a schedule has one. */
  serviceDate?: string
}
export type TransitStopCollection = {
  type: 'FeatureCollection'
  attribution: TransitCredit
  transit: { schema: 'transit-stops/v1'; kind: TransitStopNetwork['kind']; routes?: TransitStopRoute[]; serviceDate?: string }
  features: { type: 'Feature'; id: string; properties: { name: string; category: 'Transit'; codes?: string[] }
    geometry: { type: 'Point'; coordinates: [longitude: number, latitude: number] } }[]
}

export declare const TRANSIT_STOPS_SCHEMA: 'transit-stops/v1'
export declare const TRANSIT_STOPS_LIMITS: Readonly<{ maxStops: 1000; maxBytes: 499999 }>
export declare function readTransitStops(collection: unknown, options?: { maxStops?: number; maxBytes?: number }): TransitStopNetwork
export declare function writeTransitStops(network: Omit<TransitStopNetwork, 'routes'> & { routes?: TransitStopRoute[] }): TransitStopCollection
