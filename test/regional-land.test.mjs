import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {geographicBounds} from '../src/core.mjs';

test('Malaysia land contains only the named country and spans both sides of the South China Sea', () => {
  const land = JSON.parse(readFileSync(new URL('../data/land/malaysia.json', import.meta.url)));
  assert.equal(land.id, '458');
  assert.equal(land.properties.name, 'Malaysia');
  assert.equal(land.geometry.type, 'MultiPolygon');
  const points = land.geometry.coordinates.flat(2);
  const [sw, ne] = geographicBounds(points);
  assert.ok(sw[0] >= 99 && sw[0] < 100 && sw[1] >= 0.8 && sw[1] < 1);
  assert.ok(ne[0] > 119 && ne[0] < 120 && ne[1] > 7 && ne[1] < 8);
});
