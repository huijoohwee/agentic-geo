import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { runInNewContext } from 'node:vm'
import { importLocalPoiGeoJson, normalizePoiGeometry, LOCAL_POI_MAX_BYTES } from 'agentic-geo/local-poi'

const bytes = text => new TextEncoder().encode(text)
const hash = buffer => createHash('sha256').update(buffer).digest('hex')
const geometry = { type: 'Point', coordinates: [180, -90] }
const ring = [[0, 0], [2, 0], [0, 1], [0, 0]]
const row = (geometry, id, precision = 'approved') => ({
  type: 'Feature', id, geometry, properties: { precision, publicName: '市集', privateNote: 'unused' },
})
const policy = {
  attribution: 'Local test',
  accepts: (_, props) => props.precision === 'approved',
  project: (feature, props) => ({ id: feature.id, properties: { name: props.publicName } }),
}
const encode = features => bytes(JSON.stringify({ type: 'FeatureCollection', features }))

test('policy selects fields and precision before geometry validation, and hashes exact UTF-8 slices', async () => {
  const polygon = { type: 'MultiPolygon', coordinates: [[ring]] }
  const input = encode([row(geometry, 1), row(polygon, 2), row({ type:'Point', coordinates:[] }, 3, 'private'), null])
  const text = new TextDecoder().decode(input)
  const foreign = runInNewContext('new Uint8Array(input)', { input })
  assert.equal((await importLocalPoiGeoJson(foreign, policy)).ok, true)
  const padded = new Uint8Array(input.length + 7)
  padded.set([0xef, 0xbb, 0xbf], 2)
  padded.set(input, 5)
  const file = padded.subarray(2, 5 + input.length)
  const inputHash = hash(file)
  const work = importLocalPoiGeoJson(file, policy, text)
  file.fill(0)
  const result = await work
  assert.equal(result.ok, true)
  const collection = { type: 'FeatureCollection', attribution: policy.attribution, features: [geometry, polygon].map((g,i) =>
    ({ type: 'Feature', id: i + 1, properties: { name: '市集' }, geometry: g })) }
  const output = bytes(JSON.stringify(collection))
  assert.deepEqual(result.featureCollection, collection)
  assert.deepEqual(result.provenance, { inputBytes: input.length + 3, outputBytes: output.length,
    inputSha256: inputHash, outputSha256: hash(output), pointCount: 1, regionCount: 1, withheldCount: 2 })
})

test('rejects unreadable, malformed and oversized inputs and oversized allowlisted output', async () => {
  async function fails(input, rule, pattern, text) {
    const result = await importLocalPoiGeoJson(input, rule, text)
    assert.equal(result.ok, false)
    assert.match(result.error, pattern)
  }
  await fails(new Uint8Array(LOCAL_POI_MAX_BYTES + 1), policy, /500 kB/)
  await fails(new Uint8Array(), policy, /500 kB/)
  await fails(new Uint8Array([0xff]), policy, /UTF-8/)
  await fails(bytes('{'), policy, /valid JSON/)
  await fails(bytes('{}'), policy, /FeatureCollection/)
  await fails(encode([]), policy, /No approved/)
  await fails(encode([]), policy, /does not match/, '{}')
  await fails(encode([]), { error: 'Review needed' }, /Review needed/)
  await fails(encode([row(geometry, 1)]), { ...policy, project: () => ({ error:'Missing ID' }) }, /Missing ID/)
  await fails(encode([row(geometry, 1)]), { ...policy, project: () => ({ id:1, properties:{ name:'a'.repeat(LOCAL_POI_MAX_BYTES) } }) }, /output exceeds/)
})

test('copies valid closed rings including holes, rejects unsupported or out-of-range coordinates', async () => {
  for (const coordinates of [[181,0],[0,91],[0,0,0],['1',2],[Infinity,0]]) {
    assert.equal(normalizePoiGeometry({ type:'Point', coordinates }), null)
  }
  const area = { type:'Polygon', coordinates:[ring,ring] }
  const normalized = normalizePoiGeometry(area)
  assert.deepEqual(normalized, area)
  assert.notEqual(normalized.coordinates[0][0], ring[0])
  assert.equal(normalizePoiGeometry({ type:'LineString', coordinates:ring }), null)
  for (const invalid of [[], [ring.slice(0,3)], [[...ring.slice(0,3),[1,1]]]]) {
    const result = await importLocalPoiGeoJson(encode([row({type:'Polygon', coordinates:invalid}, 1)]), policy)
    assert.match(result.error, /Feature 1 has invalid region geometry/)
  }
})
