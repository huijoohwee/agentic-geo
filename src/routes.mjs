// Graph's polyline6 import accepts an incomplete tail and repairs legacy coordinate order.
// Strict mode is for recorded tracks: every coordinate must decode as supplied.
export function decodePolyline6ToLngLatPairs(encoded, {strict = false} = {}) {
  const raw = strict ? encoded : String(encoded || '').trim()
  if (typeof raw !== 'string') throw new TypeError('Expected a polyline6 string')
  let index = 0
  function delta() {
    let result = 0, shift = 0
    while (index < raw.length) {
      const byte = raw.charCodeAt(index++) - 63
      if (strict && (byte < 0 || byte > 63 || shift > 25)) throw new RangeError('Invalid polyline6 component')
      result |= (byte & 31) << shift
      if (byte < 32) return result & 1 ? ~(result >> 1) : result >> 1
      shift += 5
    }
    if (strict) throw new RangeError('Incomplete polyline6 coordinate')
    return null
  }
  const points = []
  let lat = 0, lng = 0
  while (index < raw.length) {
    const dy = delta()
    if (dy === null) break
    const dx = delta()
    if (dx === null) break
    lat += dy
    lng += dx
    const x = lng / 1e6, y = lat / 1e6
    if (Math.abs(x) <= 180 && Math.abs(y) <= 90) points.push([x,y])
    else if (strict) throw new RangeError('Polyline6 coordinate outside WGS84')
    else if (Math.abs(y) <= 180 && Math.abs(x) <= 90) points.push([y,x])
    else points.push([Math.max(-180,Math.min(180,x)), Math.max(-90,Math.min(90,y))])
  }
  return points
}
