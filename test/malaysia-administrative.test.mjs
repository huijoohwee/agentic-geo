import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import test from 'node:test';
import {pointInPolygon} from '../src/boundaries.mjs';
import {loadMalaysiaStates, loadMalaysiaDistricts} from '../src/malaysia-administrative.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const explorer = read('../data/my/explorer.json');
const land = read('../data/land/malaysia.json');

test('Malaysia administrative levels cover the complete local hierarchy', async () => {
  assert.equal(land.properties.accuracy, 'generalized');
  const states = await loadMalaysiaStates();
  assert.equal(states.features.length, 16);
  let count = 0;
  for (const state of explorer.states) {
    const feature = states.features.find(f => f.properties.name === state.name);
    assert.ok(feature, state.name);
    assert.ok(pointInPolygon(state.center, feature), state.name);
    const districts = (await loadMalaysiaDistricts(state.name)).features;
    assert.deepEqual(districts.map(f => f.properties.name).sort(), state.districts.map(d => d.name).sort(), state.name);
    for (const district of state.districts) {
      const polygon = districts.find(f => f.properties.name === district.name);
      assert.equal(polygon.properties.state, state.name);
      assert.ok(pointInPolygon(district.point, polygon), state.name + ' / ' + district.name);
      assert.ok(pointInPolygon(district.point, land), 'Land: ' + district.name);
    }
    count += districts.length;
  }
  assert.equal(count, 160);
  await assert.rejects(loadMalaysiaDistricts('Unknown'), RangeError);
});

test('district packs stay independently loadable within the asset budget', () => {
  const dir = new URL('../data/my/administrative/districts/', import.meta.url);
  const files = readdirSync(dir);
  assert.equal(files.length, 16);
  for (const file of files) assert.ok(statSync(new URL(file, dir)).size < 500_000, file);
});
