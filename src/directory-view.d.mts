export type MapPalette = Record<'water' | 'land' | 'area' | 'area-muted' | 'boundary' | 'label' | 'halo', string>
export interface DirectoryPack {
  land: object; areas: object; labelProperty?: string; groupProperty?: string; groupFills?: Record<string, keyof MapPalette>
}
export function directoryStyle(pack: DirectoryPack, palette: MapPalette): {version: 8; sources: Record<string,object>; layers: object[]}
export function applyDirectoryPalette(map: {setPaintProperty(layer: string, key: string, value: unknown): unknown}, pack: DirectoryPack, palette: MapPalette): void
