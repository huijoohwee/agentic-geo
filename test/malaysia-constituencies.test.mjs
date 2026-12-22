import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {pointInPolygon} from '../src/boundaries.mjs';
import {loadMalaysiaConstituencies, loadMalaysiaConstituencyBoundary} from '../src/malaysia-administrative.mjs';
import {createDirectoryBoundaryPicker} from '../src/directory-boundaries.mjs';
import {loadMalaysiaStates, loadMalaysiaDistricts} from '../src/malaysia-administrative.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const counts = {Johor:56,Kedah:36,Kelantan:45,Melaka:28,'Negeri Sembilan':36,Pahang:42,
  Perak:59,Perlis:15,'Pulau Pinang':40,Sabah:73,Sarawak:82,Selangor:56,Terengganu:32};

test('all DUN packs retain unique state-scoped names and interior navigation points', async () => {
  let total = 0;
  for (const [state, count] of Object.entries(counts)) {
    const {features} = await loadMalaysiaConstituencies(state);
    assert.equal(features.length, count, state);
    assert.equal(new Set(features.map(f => f.properties.name)).size, count, state);
    for (const feature of features) {
      assert.equal(feature.properties.state, state);
      assert.ok(pointInPolygon(feature.properties.point, feature), state + ' ' + feature.properties.name);
    }
    const lines = await loadMalaysiaConstituencyBoundary(state);
    assert.equal(lines.properties.level, 3);
    assert.ok(lines.geometry.coordinates.length, state);
    total += count;
  }
  assert.equal(total, 600);
  for (const state of ['Kuala Lumpur','Labuan','Putrajaya']) {
    assert.equal((await loadMalaysiaConstituencies(state)).features.length, 0);
  }
  await assert.rejects(loadMalaysiaConstituencies('Unknown'), RangeError);
  await assert.rejects(loadMalaysiaConstituencyBoundary('Unknown'), RangeError);
});

test('constituencies load lazily and remain independent of district boundaries', async () => {
  let loads = 0;
  const picker = createDirectoryBoundaryPicker({
    countries:{type:'FeatureCollection',features:[read('../data/land/singapore.json').land,read('../data/land/malaysia.json')]},
    malaysiaStates:await loadMalaysiaStates(), singaporeAreas:read('../data/sg/planning-areas/planning-areas.geojson'),
    loadDistricts:loadMalaysiaDistricts, loadConstituencies:state => { loads++; return loadMalaysiaConstituencies(state); },
  });
  const dun = (await loadMalaysiaConstituencies('Johor')).features[0];
  const point = dun.properties.point;
  await picker.at(point, 2);
  assert.equal(loads, 0);
  const hit = await picker.at(point, 3);
  assert.equal(hit.name, dun.properties.name);
  assert.equal(hit.parent, 'Johor');
  assert.equal((await picker.find('Malaysia', 3, hit.name, 'Johor')).id, hit.id);
  assert.equal(loads, 1);
  assert.equal((await picker.at([103.93,1.32], 3)).level, 2);
});

test('constituency assets fit the browser chunk budget', () => {
  for (const dir of ['constituencies','constituency-boundaries']) {
    const base = new URL('../data/my/' + dir + '/', import.meta.url);
    for (const file of readdirSync(base)) assert.ok(statSync(new URL(file, base)).size < 500_000, file);
  }
});
