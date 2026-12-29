// Writes data/catalog.json and data/manifests from the files under data and the credits below. --check compares instead.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DATASET_SCHEMA, readDatasetManifest } from '../src/dataset-manifest.mjs'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root))
const json = value => JSON.stringify(value, null, 2) + '\n'
const list = directory => readdirSync(new URL(directory, root)).filter(name => name.endsWith('.json')).sort().map(name => directory + name)

const DOSM = '21a78e98efd4cd9b022a27a1bf67d167076b7591'
const dosm = {
  source: 'Department of Statistics Malaysia (DOSM) geodata catalogue',
  sourceUrl: `https://github.com/dosm-malaysia/data-open/tree/${DOSM}/datasets/geodata`,
  licence: 'DOSM Open Data License', licenceUrl: `https://github.com/dosm-malaysia/data-open/blob/${DOSM}/LICENSE.md`,
  asOf: '2022-06-22', accessedOn: '2026-12-22', inputRevision: DOSM,
}
const dun = { ...dosm, source: 'Department of Statistics Malaysia (DOSM) electoral_1_dun.geojson',
  sourceUrl: `https://github.com/dosm-malaysia/data-open/blob/${DOSM}/datasets/geodata/electoral_1_dun.geojson`,
  accessedOn: '2026-12-23', inputSha256: '692bdccedcc31f1abe84c0f47c8bb53434034fd20edf9a74aac87a9dc4631c38' }
const naturalEarth = {
  source: 'Natural Earth, through world-atlas', sourceUrl: 'https://github.com/topojson/world-atlas',
  licence: 'Public domain (Natural Earth)', licenceUrl: 'https://www.naturalearthdata.com/about/terms-of-use/',
  asOf: '2019-09-05', accessedOn: '2026-12-04', inputPackage: 'world-atlas@2.0.2',
}
const planning = JSON.parse(read('data/sg/planning-areas/manifest.json'))

const DATASETS = {
  'world-land': { edition: '2026-12-04', format: 'json', path: 'data/land/world.json',
    attribution: { ...naturalEarth, changes: 'Natural Earth 1:110m land, rounded to four decimal places.' } },
  'sg-land': { edition: '2026-12-04', format: 'json', path: 'data/land/singapore.json',
    attribution: { ...naturalEarth, changes: 'The Natural Earth 1:10m country with ISO numeric ID 702.' } },
  'sg-planning-areas': { edition: planning.sourceAccessedOn, format: 'geojson', path: 'data/sg/planning-areas/planning-areas.geojson',
    attribution: { source: `${planning.publisher}, ${planning.dataset}`, sourceUrl: planning.sourceUrl, licence: planning.license, licenceUrl: planning.licenseUrl,
      asOf: planning.sourceAsOf, accessedOn: planning.sourceAccessedOn, inputSha256: planning.sourceSha256,
      credit: planning.attribution, changes: planning.geometry, caveat: planning.caveat } },
  'my-land': { edition: '2026-12-23', format: 'json', path: 'data/land/malaysia.json',
    attribution: { ...dosm, changes: 'Country outline derived from the adapted state polygons in my-administrative-areas.' } },
  'my-administrative-areas': { edition: '2026-12-22', format: 'geojson-parts',
    paths: ['data/my/administrative/states.json', ...list('data/my/administrative/districts/')],
    attribution: { ...dosm, changes: 'Repaired, generalized at 0.002 degrees and rounded to 0.001 degrees.' } },
  'my-administrative-lines': { edition: '2026-12-23', format: 'json-parts',
    paths: ['data/my/boundaries/states.json', ...list('data/my/boundaries/districts/')],
    attribution: { ...dosm, changes: 'Display lines derived from my-administrative-areas, without borders already drawn at a higher level.' } },
  'my-constituencies': { edition: '2026-12-23', format: 'geojson-parts', paths: list('data/my/constituencies/'),
    attribution: { ...dun, changes: 'Names and points normalized, polygons generalized at 0.001 degrees and partitioned within each state.' } },
  'my-constituency-lines': { edition: '2026-12-23', format: 'json-parts', paths: list('data/my/constituency-boundaries/'),
    attribution: { ...dun, changes: 'Display lines derived from my-constituencies, without state and coastline edges.' } },
  'my-explorer': { edition: '2026-12-22', format: 'json', path: 'data/my/explorer.json',
    attribution: { source: 'Agentic Geo navigation points', sourceUrl: 'https://github.com/huijoohwee/agentic-geo/blob/main/docs/malaysia-explorer.md',
      licence: 'MIT', licenceUrl: 'https://github.com/huijoohwee/agentic-geo/blob/main/LICENSE', asOf: '2026-12-22', accessedOn: '2026-12-22',
      inputNote: 'Placed by hand here and checked against the DOSM geodata catalogue. No source file was imported.' } },
}
// Written by scripts/build-sg-rail.mjs together with its data.
const OWN_MANIFEST = { 'sg-rail-stations': 'data/sg/rail/manifest.json' }

function describe(path) {
  const bytes = read(path), data = JSON.parse(bytes)
  return { path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
    ...(data.type === 'FeatureCollection' ? { featureCount: data.features.length } : {}) }
}

export function buildDataManifests() {
  const written = {}, catalog = { ...OWN_MANIFEST }
  for (const [id, { edition, format, path, paths, attribution }] of Object.entries(DATASETS)) {
    const manifest = { schema: DATASET_SCHEMA, id, edition, format, ...(path ? describe(path) : {}), attribution,
      ...(paths ? { parts: paths.map(file => ({ id: file.split('/').at(-1).slice(0, -'.json'.length), ...describe(file) })) } : {}) }
    readDatasetManifest(manifest)
    catalog[id] = `data/manifests/${id}.json`
    written[catalog[id]] = json(manifest)
  }
  written['data/catalog.json'] = json({ schema: 'agentic-data/catalog/v1', datasets: Object.fromEntries(Object.entries(catalog).sort()) })
  return written
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = buildDataManifests()
  mkdirSync(new URL('data/manifests/', root), { recursive: true })
  for (const [path, text] of Object.entries(files)) {
    if (!process.argv.includes('--check')) writeFileSync(new URL(path, root), text)
    else if (read(path).toString() !== text) throw Error(`Out of date: ${path}. Run node scripts/build-data-manifests.mjs`)
  }
  console.log(`${Object.keys(files).length - 1} manifests and the catalog`)
}
