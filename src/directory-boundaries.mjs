import {createBoundaryIndex} from './boundaries.mjs';

const collection = features => ({type:'FeatureCollection', features});
const polygons = feature => feature.geometry.type === 'Polygon'
  ? [feature.geometry.coordinates] : feature.geometry.coordinates;

export function directoryBoundaryLevel(zoom) {
  if (!Number.isFinite(zoom)) throw new TypeError('Expected a finite map zoom');
  return zoom < 6 ? 0 : zoom < 8 ? 1 : zoom < 10 ? 2 : 3;
}

// The same local polygons serve pointer lookup, menu selection and both renderers.
export function createDirectoryBoundaryPicker({countries, malaysiaStates, singaporeAreas, loadDistricts, loadConstituencies}) {
  if (typeof loadDistricts !== 'function') throw new TypeError('A district loader is required');
  const records = new Map(), indexes = new Map(), pending = new Map();
  function record(feature, country, level, name, parent = '') {
    const id = [country, level, parent, name].join('|');
    const item = {id, country, level, name, parent, feature};
    records.set(id, item);
    return item;
  }
  const countryRecords = countries.features.map(f => record(f, f.properties.name, 0, f.properties.name));
  const regions = new Map();
  for (const f of singaporeAreas.features) {
    const name = f.properties.region;
    if (!regions.has(name)) regions.set(name, []);
    regions.get(name).push(f);
  }
  const regionRecords = [...regions].map(([name, areas]) => record({
    type:'Feature', properties:{name}, geometry:{type:'MultiPolygon', coordinates:areas.flatMap(polygons)},
  }, 'Singapore', 1, name));
  const stateRecords = malaysiaStates.features.map(f => record(f, 'Malaysia', 1, f.properties.name));
  const areaRecords = singaporeAreas.features.map(f => record(f, 'Singapore', 2, f.properties.name, f.properties.region));
  const levels = [countryRecords, [...regionRecords, ...stateRecords], areaRecords];
  function index(key, items) {
    if (!indexes.has(key)) {
      const features = items.map(item => ({...item.feature, id:item.id}));
      indexes.set(key, createBoundaryIndex(collection(features)));
    }
    return indexes.get(key);
  }
  async function districts(state) {
    const key = 'districts|' + state;
    if (!pending.has(key)) pending.set(key, Promise.resolve().then(() => loadDistricts(state)).then(pack => {
      const items = pack.features.map(f => record(f, 'Malaysia', 2, f.properties.name, state));
      levels[2].push(...items);
      return items;
    }).catch(error => { pending.delete(key); throw error; }));
    return pending.get(key);
  }
  async function constituencies(state) {
    if (typeof loadConstituencies !== 'function') throw new TypeError('A constituency loader is required for level 3');
    const key = 'constituencies|' + state;
    if (!pending.has(key)) pending.set(key, Promise.resolve().then(() => loadConstituencies(state)).then(pack =>
      pack.features.map(f => record(f, 'Malaysia', 3, f.properties.name, state))
    ).catch(error => { pending.delete(key); throw error; }));
    return pending.get(key);
  }
  function lookup(key, items, point) {
    const hit = index(key, items).lookupPoint(point);
    return hit ? records.get(hit.id) : null;
  }
  async function at(point, level) {
    if (![0, 1, 2, 3].includes(level)) throw new RangeError('Unknown administrative level');
    const country = lookup('countries', levels[0], point);
    if (!country || level === 0) return country;
    const state = lookup('states', levels[1], point);
    if (level === 1 || !state) return state;
    if (country.country === 'Singapore') return lookup('singapore-areas', areaRecords, point) ?? state;
    if (level === 3) {
      const items = await constituencies(state.name);
      return items.length ? lookup('constituencies|' + state.name, items, point) ?? state : state;
    }
    const items = await districts(state.name);
    return lookup('districts|' + state.name, items, point) ?? state;
  }
  async function find(country, level, name = country, parent = '') {
    if (country === 'Malaysia' && level === 2) await districts(parent);
    if (country === 'Malaysia' && level === 3) await constituencies(parent);
    return records.get([country, level, parent, name].join('|')) ?? null;
  }
  return {at, find};
}
