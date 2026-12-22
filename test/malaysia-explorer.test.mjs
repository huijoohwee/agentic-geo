import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const data = JSON.parse(readFileSync(new URL('../data/my/explorer.json', import.meta.url)));
const counts = {
  Johor:10, Kedah:12, Kelantan:11, Melaka:3, 'Negeri Sembilan':7, Pahang:11,
  'Pulau Pinang':5, Perak:13, Perlis:1, Sabah:27, Sarawak:40, Selangor:9,
  Terengganu:8, 'Kuala Lumpur':1, Labuan:1, Putrajaya:1,
};

test('Malaysia explorer covers the reference administrative hierarchy', () => {
  assert.equal(data.version, 1);
  assert.deepEqual(Object.fromEntries(data.states.map(s => [s.name, s.districts.length])), counts);
  assert.equal(data.states.reduce((n, s) => n + s.districts.length, 0), 160);
});

test('all navigation anchors and zooms are regional and names are unique per state', () => {
  const point = ([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat)
    && lng >= 99 && lng <= 120 && lat >= 0.8 && lat <= 7.5;
  for (const state of data.states) {
    assert.ok(point(state.center), state.name);
    assert.ok(state.zoom >= 6 && state.zoom <= 11);
    assert.equal(new Set(state.districts.map(d => d.name)).size, state.districts.length);
    for (const district of state.districts) assert.ok(point(district.point), state.name + ' / ' + district.name);
  }
});
