import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { DATASET_FILE_BYTES, readDatasetManifest, verifyDatasetFile } from 'agentic-geo/dataset-manifest'
import { buildDataManifests } from '../scripts/build-data-manifests.mjs'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root))
const catalog = JSON.parse(read('data/catalog.json'))

test('the catalog and manifests are up to date with the data', () => {
  for (const [path, text] of Object.entries(buildDataManifests())) assert.equal(read(path).toString(), text, path)
})

test('every data file is described once and matches its digest', async () => {
  const described = []
  for (const [id, path] of Object.entries(catalog.datasets)) {
    const dataset = readDatasetManifest(JSON.parse(read(path)))
    assert.equal(dataset.id, id)
    for (const file of dataset.files) {
      described.push(file.path)
      const data = JSON.parse(await verifyDatasetFile(file, read(file.path)))
      if (dataset.format.startsWith('geojson')) assert.equal(data.type, 'FeatureCollection', file.path)
    }
  }
  const manifests = new Set(['data/catalog.json', 'data/sg/planning-areas/manifest.json', ...Object.values(catalog.datasets)])
  const present = readdirSync(new URL('data/', root), { recursive: true }).map(path => 'data/' + path.replaceAll('\\', '/'))
    .filter(path => /\.(?:geo)?json$/u.test(path) && !manifests.has(path))
  assert.deepEqual(described.sort(), present.sort())
})

test('the planning-area description agrees with its earlier manifest', () => {
  const former = JSON.parse(read('data/sg/planning-areas/manifest.json'))
  const { credit, files: [file] } = readDatasetManifest(JSON.parse(read(catalog.datasets['sg-planning-areas'])))
  assert.deepEqual([file.bytes, file.sha256], [former.artifact.bytes, former.artifact.sha256])
  assert.deepEqual([credit.sourceUrl, credit.asOf, credit.accessedOn, credit.inputSha256, credit.credit],
    [former.sourceUrl, former.sourceAsOf, former.sourceAccessedOn, former.sourceSha256, former.attribution])
})

const single = () => ({
  schema: 'agentic-data/dataset/v1', id: 'test-places', edition: '2026-01-02', format: 'geojson',
  path: 'data/places.geojson', bytes: 3, sha256: 'a'.repeat(64),
  attribution: { source: 'Test', sourceUrl: 'https://example.com/data', licence: 'Fixture', licenceUrl: 'https://example.com/licence',
    asOf: '2025-12', accessedOn: '2026-01-01', inputSha256: 'b'.repeat(64) },
})
const parts = () => {
  const { path: _path, bytes, sha256, ...rest } = single()
  return { ...rest, format: 'geojson-parts', parts: ['a', 'b'].map(id => ({ id, path: `data/${id}.json`, bytes, sha256 })) }
}

test('single and partitioned datasets return their identity, credit and files', () => {
  const manifest = single()
  assert.deepEqual(readDatasetManifest(manifest), { id: 'test-places', edition: '2026-01-02', format: 'geojson', credit: manifest.attribution,
    files: [{ id: 'test-places', path: 'data/places.geojson', bytes: 3, sha256: 'a'.repeat(64) }] })
  assert.deepEqual(readDatasetManifest(parts()).files.map(file => file.id), ['a', 'b'])
  for (const asOf of ['2025', '2025-12', '2025-12-31']) {
    const dated = single(); dated.attribution.asOf = asOf
    assert.equal(readDatasetManifest(dated).credit.asOf, asOf)
  }
  for (const input of [{ inputRevision: 'c'.repeat(40) }, { inputPackage: '@scope/atlas@2.0.2' }, { inputNote: 'Entered by hand.' }]) {
    const other = single(); delete other.attribution.inputSha256; Object.assign(other.attribution, input)
    assert.ok(readDatasetManifest(other))
  }
})

test('incomplete or unsafe manifests are rejected', () => {
  const cases = {
    'another schema': m => { m.schema = 'agentic-data/dataset/v2' },
    'spaced id': m => { m.id = 'Test places' },
    'impossible edition': m => { m.edition = '2026-02-30' },
    'unknown format': m => { m.format = 'csv' },
    'parts on a single file': m => { m.parts = [] },
    'parent path': m => { m.path = 'data/../secret.json' },
    'absolute path': m => { m.path = '/etc/passwd' },
    'web path': m => { m.path = 'https://example.com/a.json' },
    'windows path': m => { m.path = 'data\\a.json' },
    'empty file': m => { m.bytes = 0 },
    'oversized file': m => { m.bytes = DATASET_FILE_BYTES + 1 },
    'short digest': m => { m.sha256 = 'a'.repeat(63) },
    'no credit': m => { delete m.attribution },
    'blank licence': m => { m.attribution.licence = ' ' },
    'missing licence link': m => { delete m.attribution.licenceUrl },
    'insecure link': m => { m.attribution.sourceUrl = 'http://example.com' },
    'script link': m => { m.attribution.sourceUrl = 'javascript:alert(1)' },
    'month 13': m => { m.attribution.asOf = '2025-13' },
    'partial access date': m => { m.attribution.accessedOn = '2026-01' },
    'source newer than access': m => { m.attribution.asOf = '2026-01-02' },
    'no exact input': m => { delete m.attribution.inputSha256 },
    'malformed input beside a good one': m => { m.attribution.inputRevision = 'main' },
    'uncredited second source': m => { m.attribution.units = { source: 'Other' } },
    'review as text': m => { m.review = 'fine' },
  }
  for (const [name, change] of Object.entries(cases)) {
    const manifest = single(); change(manifest)
    assert.throws(() => readDatasetManifest(manifest), /Invalid dataset manifest/, name)
  }
  for (const [name, change] of Object.entries({
    'no parts': m => { m.parts = [] }, 'path beside parts': m => { m.path = 'data/a.json' }, 'unnamed part': m => { delete m.parts[0].id },
    'repeated id': m => { m.parts[1].id = 'a' }, 'repeated path': m => { m.parts[1].path = 'data/a.json' }, 'empty part': m => { m.parts[0] = null },
  })) {
    const manifest = parts(); change(manifest)
    assert.throws(() => readDatasetManifest(manifest), /Invalid dataset manifest/, name)
  }
  for (const value of [null, undefined, [], 'text', {}]) assert.throws(() => readDatasetManifest(value), /Invalid dataset manifest/)
})

test('file bytes must match exactly', async () => {
  const file = { path: 'a.txt', bytes: 3, sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' }
  const bytes = new TextEncoder().encode('abc')
  assert.equal(await verifyDatasetFile(file, bytes), bytes)
  for (const other of ['abd', 'ab', 'abcd', '']) await assert.rejects(verifyDatasetFile(file, new TextEncoder().encode(other)), /does not match/)
  await assert.rejects(verifyDatasetFile(file, 'abc'), TypeError)
})
