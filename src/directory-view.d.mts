export type MapPalette = Record<'water' | 'land' | 'area' | 'area-muted' | 'boundary' | 'label' | 'halo', string> & {route?: string; highlight?: string}
export interface DirectoryPack {
  land: object; areas: object; route?: object; labelProperty?: string; groupProperty?: string; groupFills?: Record<string, keyof MapPalette>
}
export function directoryStyle(pack: DirectoryPack, palette: MapPalette): {version: 8; sources: Record<string,object>; layers: object[]}
export function applyDirectoryPalette(map: {setPaintProperty(layer: string, key: string, value: unknown): unknown}, pack: DirectoryPack, palette: MapPalette): void
export function directorySvgLayers(pack: DirectoryPack, palette: MapPalette): import('./svg-view.mjs').SvgMapLayer[]

export function boundaryLineStyle(palette: MapPalette, kind?: 'coast' | 'area'): {type:'line'; paint:Record<string,string | number>}

export function boundaryHighlightStyle(palette: MapPalette): {type:'fill'; paint:Record<string,string | number>}
