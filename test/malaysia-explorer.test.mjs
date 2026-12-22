import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const data = JSON.parse(readFileSync(new URL('../data/my/explorer.json', import.meta.url)));

test('Malaysia explorer has unique state and federal territory entries', () => {
  assert.equal(data.version, 1);
  assert.equal(data.states.length, 16);
  assert.equal(new Set(data.states.map(s => s.name)).size, 16);
  for (const name of ['Sabah', 'Sarawak', 'Kuala Lumpur', 'Labuan', 'Putrajaya'])
    assert.ok(data.states.some(s => s.name === name));
});

test('all exploration anchors and zooms are regional and district names are unique per state', () => {
  const point = ([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat)
    && lng >= 99 && lng <= 120 && lat >= 0.8 && lat <= 7.5;
  for (const state of data.states) {
    assert.ok(point(state.center), state.name);
    assert.ok(state.zoom >= 6 && state.zoom <= 11);
    assert.equal(new Set(state.districts.map(d => d.name)).size, state.districts.length);
    for (const district of state.districts) assert.ok(point(district.point), state.name + ' / ' + district.name);
  }
});
