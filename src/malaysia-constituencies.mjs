/** State-scoped DUN electoral geography, loaded only when requested. */
const collection = features => ({type:'FeatureCollection', features});
const loaders = Object.freeze({
  "Johor": [[() => import('../data/my/constituencies/johor.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/johor.json', {with:{type:'json'}})],
  "Kedah": [[() => import('../data/my/constituencies/kedah.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/kedah.json', {with:{type:'json'}})],
  "Kelantan": [[() => import('../data/my/constituencies/kelantan.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/kelantan.json', {with:{type:'json'}})],
  "Melaka": [[() => import('../data/my/constituencies/melaka.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/melaka.json', {with:{type:'json'}})],
  "Negeri Sembilan": [[() => import('../data/my/constituencies/negeri-sembilan.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/negeri-sembilan.json', {with:{type:'json'}})],
  "Pahang": [[() => import('../data/my/constituencies/pahang.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/pahang.json', {with:{type:'json'}})],
  "Perak": [[() => import('../data/my/constituencies/perak.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/perak.json', {with:{type:'json'}})],
  "Perlis": [[() => import('../data/my/constituencies/perlis.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/perlis.json', {with:{type:'json'}})],
  "Pulau Pinang": [[() => import('../data/my/constituencies/pulau-pinang.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/pulau-pinang.json', {with:{type:'json'}})],
  "Sabah": [[() => import('../data/my/constituencies/sabah.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/sabah.json', {with:{type:'json'}})],
  "Sarawak": [[() => import('../data/my/constituencies/sarawak-1.json', {with:{type:'json'}}), () => import('../data/my/constituencies/sarawak-2.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/sarawak.json', {with:{type:'json'}})],
  "Selangor": [[() => import('../data/my/constituencies/selangor.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/selangor.json', {with:{type:'json'}})],
  "Terengganu": [[() => import('../data/my/constituencies/terengganu.json', {with:{type:'json'}})], () => import('../data/my/constituency-boundaries/terengganu.json', {with:{type:'json'}})],
});

function entry(state) {
  if (Object.hasOwn(loaders, state)) return loaders[state];
  if (['Kuala Lumpur', 'Labuan', 'Putrajaya'].includes(state)) return null;
  throw new RangeError('Unknown Malaysia state or territory: ' + state);
}

export async function loadMalaysiaConstituencies(state) {
  const loaders = entry(state);
  if (!loaders) return collection([]);
  const packs = await Promise.all(loaders[0].map(load => load()));
  return collection(packs.flatMap(pack => pack.default.features));
}

export async function loadMalaysiaConstituencyBoundary(state) {
  const loaders = entry(state);
  if (!loaders) return {type:'Feature', properties:{level:3, state}, geometry:{type:'MultiLineString', coordinates:[]}};
  return (await loaders[1]()).default;
}
