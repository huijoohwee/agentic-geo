import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// Download the pinned Natural Earth file separately. This build never uses the network.
const sha256 = '239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255';
if (!process.argv[2]) throw new Error('Pass the Natural Earth v5.1.2 10m countries GeoJSON path');
const bytes = readFileSync(process.argv[2]);
if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error('Natural Earth source checksum mismatch');
const countries = JSON.parse(bytes);
const matches = countries.features.filter(feature => feature.properties.ADMIN === 'Malaysia');
if (matches.length !== 1 || matches[0].geometry.type !== 'MultiPolygon') throw new Error('Expected one Malaysia multipolygon');
const land = {type: 'Feature', id: '458', properties: {name: 'Malaysia'}, geometry: matches[0].geometry};
writeFileSync(fileURLToPath(new URL('../data/land/malaysia.json', import.meta.url)), JSON.stringify(land) + '\n');
