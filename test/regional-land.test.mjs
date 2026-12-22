import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {geographicBounds} from '../src/core.mjs';
import {pointInPolygon} from '../src/boundaries.mjs';

test('native Malaysia schematic covers the peninsula and East Malaysia', () => {
  const land = JSON.parse(readFileSync(new URL('../data/land/malaysia.json', import.meta.url)));
  assert.equal(land.properties.name, 'Malaysia');
  assert.equal(land.properties.accuracy, 'schematic');
  assert.equal(land.geometry.type, 'MultiPolygon');
  const points = land.geometry.coordinates.flat(2);
  const [sw, ne] = geographicBounds(points);
  assert.ok(sw[0] >= 99 && sw[0] < 100 && sw[1] >= 0.8 && sw[1] < 1);
  assert.ok(ne[0] > 119 && ne[0] < 120 && ne[1] > 7 && ne[1] < 8);
  for (const [name, point] of [['Kuala Lumpur',[101.7,3.15]],['Kuching',[110.34,1.55]],['Sandakan',[118.08,5.84]]])
    assert.ok(pointInPolygon(point, land), name);
});

test('curated navigation anchors fall on the schematic land', () => {
  const land = JSON.parse(readFileSync(new URL('../data/land/malaysia.json', import.meta.url)));
  const explorer = JSON.parse(readFileSync(new URL('../data/my/explorer.json', import.meta.url)));
  for (const state of explorer.states) {
    assert.ok(pointInPolygon(state.center, land), state.name);
    for (const district of state.districts) assert.ok(pointInPolygon(district.point, land), district.name);
  }
});
