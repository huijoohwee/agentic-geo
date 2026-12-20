import {sphericalDistanceMeters} from './core.mjs'

// Planning assumptions for the estimate model, never applied to scheduled rides.
export const transitAssumptions = Object.freeze({
  walkMetersPerMinute:75, maxWalkMeters:1500, waitSeconds:240, transferSeconds:360,
  railMetersPerSecond:11, lightRailMetersPerSecond:7, stopSeconds:35, scheduledChangeSeconds:180,
})
const A = transitAssumptions
const meters = (a,b) => Math.ceil(sphericalDistanceMeters(a,b,6371000))
const walking = m => Math.ceil(60*m/A.walkMetersPerMinute)
function check(valid) {
  if (!valid) throw RangeError('Invalid transit network or query')
}

export function indexTransit(network) {
  const {kind, stops, routes, runs} = network
  check((kind==='model' || kind==='schedule') && stops.length>0 && stops.length<=1000 && routes.length>0)
  const nodes = new Map(), edges = [], services = new Map()
  for (const stop of stops) {
    check(typeof stop.id==='string' && stop.id && !nodes.has(stop.id) && stop.name && Array.isArray(stop.coords))
    meters(stop.coords,stop.coords)
    nodes.set(stop.id,{stop,adjacent:[]})
  }
  const seen=new Set()
  for (const route of routes) {
    check(typeof route.id==='string' && route.id && route.stops.length>=2)
    services.set(route.id,route)
    for (let i=1;i<route.stops.length;i++) {
      const from=route.stops[i-1], to=route.stops[i]
      const a=nodes.get(from), b=nodes.get(to)
      check(a && b && a!==b)
      const key=JSON.stringify([route.id,from,to])
      if (seen.has(key)) continue
      seen.add(key)
      edges.push({from,to,route:route.id})
      if (kind==='model') {
        const speed=route.mode==='LRT' ? A.lightRailMetersPerSecond : A.railMetersPerSecond
        const duration=A.stopSeconds+Math.ceil(meters(a.stop.coords,b.stop.coords)/speed)
        a.adjacent.push({to,route:route.id,duration})
        b.adjacent.push({to:from,route:route.id,duration})
      }
    }
  }
  const connections=[]
  if (kind==='schedule') {
    check(Array.isArray(runs) && runs.length>0)
    const ids=new Set()
    for (const {id,route,calls} of runs) {
      check(!ids.has(id) && id && services.has(route) && calls.length>=2)
      ids.add(id)
      for (let i=0;i<calls.length;i++) {
        const call=calls[i]
        check(nodes.has(call.id) && Number.isInteger(call.arrival) && Number.isInteger(call.departure) &&
          call.arrival>=0 && call.arrival<=call.departure && typeof call.exit==='boolean' && typeof call.board==='boolean')
        if (!i) continue
        const prev=calls[i-1]
        check(prev.departure<call.arrival && seen.has(JSON.stringify([route,prev.id,call.id])))
        connections.push({trip:id,route,from:prev.id,to:call.id,start:prev.departure,end:call.arrival,board:prev.board,exit:call.exit})
      }
    }
    connections.sort((a,b)=>a.start-b.start)
  }
  function nearby(coords) {
    return stops.map(stop=>({id:stop.id,meters:meters(coords,stop.coords)}))
      .filter(c=>c.meters<=A.maxWalkMeters).sort((a,b)=>a.meters-b.meters || a.id.localeCompare(b.id))
  }

  function reach({origin, minutes, departure=0}, places=[]) {
    check(nodes.has(origin) && Number.isInteger(minutes) && minutes>0 && minutes<=180 &&
      Number.isInteger(departure) && departure>=0 && departure<172800)
    const limit=minutes*60
    const arrivals=new Map([[origin,{seconds:0,legs:[]}]])
    function relax(to,value) {
      if (value.seconds<=limit && value.seconds < (arrivals.get(to)?.seconds ?? Infinity)) arrivals.set(to,value)
    }
    if (kind==='schedule') {
      // A passenger already aboard a trip can continue across a non-boarding stop.
      const aboard = new Map()
      for (const c of connections) {
        if (c.start<departure) continue
        if (c.start>departure+limit) break
        const here=arrivals.get(c.from)
        if (!aboard.has(c.trip) && c.board && here &&
            departure+here.seconds+(here.legs.length ? A.scheduledChangeSeconds : 0)<=c.start)
          aboard.set(c.trip,{prior:here.legs,from:c.from})
        const ride=aboard.get(c.trip)
        if (ride && c.exit) relax(c.to,{seconds:c.end-departure,
          legs:[...ride.prior,{route:c.route,from:ride.from,to:c.to}]})
      }
    } else {
      // State includes the inbound line. An earlier arrival on another line
      // cannot discard a later through train which avoids a change.
      const best=new Map(), queue=[]
      function push(stop,line,seconds,legs) {
        const key=JSON.stringify([stop,line])
        if (seconds>limit || seconds>=(best.get(key) ?? Infinity)) return
        best.set(key,seconds)
        queue.push({stop,line,seconds,legs,key})
      }
      push(origin,null,0,[])
      while (queue.length) {
        queue.sort((a,b)=>b.seconds-a.seconds)
        const state=queue.pop()
        if (state.seconds!==best.get(state.key)) continue
        const {stop,line,seconds,legs}=state
        relax(stop,{seconds,legs})
        for (const {to,route,duration} of nodes.get(stop).adjacent) {
          const same=route===line
          const wait=same ? 0 : line===null ? A.waitSeconds : A.transferSeconds
          const leg={route,from:same ? legs.at(-1).from : stop,to}
          push(to,route,seconds+duration+wait,[...(same ? legs.slice(0,-1) : legs),leg])
        }
      }
    }
    const results=[]
    for (const place of places) {
      if (!place.coords) continue
      let best
      for (const [id,{seconds,legs}] of arrivals) {
        const walkMeters=meters(nodes.get(id).stop.coords,place.coords)
        const total=seconds+walking(walkMeters)
        if (walkMeters<=A.maxWalkMeters && total<=limit && (!best || total<best.seconds))
          best={id:place.id,stop:id,seconds:total,walkMeters,legs}
      }
      if (best) results.push(best)
    }
    results.sort((a,b)=>a.seconds-b.seconds || a.id.localeCompare(b.id))
    const catchments=Array.from(arrivals, ([id,arrival])=>({id,seconds:arrival.seconds,
      radius: Math.min(A.maxWalkMeters, Math.floor((limit-arrival.seconds)*A.walkMetersPerMinute/60))}))
    return {origin,minutes,departure,catchments,results}
  }
  return {edges,nearby,reach}
}
