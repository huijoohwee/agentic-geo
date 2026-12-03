import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { importLocalPoiGeoJson, LOCAL_POI_MAX_BYTES } from '../src/local-poi.mjs'

const directory = new URL('../data/sg/planning-areas/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('manifest.json', directory), 'utf8'))
const bytes = readFileSync(new URL('planning-areas.geojson', directory))

test('Singapore planning areas match their manifest and use stable unique IDs', async () => {
  assert.equal(manifest.artifact.path, 'planning-areas.geojson')
  assert.ok(bytes.length < LOCAL_POI_MAX_BYTES)
  assert.equal(bytes.length, manifest.artifact.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest.artifact.sha256)

  const imported = await importLocalPoiGeoJson(bytes, {
    attribution: manifest.attribution,
    accepts: (type, props) => type !== 'Point' && props.role === 'region' && props.precision === 'coarse',
    project: (feature, properties) => ({ id: feature.id, properties }),
  })
  assert.equal(imported.ok, true, imported.error)
  assert.equal(imported.provenance.regionCount, manifest.artifact.featureCount)
  assert.equal(imported.provenance.withheldCount, 0)
  const features = imported.featureCollection.features
  const ids = new Set(features.map(feature => feature.id))
  assert.equal(ids.size, features.length)
  for (const { id, properties } of features) {
    assert.match(id, /^sg-planning-area:[a-z0-9]+(?:-[a-z0-9]+)*$/u)
    assert.ok(properties.name && properties.region)
    assert.equal(properties.updated, manifest.sourceAccessedOn)
  }
  assert.equal(features.find(feature => feature.id === 'sg-planning-area:bedok')?.properties.name, 'Bedok')
})
