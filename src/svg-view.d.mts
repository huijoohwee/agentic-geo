type Point = readonly [longitude:number, latitude:number]
type Line = readonly Point[]
type Polygon = readonly Line[]
export type SvgMapPlace = {id:string;label:string;point:Point;glyph?:string;selectable?:boolean;selected?:boolean}
export type SvgMapLayer = {
  lines?: readonly Line[]; polygons?: readonly Polygon[]; fill?:string; stroke?:string; strokeWidth?:number; strokeOpacity?:number; fit?:boolean
}
export function svgGeometry(geometry:unknown): {places:Point[];lines:Line[];polygons:Polygon[]}
export function projectGeographicPoints(points: readonly Point[], aspect?: number): {x:number;y:number}[]
export function renderSvgView(doc: Document, options: {
  label:string; places: readonly SvgMapPlace[]
  lines?: readonly Line[]; polygons?: readonly Polygon[]; layers?: readonly SvgMapLayer[]
  water?:string; pointFill?:string; pointOutline?:string; selectedFill?:string
  width?:number; height?:number; onSelect?:(id:string)=>void
  lineIds?: readonly string[]; lineLabels?: readonly string[]; selectedLineIds?: readonly string[]; onSelectEdge?:(id:string)=>void
}): SVGSVGElement
