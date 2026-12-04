import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as core from 'agentic-geo/core';

test('spherical distance handles seams, poles, short arcs and near antipodes', () => {
  const radius = 6371000;
  const distance = (a, b) => core.sphericalDistanceMeters(Object.freeze(a), Object.freeze(b), radius);
  assert.equal(distance([10, 25], [10, 25]), 0);
  assert.equal(distance([-180, 1], [180, 1]), 0);
  assert.equal(distance([12, 90], [-115, 90]), 0);
  for (const [a, b, degrees] of [
    [[0, 0], [90, 0], 90], [[179, 0], [-179, 0], 2],
    [[0, -90], [123, 90], 180], [[0, 0], [179.99999999, 0], 179.99999999],
    [[0, 0], [0.00000001, 0], 0.00000001],
  ]) {
    const expected = radius * (degrees * Math.PI / 180);
    assert(Math.abs(distance(a, b) - expected) < 1e-8);
    assert(Math.abs(distance(b, a) - expected) < 1e-8);
  }
  assert.equal(core.sphericalDistanceMeters([0, 0], [90, 0], 2), Math.PI);
});

test('spherical distance rejects malformed inputs and unrepresentable results', () => {
  const origin = [0, 0];
  for (const point of [null, [], [1], [0, 0, 0], [, 0], ['0', 0], [181, 0], [0, -91], [NaN, 0]]) {
    assert.throws(() => core.sphericalDistanceMeters(origin, point, 1));
    assert.throws(() => core.sphericalDistanceMeters(point, origin, 1));
  }
  for (const radius of [0, -1, NaN, Infinity, '1', undefined]) {
    assert.throws(() => core.sphericalDistanceMeters(origin, origin, radius), RangeError);
  }
  assert.throws(() => core.sphericalDistanceMeters(origin, [180, 0], Number.MAX_VALUE), RangeError);
});
import { longitudeCases, observeLongitudeCase } from 'agentic-geo/testing/longitude-cases';

for (const [label, name, makeArgs, expected] of longitudeCases) {
  test(label, () => {
    const args = makeArgs(), before = structuredClone(args);
    const observed = observeLongitudeCase(core, name, args);
    assert.deepEqual(observed, expected?.error ? expected : { value: expected });
    assert.deepEqual(args, before);
    if (name === 'deriveRegionalPoiLongitudeSpan' && observed.value) assert(Object.isFrozen(observed.value));
  });
}

test('permutation, duplicates, signed zero and caller bounds preserve the contract', () => {
  assert.deepEqual(core.deriveRegionalPoiLongitudeSpan([0, -0]), { center: 0, east: 0, spanDegrees: 0, west: 0 });
  const values = [179, -179, 0, 50];
  assert.deepEqual(core.deriveRegionalPoiLongitudeSpan(values), core.deriveRegionalPoiLongitudeSpan([...values].reverse()));
  // Core preserves the native API without imposing a new 1,024-element restriction on Graph.
  assert.equal(core.deriveRegionalPoiLongitudeSpan(Array(2048).fill(45)).spanDegrees, 0);
  assert(Number.isNaN(core.unwrapRegionalPoiLongitude(0, { west: NaN })));
});

