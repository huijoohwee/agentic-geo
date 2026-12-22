import test from 'node:test'
import assert from 'node:assert/strict'
import { geoView, geoViews, openMapLibreView, tryOpenOfflineDirectory } from '../src/views.mjs'
import { directoryStyle, applyDirectoryPalette, directorySvgLayers, boundaryLineStyle } from '../src/directory-view.mjs'
import { projectGeographicPoints, renderSvgView, svgGeometry } from '../src/svg-view.mjs'

const palette = {water:'blue',land:'white',area:'gray','area-muted':'silver',boundary:'black',label:'navy',halo:'white'}
function pack(lng, lat) {
  const feature = {type:'Feature',properties:{name:'Synthetic area'},geometry:{type:'Polygon',coordinates:[
    [[lng,lat],[lng+0.1,lat],[lng,lat+0.1],[lng,lat]],
  ]}}
  return {land:feature,areas:{type:'FeatureCollection',features:[feature]}}
}
test('seven stable views use the selected renderer, projection and permitted provider', () => {
  assert.deepEqual(geoViews.map(v=>v.id),['2d-svg','grabmaps','2d','2d-modern','3d','3d-modern','offline-directory'])
  assert.equal(geoView('grabmaps').mode,'2d-modern')
  assert.throws(()=>geoView('unknown'),RangeError)
  let projection, opened
  const create = options => {
    opened = options
    return {on:(event,fn)=>{assert.equal(event,'style.load'); fn()},setProjection:function(value){ projection=value.type }}
  }
  for (const view of geoViews.filter(v=>v.projection)) {
    const style = directoryStyle(pack(101.69,3.14),palette)
    const options = {container:{},style}
    openMapLibreView(view.id,create,options,{allowProvider:view.id==='grabmaps'})
    assert.equal(opened,options); assert.equal(projection,view.projection)
  }
  assert.throws(()=>openMapLibreView('grabmaps',create,{container:{},style:'provider'}),/explicitly enabled/)
  assert.throws(()=>openMapLibreView('offline-directory',create,{container:{},style:'remote'}),/bundled/)
  assert.throws(()=>openMapLibreView('offline-directory',create,{container:{},style:{version:8,layers:[],sources:{land:{type:'geojson',data:'remote'}}}}),/inline/)
})
test('region packs and theme changes use supplied geometry and labels', () => {
  for (const coord of [[103.8,1.3],[101.69,3.14],[121.47,31.23]]) {
    const data = {...pack(...coord),labelProperty:'localName',groupProperty:'zone',groupFills:{west:'area-muted'}}
    const style = directoryStyle(data,palette)
    assert.equal(style.sources.areas.data,data.areas)
    assert.deepEqual(style.layers.at(-1).layout['text-field'],['get','localName'])
    const calls=[]
    applyDirectoryPalette({setPaintProperty:(...args)=>calls.push(args)},data,palette)
    assert.ok(calls.some(([id,key,color])=>id==='sea' && key==='background-color' && color==='blue'))
  }
})
test('offline directory falls back only for an unavailable GPU', () => {
  let cleared=0
  let released=0, supports=true
  const container={replaceChildren(){cleared++},classList:{remove(){}},ownerDocument:{
    createElement:()=>({getContext:()=>supports ? {getExtension:()=>({loseContext:()=>{released++}})} : null}),
  }}
  const style=directoryStyle(pack(103.8,1.3),palette)
  const map={on(){},setProjection(){},getCanvas:()=>({getContext:()=>({})})}
  assert.equal(tryOpenOfflineDirectory(()=>map,{container,style}),map)
  assert.equal(tryOpenOfflineDirectory(()=>({...map,getCanvas:()=>({getContext:()=>null})}),{container,style}),null)
  assert.equal(tryOpenOfflineDirectory(()=>{throw Error('WebGL unavailable')},{container,style}),null)
  supports=false
  assert.throws(()=>tryOpenOfflineDirectory(()=>map,{container,style:'remote'}),/bundled/)
  assert.equal(tryOpenOfflineDirectory(()=>assert.fail('A GPU is unavailable'),{container,style}),null)
  assert.equal(released,3)
  assert.equal(cleared,2)
})
test('SVG view handles empty, co-located, dateline, keyboard and polygon holes', () => {
  assert.deepEqual(projectGeographicPoints([]),[])
  assert.deepEqual(projectGeographicPoints([[0,90],[2,90]]),[{x:50,y:50},{x:50,y:50}])
  const [left,right]=projectGeographicPoints([[179,0],[-179,0]],3)
  assert.ok(left.x < right.x)
  const doc={createElementNS(ns,tag) { return {tag,children:[],attrs:{},events:{},setAttribute(k,v){this.attrs[k]=v},
    append(...children){this.children.push(...children)},addEventListener(k,fn){this.events[k]=fn}} }}
  let picked
  const selectedEdges=[]
  const ring=[[179,0],[-179,0],[179,1],[179,0]]
  const svg=renderSvgView(doc,{label:'Places', polygons:[[ring,ring]], lines:[ring], lineIds:['walk/a'], lineLabels:['Cafe walk'],
    places:[{label:'A',id:'a',point:[180,0]}, {label:'Home',id:'home',point:[179,1],selectable:false}],
    onSelect:id=>{picked=id}, onSelectEdge:id=>selectedEdges.push(id)})
  assert.equal(svg.children[0].attrs['fill-rule'],'evenodd')
  assert.equal(svg.children[0].attrs.d.split(' Z').length,3)
  assert.equal(svg.children[1].tag,'polyline')
  const edgeTarget = svg.children[2]
  assert.equal(edgeTarget.attrs['data-selection-target'],'geo.edge.3b-2p-30-2z-1b-2p')
  assert.equal(edgeTarget.attrs['aria-label'],'Select Cafe walk')
  edgeTarget.events.keydown({key:'Enter',preventDefault(){}})
  assert.deepEqual(selectedEdges,['walk/a'])
  assert.equal(svg.children[1].attrs['aria-pressed'],'true')
  assert.equal(edgeTarget.attrs['aria-pressed'],'true')
  const [,target,mark] = svg.children[3].children
  assert.equal(svg.children[3].attrs['data-selection-target'],'geo.poi.2p')
  assert.deepEqual([target.tag,target.attrs.x,target.attrs.y,target.attrs.width,target.attrs.height],
    ['rect','-22','-22','44','44'])
  assert.equal(mark.attrs.r,'6')
  assert.ok(!svg.children[4].children.some(child=>child.tag==='rect'))
  svg.children[3].events.keydown({key:'Enter',preventDefault(){}})
  assert.equal(picked,'a')
  const layer = svgGeometry({type:'Polygon',coordinates:[[[103.80,1.2],[103.9,1.2],[103.9,1.4],[103.80,1.2]]]})
  const local = renderSvgView(doc,{label:'Local directory', places:[{id:'a',label:'A',point:[103.85,1.29]}],
    layers:[{...layer,fit:false,fill:'white',stroke:'black',strokeOpacity:0.65}],water:'blue'})
  assert.equal(local.children[0].attrs.fill,'blue')
  assert.equal(local.children[1].attrs.fill,'white')
  assert.equal(local.children[1].attrs['stroke-opacity'],'0.65')
  assert.notEqual(local.children[1].attrs.d,'M320 180L320 180L320 180L320 180 Z')
  assert.equal(local.children[2].attrs.transform,'translate(320 180)')
  const scene = renderSvgView(doc,{label:'Local', selectedFill:'gold',
    places:[{id:'a',label:'A',point:[103.85,1.29],selected:true}]})
  assert.equal(scene.children[0].attrs['aria-pressed'],'true')
  assert.equal(scene.children[0].children.at(-1).attrs.fill,'gold')
  const selectedRoute = renderSvgView(doc,{label:'Selected route', places:[], lines:[ring], lineIds:['walk/a'],
    selectedLineIds:['walk/a'], onSelectEdge(){}})
  assert.equal(selectedRoute.children[0].attrs['aria-pressed'],'true')
  assert.equal(selectedRoute.children[1].attrs['aria-pressed'],'true')
  let selectedLineIds = []
  const renderRoute = () => renderSvgView(doc,{label:'Route selection',places:[],lines:[ring],lineIds:['walk/a'],
    lineLabels:['Cafe walk'],selectedLineIds,onSelectEdge:id=>{selectedLineIds=[id]}})
  const beforeRedraw = renderRoute()
  beforeRedraw.children[1].events.click()
  const afterRedraw = renderRoute()
  assert.equal(afterRedraw.children[0].attrs['aria-pressed'],'true')
  assert.equal(afterRedraw.children[1].attrs['aria-pressed'],'true')
})

