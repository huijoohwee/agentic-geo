/** Local, generalized Malaysia administrative geography. District packs load on demand. */
const districts = Object.freeze({
  Johor: [() => import('../data/my/administrative/districts/johor.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/johor.json', {with:{type:'json'}})],
  Kedah: [() => import('../data/my/administrative/districts/kedah.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/kedah.json', {with:{type:'json'}})],
  Kelantan: [() => import('../data/my/administrative/districts/kelantan.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/kelantan.json', {with:{type:'json'}})],
  Melaka: [() => import('../data/my/administrative/districts/melaka.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/melaka.json', {with:{type:'json'}})],
  'Negeri Sembilan': [() => import('../data/my/administrative/districts/negeri-sembilan.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/negeri-sembilan.json', {with:{type:'json'}})],
  Pahang: [() => import('../data/my/administrative/districts/pahang.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/pahang.json', {with:{type:'json'}})],
  'Pulau Pinang': [() => import('../data/my/administrative/districts/pulau-pinang.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/pulau-pinang.json', {with:{type:'json'}})],
  Perak: [() => import('../data/my/administrative/districts/perak.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/perak.json', {with:{type:'json'}})],
  Perlis: [() => import('../data/my/administrative/districts/perlis.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/perlis.json', {with:{type:'json'}})],
  Selangor: [() => import('../data/my/administrative/districts/selangor.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/selangor.json', {with:{type:'json'}})],
  Terengganu: [() => import('../data/my/administrative/districts/terengganu.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/terengganu.json', {with:{type:'json'}})],
  Sabah: [() => import('../data/my/administrative/districts/sabah.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/sabah.json', {with:{type:'json'}})],
  Sarawak: [() => import('../data/my/administrative/districts/sarawak.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/sarawak.json', {with:{type:'json'}})],
  'Kuala Lumpur': [() => import('../data/my/administrative/districts/kuala-lumpur.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/kuala-lumpur.json', {with:{type:'json'}})],
  Labuan: [() => import('../data/my/administrative/districts/labuan.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/labuan.json', {with:{type:'json'}})],
  Putrajaya: [() => import('../data/my/administrative/districts/putrajaya.json', {with:{type:'json'}}), () => import('../data/my/boundaries/districts/putrajaya.json', {with:{type:'json'}})],
});

export async function loadMalaysiaStates() {
  return (await import('../data/my/administrative/states.json', {with:{type:'json'}})).default;
}

export async function loadMalaysiaDistricts(state) {
  if (!Object.hasOwn(districts, state)) throw new RangeError('Unknown Malaysia state or territory: ' + state);
  return (await districts[state][0]()).default;
}

export async function loadMalaysiaStateBoundary() {
  return (await import('../data/my/boundaries/states.json', {with:{type:'json'}})).default;
}

export async function loadMalaysiaDistrictBoundary(state) {
  if (!Object.hasOwn(districts, state)) throw new RangeError('Unknown Malaysia state or territory: ' + state);
  return (await districts[state][1]()).default;
}

export {loadMalaysiaConstituencies, loadMalaysiaConstituencyBoundary} from './malaysia-constituencies.mjs';
