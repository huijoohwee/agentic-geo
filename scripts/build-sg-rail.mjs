// Copies the reviewed LTA rail model out of one exact agentic-data edition into data/sg/rail.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { writeTransitStops } from '../src/transit-stops.mjs'

const EDITION = { dataset: 'sg-hawker-centres', edition: '2026-12-31', sha256: '0272d4a80c2d6c70b721b873e3e5321f9bd7d4d584af7839a2c2f139c006caf2' }
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const file = process.argv.find(arg => arg.startsWith('--dataset='))?.slice('--dataset='.length)
if (!file) throw Error('Use --dataset=/path/to/agentic-data/datasets/sg/hawker-centres/2026-12-31/directory.geojson [--check]')
const input = readFileSync(file)
if (sha256(input) !== EDITION.sha256) throw Error('Unreviewed dataset edition')

// Only the rail model and its own credit leave the edition. Venues, stalls and walking links stay behind.
const { attribution, transit: { stops, routes } } = JSON.parse(input)
const { kind, maxWalkMeters: _venueOnly, ...credit } = attribution.transit
const { features, ...head } = writeTransitStops({ kind, credit, stops, routes })
const pack = JSON.stringify(head).slice(0, -1) + ',"features":[\n' + features.map(feature => JSON.stringify(feature)).join(',\n') + '\n]}\n'
const manifest = JSON.stringify({
  schema: 'agentic-data/dataset/v1', id: 'sg-rail-stations', edition: credit.asOf, format: 'geojson',
  path: 'data/sg/rail/stations.geojson', sha256: sha256(pack), bytes: Buffer.byteLength(pack), attribution: credit,
  review: { stopCount: stops.length, routeCount: routes.length, exitCount: credit.exits, withheldExitCount: credit.withheld, derivedFrom: EDITION },
}, null, 2) + '\n'
for (const [name, text] of [['stations.geojson', pack], ['manifest.json', manifest]]) {
  const target = new URL('../data/sg/rail/' + name, import.meta.url)
  if (process.argv.includes('--check')) {
    if (readFileSync(target, 'utf8') !== text) throw Error('Out of date: data/sg/rail/' + name)
  } else {
    mkdirSync(new URL('.', target), { recursive: true })
    writeFileSync(target, text)
  }
}
console.log(`${stops.length} stations, ${routes.length} routes, ${Buffer.byteLength(pack)} bytes`)
