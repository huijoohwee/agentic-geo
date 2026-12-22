import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {loadMalaysiaStateBoundary, loadMalaysiaDistrictBoundary} from '../src/malaysia-administrative.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const states = read('../data/my/explorer.json').states;
const segments = lines => lines.flatMap(line => line.slice(1).map((point, i) => {
  const a = JSON.stringify(line[i]), b = JSON.stringify(point);
  return a < b ? a + '|' + b : b + '|' + a;
}));
const lines = feature => feature.geometry.type === 'LineString'
  ? [feature.geometry.coordinates] : feature.geometry.coordinates;

test('Malaysia renders each shared boundary once across administrative levels', async () => {
  const land = read('../data/land/malaysia.json');
  const coast = land.geometry.type === 'Polygon' ? land.geometry.coordinates : land.geometry.coordinates.flat(1);
  const state = await loadMalaysiaStateBoundary();
  assert.equal(state.properties.level, 1);
  const seen = new Map();
  function add(paths, level) {
    for (const segment of segments(paths)) {
      const previous = seen.get(segment);
      assert.ok(!previous, 'Duplicate segment in ' + previous + ' and ' + level + ': ' + segment);
      seen.set(segment, level);
    }
  }
  add(coast, 'coast');
  add(lines(state), 'state');
  for (const item of states) {
    const district = await loadMalaysiaDistrictBoundary(item.name);
    assert.equal(district.properties.state, item.name);
    assert.equal(district.properties.level, 2);
    add(lines(district), item.name);
  }
  assert.ok(seen.size > 1000);
  await assert.rejects(loadMalaysiaDistrictBoundary('Unknown'), RangeError);
});