test('published entry has no imports, dynamic evaluation, runtime globals or effect calls', () => {
  const source = fs.readFileSync(new URL('../src/core.mjs', import.meta.url), 'utf8');
  assert(Buffer.byteLength(source) <= 30000);
  assert(source.split('\n').length < 600);
  assert.doesNotMatch(source, /\b(?:import|require|fetch|eval|Function|process|window|document|globalThis|setTimeout|WebSocket)\s*(?:\b|\()/u);
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.deepEqual(pkg.dependencies ?? {}, {});
});

test('groupScreenPoints joins identical and chained points and keeps distant ones apart', () => {
  const groups = core.groupScreenPoints([
    { id: 'a', x: 10, y: 10 },
    { id: 'b', x: 10, y: 10 },
    { id: 'c', x: 100, y: 100 },
    { id: 'd', x: 16, y: 10 },
    { id: 'e', x: 22, y: 10 },
  ], 7);
  assert.deepEqual(groups, [
    { ids: ['a', 'b', 'd', 'e'], x: 14.5, y: 10 },
    { ids: ['c'], x: 100, y: 100 },
  ]);
});

test('groupScreenPoints treats the radius as inclusive and returns [] for empty input', () => {
  const pair = [{ id: 1, x: 0, y: 0 }, { id: 2, x: 3, y: 4 }];
  assert.deepEqual(core.groupScreenPoints(pair, 5), [{ ids: [1, 2], x: 1.5, y: 2 }]);
  assert.equal(core.groupScreenPoints(pair, 4.99).length, 2);
  assert.deepEqual(core.groupScreenPoints([], 10), []);
});

test('groupScreenPoints rejects NaN coordinates and non-positive radius', () => {
  assert.throws(() => core.groupScreenPoints([{ id: 'a', x: NaN, y: 0 }], 5), RangeError);
  assert.throws(() => core.groupScreenPoints([{ id: 'a', x: 0, y: NaN }], 5), RangeError);
  for (const radius of [0, -1, NaN, Infinity, '5']) {
    assert.throws(() => core.groupScreenPoints([{ id: 'a', x: 0, y: 0 }], radius), RangeError);
  }
});

test('openStreetMapPointLink builds the OpenStreetMap link from [longitude, latitude]', () => {
  assert.equal(core.openStreetMapPointLink([103.846, 1.33]), 'https://www.openstreetmap.org/?mlat=1.330000&mlon=103.846000#map=17/1.330000/103.846000');
  assert.equal(core.openStreetMapPointLink([103.846, 1.33], 12), 'https://www.openstreetmap.org/?mlat=1.330000&mlon=103.846000#map=12/1.330000/103.846000');
  assert.equal(core.openStreetMapPointLink([-122.4194, -37.7749], 0), 'https://www.openstreetmap.org/?mlat=-37.774900&mlon=-122.419400#map=0/-37.774900/-122.419400');
  assert.equal(core.openStreetMapPointLink([180, 90], 19), 'https://www.openstreetmap.org/?mlat=90.000000&mlon=180.000000#map=19/90.000000/180.000000');
});

test('openStreetMapPointLink never prints exponents or negative zero', () => {
  assert.equal(core.openStreetMapPointLink([1e-7, -1e-7]), 'https://www.openstreetmap.org/?mlat=0.000000&mlon=0.000000#map=17/0.000000/0.000000');
  assert.equal(core.openStreetMapPointLink([-0, -0]), 'https://www.openstreetmap.org/?mlat=0.000000&mlon=0.000000#map=17/0.000000/0.000000');
  assert.equal(core.openStreetMapPointLink([-0.0000004, 0.0000006]), 'https://www.openstreetmap.org/?mlat=0.000001&mlon=0.000000#map=17/0.000001/0.000000');
  assert.doesNotMatch(core.openStreetMapPointLink([-0.4e-6, 1e-21]), /\de[-+]?\d|-0\.0+(?!\d)/u);
});

test('openStreetMapPointLink rejects invalid points and zoom', () => {
  for (const point of [[NaN, 0], [0, NaN], [Infinity, 0], [0, -Infinity], [180.1, 0], [-181, 0], [0, 90.1], [0, -91]]) {
    assert.throws(() => core.openStreetMapPointLink(point), RangeError);
  }
  for (const point of [undefined, null, [1], [1, 2, 3], 'ab']) assert.throws(() => core.openStreetMapPointLink(point), TypeError);
  for (const zoom of [-1, 20, 1.5, NaN, Infinity, '12', null]) assert.throws(() => core.openStreetMapPointLink([0, 0], zoom), RangeError);
  assert.equal(core.openStreetMapPointLink([0, 0], undefined), core.openStreetMapPointLink([0, 0], 17));
});
