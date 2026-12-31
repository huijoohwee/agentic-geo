const freeze = Object.freeze

/** Where the state codes came from. Area names are the ones in this package's own boundary packs. */
export const MY_AREA_METADATA = freeze({
  id: 'my-areas',
  source: 'ISO 3166-2:MY state codes, as published by the Inland Revenue Board of Malaysia',
  sourceUrl: 'https://sdk.myinvois.hasil.gov.my/codes/state-codes/',
  accessedOn: '2026-12-31',
  caveat: 'Matching a name does not match a boundary. Look up coordinates to place a record in a current district.',
})

const slug = name => name.toLowerCase().replaceAll(' ', '-')
// Case, accents, punctuation and spacing do not separate two spellings of a name.
const fold = name => name.normalize('NFKD').replaceAll(/\p{M}/gu, '').toLowerCase().replaceAll(/[^a-z0-9]+/gu, ' ').trim()
const federal = name => ['W.P. ', 'WP ', 'Wilayah Persekutuan ', 'Federal Territory of '].map(prefix => prefix + name)

// In ISO order. Each state lists its districts, and [name, other spellings] where a source writes one differently.
const AREAS = [
  ['Johor', [], ['Batu Pahat', 'Johor Bahru', 'Kluang', 'Kota Tinggi', ['Kulai', 'Kulaijaya'], 'Mersing', 'Muar', 'Pontian', 'Segamat', ['Tangkak', 'Ledang']]],
  ['Kedah', [], ['Baling', 'Bandar Baharu', 'Kota Setar', 'Kuala Muda', 'Kubang Pasu', 'Kulim', 'Langkawi', 'Padang Terap', 'Pendang', 'Pokok Sena', 'Sik', 'Yan']],
  ['Kelantan', [], ['Bachok', 'Gua Musang', 'Jeli', 'Kecil Lojing', 'Kota Bharu', 'Kuala Krai', 'Machang', 'Pasir Mas', 'Pasir Puteh', 'Tanah Merah', 'Tumpat']],
  ['Melaka', ['Malacca'], ['Alor Gajah', 'Jasin', 'Melaka Tengah']],
  ['Negeri Sembilan', [], ['Jelebu', 'Jempol', 'Kuala Pilah', 'Port Dickson', 'Rembau', 'Seremban', 'Tampin']],
  ['Pahang', [], ['Bentong', 'Bera', 'Cameron Highlands', 'Jerantut', 'Kuantan', 'Lipis', 'Maran', 'Pekan', 'Raub', 'Rompin', 'Temerloh']],
  ['Pulau Pinang', ['Penang'], ['Barat Daya', ['Seberang Perai Selatan', 'S.P. Selatan'], ['Seberang Perai Tengah', 'S.P. Tengah'],
    ['Seberang Perai Utara', 'S.P. Utara'], 'Timur Laut']],
  ['Perak', [], ['Bagan Datuk', 'Batang Padang', 'Hilir Perak', ['Hulu Perak', 'Ulu Perak'], 'Kampar', 'Kerian', 'Kinta', 'Kuala Kangsar',
    ['Larut and Matang', 'Larut dan Matang'], ['Manjung', 'Manjung (Dinding)'], 'Muallim', 'Perak Tengah', 'Selama']],
  ['Perlis', [], ['Perlis']],
  ['Selangor', [], ['Gombak', ['Hulu Langat', 'Ulu Langat'], ['Hulu Selangor', 'Ulu Selangor'], 'Klang', 'Kuala Langat', 'Kuala Selangor', 'Petaling', 'Sabak Bernam', 'Sepang']],
  ['Terengganu', [], ['Besut', 'Dungun', 'Hulu Terengganu', 'Kemaman', 'Kuala Nerus', 'Kuala Terengganu', 'Marang', 'Setiu']],
  ['Sabah', [], ['Beaufort', 'Beluran', 'Kalabakan', 'Keningau', 'Kinabatangan', 'Kota Belud', 'Kota Kinabalu', 'Kota Marudu', 'Kuala Penyu', 'Kudat',
    'Kunak', 'Lahad Datu', 'Nabawan', 'Papar', 'Penampang', 'Pitas', 'Putatan', 'Ranau', 'Sandakan', 'Semporna', 'Sipitang', 'Tambunan', 'Tawau',
    'Telupid', 'Tenom', 'Tongod', 'Tuaran']],
  ['Sarawak', [], ['Asajaya', 'Bau', 'Belaga', 'Beluru', 'Betong', 'Bintulu', 'Bukit Mabong', 'Dalat', 'Daro', 'Julau', 'Kabong', 'Kanowit', 'Kapit',
    'Kuching', 'Lawas', 'Limbang', 'Lubok Antu', 'Lundu', ['Maradong', 'Meradong'], 'Marudi', 'Matu', 'Miri', 'Mukah', 'Pakan', 'Pusa', 'Samarahan',
    'Saratok', 'Sarikei', 'Sebauh', 'Selangau', 'Serian', 'Sibu', 'Simunjan', 'Song', 'Sri Aman', 'Subis', 'Tanjung Manis', 'Tatau', 'Tebedu', 'Telang Usan']],
  ['Kuala Lumpur', ['KL', ...federal('Kuala Lumpur')], [['Kuala Lumpur', ...federal('Kuala Lumpur')]]],
  ['Labuan', federal('Labuan'), [['Labuan', ...federal('Labuan')]]],
  ['Putrajaya', federal('Putrajaya'), [['Putrajaya', ...federal('Putrajaya')]]],
]

/** The 13 states and 3 federal territories, in ISO 3166-2 order. */
export const MY_STATES = freeze(AREAS.map(([name, aliases], index) => freeze({
  id: 'my-state:' + slug(name), name, iso: 'MY-' + String(index + 1).padStart(2, '0'), aliases: freeze([...aliases]),
})))

/** The 160 districts in the boundary packs. `state` is the ID of the state or federal territory. */
export const MY_DISTRICTS = freeze(AREAS.flatMap(([, , districts], index) => districts.map(entry => {
  const [name, ...aliases] = [entry].flat()
  return freeze({ id: 'my-district:' + slug(name), name, state: MY_STATES[index].id, aliases: freeze(aliases) })
})))

const index = areas => ({
  byCode: new Map(areas.flatMap(area => [[area.id, area], ...(area.iso ? [[area.iso, area]] : [])])),
  byName: new Map(areas.flatMap(area => [area.name, ...area.aliases].map(name => [fold(name), area]))),
})
const states = index(MY_STATES), districts = index(MY_DISTRICTS)
const find = ({ byCode, byName }, value) => typeof value === 'string' ? byCode.get(value) ?? byName.get(fold(value)) ?? null : null

/**
 * Returns the state for an ID, an ISO 3166-2 code or a name, or null. Codes match exactly: other lists use `MY04`,
 * without the hyphen, for a different state than ISO's `MY-04`, so that form is refused.
 */
export function malaysiaState(value) {
  return find(states, value)
}

/** Returns the district for an ID or a name, or null. Given a state, the district must be in it. */
export function malaysiaDistrict(value, state) {
  const district = find(districts, value)
  return district && (state === undefined || malaysiaState(state)?.id === district.state) ? district : null
}
