import { geographicBounds, normalizeRegionalPoiLongitude } from './core.mjs'

/** Fit geographic points into percentage coordinates, preserving geographic aspect and wrapped longitude. */
export function projectGeographicPoints(points, aspect = 1) {
  if (!Number.isFinite(aspect) || aspect <= 0) throw new RangeError('Expected a positive viewport aspect ratio')
  const project = makeProjection(points, aspect)
  return points.map(point=>project(point))
}

function makeProjection(points, aspect, minimumSpan = 0) {
  const [[west,south],[east,north]] = points.length ? geographicBounds(points) : [[-180,-90],[180,90]]
  const middle = (north + south) / 2
  const center = (west + east) / 2
  const cosine = Math.abs(middle) === 90 ? 0 : Math.cos(middle * Math.PI / 180)
  const horizontal = Math.max(minimumSpan, east-west)*cosine
  const vertical = Math.max(minimumSpan, north-south)
  const scale = Math.min(horizontal ? 84*aspect/horizontal : Infinity, vertical ? 76/vertical : Infinity)
  return ([longitude,latitude], continuous = false) => Number.isFinite(scale) ? {
    x: 50 + (continuous ? longitude-center : normalizeRegionalPoiLongitude(longitude-center))*cosine*scale/aspect,
    y: 50 + (middle-latitude)*scale,
  } : {x:50,y:50}
}

/** Flatten supported GeoJSON geometries for the shared renderer. Extra axes are ignored. */
export function svgGeometry(input) {
  const places = [], lines = [], polygons = []
  const point = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[1])<=90
  const path = (p, count) => Array.isArray(p) && p.length>=count && p.every(point)
  function append(geometry) {
    const coordinates=geometry?.coordinates
    if (geometry?.type==='GeometryCollection') {
      if (Array.isArray(geometry.geometries)) for (const child of geometry.geometries) append(child)
    } else if (Array.isArray(coordinates)) {
      switch (geometry.type) {
        case 'Point': if (point(coordinates)) places.push(coordinates); break
        case 'MultiPoint': places.push(...coordinates.filter(point)); break
        case 'LineString': if (path(coordinates,2)) lines.push(coordinates); break
        case 'MultiLineString': lines.push(...coordinates.filter(line=>path(line,2))); break
        case 'Polygon': if(coordinates.length && coordinates.every(ring=>path(ring,4))) polygons.push(coordinates); break
        case 'MultiPolygon': polygons.push(...coordinates.filter(poly=>Array.isArray(poly) && poly.length && poly.every(ring=>path(ring,4)))); break
      }
    }
  }
  append(input)
  return {places,lines,polygons}
}

/** A standalone, network-free SVG. Features remain caller-owned; geometry is interpreted as WGS84. */
export function renderSvgView(doc, {
  label, places, lines = [], polygons = [], layers = [], world, water, pointFill, pointOutline, selectedFill,
  width = 640, height = 360, onSelect,
}) {
  if (![width,height].every(value=>Number.isFinite(value) && value > 0)) throw new RangeError('Invalid viewport dimensions')
  const ns = 'http://www.w3.org/2000/svg'
  const node = (tag, attrs) => {
    const element = doc.createElementNS(ns,tag)
    for (const [key,value] of Object.entries(attrs)) element.setAttribute(key,String(value))
    return element
  }
  const svg = node('svg', {xmlns:ns,viewBox:'0 0 '+width+' '+height, width:'100%',height:'100%',class:'agentic-geo-svg',role:onSelect?'group':'img','aria-label':label})
  const shapes = [{polygons, lines}, ...layers]
  const fit = shapes.filter(layer => layer.fit !== false)
  const extent = [...fit.flatMap(layer=>[...(layer.polygons?.flat(2) ?? []), ...(layer.lines?.flat() ?? [])]),
    ...places.map(place=>place.point)]
  const context = extent.length ? extent : shapes.flatMap(layer=>layer.polygons?.flat(2) ?? [])
  const distinct = context.some(([lon,lat])=>lat!==context[0][1] || normalizeRegionalPoiLongitude(lon-context[0][0])!==0)
  const project = makeProjection(world && !distinct ? [] : context, width/height,
    layers.some(layer=>layer.fit===false) ? 0.015 : 0)
  const xy = (coord, continuous = false) => {
    const {x,y} = project(coord,continuous)
    return [x*width/100,y*height/100]
  }
  if (water) svg.append(node('rect',{width,height,fill:water,'aria-hidden':'true'}))
  if (world) {
    const [west] = context.length ? geographicBounds(context)[0] : [-180]
    const origin = 360*Math.floor((west+180)/360)-180
    for (const start of distinct ? [origin-360,origin,origin+360] : [-180]) {
      const [left,top] = xy([start,90],true), [right,bottom] = xy([start+360,-90],true)
      if (left>=width || right<=0 || right<=left || bottom<=top) continue
      const backdrop=world.cloneNode(true)
      for(const [key,value] of Object.entries({x:left,y:top,width:right-left,height:bottom-top})) {
        backdrop.setAttribute(key,String(value))
      }
      svg.append(backdrop)
    }
  }
  for (const layer of [...layers.filter(layer=>layer.fit===false), shapes[0], ...layers.filter(layer=>layer.fit!==false)]) {
    const paint = {...(layer.fill ? {fill:layer.fill} : {}), ...(layer.stroke ? {stroke:layer.stroke} : {}),
      ...(layer.strokeWidth ? {'stroke-width':layer.strokeWidth} : {})}
    for (const polygon of layer.polygons ?? []) {
      const d = polygon.map(ring=>ring.map((point,index)=>(index?'L':'M')+xy(point).join(' ')).join(' ')+' Z').join(' ')
      svg.append(node('path',{d,'fill-rule':'evenodd',class:'agentic-geo-area',...paint}))
    }
    for (const line of layer.lines ?? []) svg.append(node('polyline',{
      points:line.map(point=>xy(point).join(',')).join(' '),class:'agentic-geo-line',...paint,fill:'none',
    }))
  }
  for (const place of places) {
    const [x,y] = xy(place.point)
    const point = node('g',{transform:'translate('+x+' '+y+')','aria-label':place.label,'data-place-id':place.id})
    const title = node('title',{}); title.textContent = place.label
    point.append(title)
    const selectable = onSelect && place.selectable !== false
    if (selectable) {
      // Keep small map symbols legible while providing a full-size pointer target.
      point.append(node('rect',{x:-22,y:-22,width:44,height:44,fill:'transparent','aria-hidden':'true'}))
    }
    const fill = (place.selected && selectedFill) || pointFill
    point.append(node('circle',{r:place.glyph ? 15 : place.selected ? 8 : 6,class:'agentic-geo-point',
      ...(fill ? {fill} : {}), ...(pointOutline ? {stroke:pointOutline,'stroke-width':2} : {})}))
    if (place.selected !== undefined) point.setAttribute('aria-pressed',String(place.selected))
    if (place.glyph) {
      const text = node('text',{'text-anchor':'middle',dy:'.35em',class:'agentic-geo-glyph'})
      text.textContent = place.glyph
      point.append(text)
    }
    if (selectable) {
      point.setAttribute('tabindex','0'); point.setAttribute('role','button')
      point.addEventListener('click',()=>onSelect(place.id))
      point.addEventListener('keydown', event=>{
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault(); onSelect(place.id)
      })
    }
    svg.append(point)
  }
  return svg
}
