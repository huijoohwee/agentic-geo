import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createDirectoryBoundaryPicker, directoryBoundaryLevel} from '../src/directory-boundaries.mjs';
import {boundaryHighlightStyle} from '../src/directory-view.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const collection = features => ({type:'FeatureCollection', features});

test('local administrative levels resolve to their own geometry and load districts on demand', async () => {
  const singapore = read('../data/land/singapore.json').land, malaysia = read('../data/land/malaysia.json');
  const states = read('../data/my/administrative/states.json');
  let loads = 0;
  const picker = createDirectoryBoundaryPicker({countries:collection([singapore, malaysia]), malaysiaStates:states,
    singaporeAreas:read('../data/sg/planning-areas/planning-areas.geojson'),
    loadDistricts: async state => {
      loads++;
      return read('../data/my/administrative/districts/' + state.toLowerCase().replaceAll(' ', '-') + '.json');
    }});
  assert.deepEqual([5,6,7.9,8,12].map(directoryBoundaryLevel), [0,1,1,2,2]);
  const johor = read('../data/my/explorer.json').states.find(s => s.name === 'Johor');
  const district = johor.districts.find(d => d.name === 'Kota Tinggi');
  assert.equal((await picker.at(district.point, 0)).name, 'Malaysia');
  assert.equal((await picker.at(district.point, 1)).name, 'Johor');
  assert.equal(loads, 0);
  const hit = await picker.at(district.point, 2);
  assert.equal(hit.name, district.name);
  assert.equal(hit.parent, 'Johor');
  assert.equal((await picker.find('Malaysia', 2, district.name, 'Johor')).id, hit.id);
  assert.equal(loads, 1);
  assert.equal((await picker.at([103.93,1.32], 0)).name, 'Singapore');
  const area = await picker.at([103.93,1.32], 2);
  assert.equal(area.country, 'Singapore');
  assert.equal(area.level, 2);
  assert.equal((await picker.find('Singapore', 2, area.name, area.parent)).id, area.id);
  await assert.rejects(picker.at([103,1], 3), RangeError);
});

test('highlight uses the shared map accent', () => {
  assert.deepEqual(boundaryHighlightStyle({route:'#123456'}).paint,
    {'fill-color':'#123456','fill-opacity':0.3,'fill-outline-color':'#123456'});
});
