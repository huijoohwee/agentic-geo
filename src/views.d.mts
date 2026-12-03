export type GeoViewId = '2d-svg' | 'grabmaps' | '2d' | '2d-modern' | '3d' | '3d-modern' | 'offline-directory'
export type GeoViewMode = Exclude<GeoViewId, 'grabmaps'>
export interface GeoView {
  readonly id: GeoViewId
  readonly label: string
  readonly kind: string
  readonly mode: GeoViewMode
  readonly projection: 'mercator' | 'globe' | null
  readonly styleUrl: string | null
  readonly accessibleLabel: string
}
export const grabMapsHost: 'maps.grab.com'
export function isPointInMapViewport(map: {
  getContainer(): {clientWidth: number; clientHeight: number}
  getCenter(): {lng: number}
  getRenderWorldCopies(): boolean | null
  project(point: [number, number]): {x: number; y: number}
}, point: readonly [number, number] | null): boolean
export const geoViews: readonly GeoView[]
export function geoView(id: GeoViewId): GeoView
export function openMapLibreView<T extends { on(event: 'style.load', fn: () => void): unknown; setProjection(value: {type:'globe'|'mercator'}): unknown }, O extends {container: unknown; style: unknown}>(id: Exclude<GeoViewId,'2d-svg'>, createMap: (options: O) => T, options: O, policy?: {allowProvider?:boolean}): T
export function supportsMapWebGL(document: Document): boolean
export function tryOpenOfflineDirectory<T extends {
  on(event:'style.load', fn:()=>void):unknown
  setProjection(value:{type:'globe'|'mercator'}):unknown
  getCanvas(): HTMLCanvasElement
}, O extends {container:HTMLElement; style:unknown}>(createMap:(options:O)=>T, options:O): T | null