test('local directory renderers share the protected Singapore data and palette roles', async () => {
  const { readFile } = await import('node:fs/promises')
  const data = async name => JSON.parse(await readFile(new URL(import.meta.resolve('agentic-geo/data/'+name))))
  const areas = await data('sg/planning-areas.geojson')
  const pack = {...await data('sg/land.json'), areas}
  const style = directoryStyle(pack,palette)
  const layers = directorySvgLayers(pack,palette)
  assert.equal(style.sources.areas.data.features.length,55)
  assert.equal(layers.length,56)
  assert.ok(layers.every(layer=>layer.fit===false && layer.polygons.length))
  assert.equal(layers[1].fill,palette[pack.groupFills[areas.features[0].properties.region] ?? 'area'])
  const world = await data('world/land.json')
  assert.ok(directorySvgLayers(world,palette).some(layer=>layer.polygons.length))
})

test('coasts and administrative areas share stroke styles across renderers', () => {
  const data = pack(103.8, 1.3), style = directoryStyle(data, palette), svg = directorySvgLayers(data, palette)
  for (const [index, id, kind] of [[0, 'coast', 'coast'], [1, 'district-border', 'area']]) {
    const line = boundaryLineStyle(palette, kind), layer = style.layers.find(item => item.id === id)
    assert.deepEqual(layer.paint, line.paint)
    assert.equal(svg[index].stroke, line.paint['line-color'])
    assert.equal(svg[index].strokeWidth, line.paint['line-width'])
    assert.equal(svg[index].strokeOpacity, line.paint['line-opacity'] ?? 1)
  }
  assert.throws(() => boundaryLineStyle(palette, 'unknown'), RangeError)
})
