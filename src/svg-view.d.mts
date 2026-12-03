type Point = readonly [longitude:number, latitude:number]
export function projectGeographicPoints(points: readonly Point[], aspect?: number): {x:number;y:number}[]
export function renderSvgView(doc: Document, options: {
  label:string; places: readonly {id:string;label:string;point:Point;glyph?:string;selectable?:boolean}[]
  lines?: readonly (readonly Point[])[]; polygons?: readonly (readonly (readonly Point[])[])[]
  width?:number; height?:number; onSelect?:(id:string)=>void
}): SVGSVGElement
