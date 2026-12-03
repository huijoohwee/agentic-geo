import test from 'node:test'
import assert from 'node:assert/strict'
import {decodePolyline6ToLngLatPairs as decode} from 'agentic-geo/routes'
import {isPointInMapViewport} from 'agentic-geo/views'
import {directoryStyle, applyDirectoryPalette} from 'agentic-geo/directory-view'

test('polyline6 keeps Graph imports compatible and strictly validates saved tracks', () => {
  assert.deepEqual(decode('??AC@A'), [[0,0],[0.000002,0.000001],[0.000003,0]])
  assert.deepEqual(decode('??AC@A',{strict:true}), decode('??AC@A'))
  assert.deepEqual(decode('??_'), [[0,0]])
  for (const bad of ['??_', '??A', '??  ', '~~~~~~?A']) assert.throws(()=>decode(bad,{strict:true}),RangeError)
})
test('viewport uses CSS pixels, current projection and world-copy policy', () => {
  const size={clientWidth:20, clientHeight:10}
  const map={getContainer:()=>size, getCenter:()=>({lng:179}), getRenderWorldCopies:()=>true,
    project:([lng,lat])=>({x:lng-170,y:5-lat})}
  assert.equal(isPointInMapViewport(map,[-179,5]),true)
  assert.equal(isPointInMapViewport(map,[170,-5]),true)
  assert.equal(isPointInMapViewport(map,[169,0]),false)
  assert.equal(isPointInMapViewport(map,[-179,6]),false)
  map.getRenderWorldCopies=()=>false
  assert.equal(isPointInMapViewport(map,[-179,0]),false)
  assert.equal(isPointInMapViewport(map,null),false)
  size.clientWidth=0
  assert.equal(isPointInMapViewport(map,[170,0]),false)
})
test('directory adds a supplied route below labels and recolors it with the map', () => {
  const data={type:'FeatureCollection',features:[]}, pack={land:data,areas:data}
  assert.equal(directoryStyle(pack,{}).sources['directory-route'],undefined)
  pack.route={type:'LineString',coordinates:[[1,2],[1,3],[2,3]]}
  const style=directoryStyle(pack,{route:'blue'})
  assert.equal(style.sources['directory-route'].data,pack.route)
  assert.deepEqual(style.layers.slice(-2).map(l=>l.id),['directory-route','district-label'])
  const paint=[]
  applyDirectoryPalette({setPaintProperty:(...v)=>paint.push(v)},pack,{route:'red'})
  assert.ok(paint.some(([id,key,value])=>id==='directory-route' && key==='line-color' && value==='red'))
})
