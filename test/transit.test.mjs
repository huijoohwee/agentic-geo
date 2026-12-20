import {test} from 'node:test'
import assert from 'node:assert/strict'
import {indexTransit} from '../src/transit.mjs'
const stops=['a','b','c','d'].map((id,i)=>({id,name:id,coords:[103.75+i*.03,1.3]}))
const routes=[{id:'1',mode:'MRT',stops:['a','b','c']},{id:'2',mode:'MRT',stops:['c','d']}]
const model={kind:'model',stops,routes}
test('actual edges, first boarding, staying aboard, changing and a bounded walk',()=>{
  const graph=indexTransit(model)
  assert.equal(graph.edges.length,3)
  const {results}=graph.reach({origin:'a',minutes:60},stops)
  assert.deepEqual(results.map(r=>r.legs.length),[0,1,1,2])
  assert.equal(results[1].seconds-(results[2].seconds-results[1].seconds),240)
  assert.equal(results[3].seconds-(results[2].seconds*2-results[1].seconds),360)
  assert.deepEqual(graph.nearby(stops[0].coords),[{id:'a',meters:0}])
  assert.equal(graph.reach({origin:'d',minutes:1},stops).results.length,1)
  for (const origin of ['?',null]) assert.throws(()=>graph.reach({origin,minutes:15}))
  assert.throws(()=>indexTransit({...model,stops:stops.slice(1)}))
})
const call=(id,t,exit=true,board=true)=>({id,arrival:t,departure:t,exit,board})
test('directed timetable, no early boarding, non-alighting stops, transfer margin and midnight',()=>{
  const runs=[{id:'T',route:'1',calls:[call('a',86390),call('b',86600,false),call('c',86800)]},
    {id:'U',route:'2',calls:[call('c',86979),call('d',87050)]}]
  const reach=origin=>indexTransit({kind:'schedule',runs,routes,stops}).reach({origin,minutes:30,departure:86380},stops)
  assert.deepEqual(reach('a').results.map(r=>r.id),['a','c'])
  assert.deepEqual(reach('d').results.map(r=>r.id),['d'])
  runs[1].calls[0]=call('c',86980)
  assert.equal(reach('a').results.at(-1).seconds,670)
  runs[0].calls[0]=call('a',86379)
  assert.equal(reach('a').results.length,1)
})
