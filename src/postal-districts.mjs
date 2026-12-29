const freeze = Object.freeze

/** Where the table came from. The document states no reuse terms, so only its sector and district numbers are kept. */
export const SG_POSTAL_DISTRICT_METADATA = freeze({
  id: 'sg-postal-districts',
  source: 'List of Postal Districts (Singapore Government file host; the document credits SingPost)',
  sourceUrl: 'https://file.go.gov.sg/list-of-postal-districts.pdf',
  asOf: '2021-06-03',
  accessedOn: '2026-12-29',
  inputSha256: '6e509546eada820562d231e893f8b644a3a20ce290a103b21b208fa581f20c51',
  caveat: 'Postal districts are not planning areas. Use the planning-area index with coordinates for those.',
})

/** The 28 postal districts and their postal sectors, the first two digits of a six-digit postcode. */
export const SG_POSTAL_DISTRICTS = freeze(Object.entries({
  '01': '01 02 03 04 05 06', '02': '07 08', '03': '14 15 16', '04': '09 10',
  '05': '11 12 13', '06': '17', '07': '18 19', '08': '20 21',
  '09': '22 23', '10': '24 25 26 27', '11': '28 29 30', '12': '31 32 33',
  '13': '34 35 36 37', '14': '38 39 40 41', '15': '42 43 44 45', '16': '46 47 48',
  '17': '49 50 81', '18': '51 52', '19': '53 54 55 82', '20': '56 57',
  '21': '58 59', '22': '60 61 62 63 64', '23': '65 66 67 68', '24': '69 70 71',
  '25': '72 73', '26': '77 78', '27': '75 76', '28': '79 80',
}).map(([district, sectors]) => freeze({ district, sectors: freeze(sectors.split(' ')) }))
  .sort((a, b) => a.district.localeCompare(b.district)))

const districtBySector = new Map(SG_POSTAL_DISTRICTS.flatMap(({ district, sectors }) => sectors.map(sector => [sector, district])))

/**
 * Returns the district and sector for a six-digit postcode string, or null when the text is not a postcode
 * or its sector is not listed. It does not check that the postcode is in use.
 */
export function sgPostalDistrict(postcode) {
  if (typeof postcode !== 'string' || !/^\d{6}$/u.test(postcode)) return null
  const sector = postcode.slice(0, 2), district = districtBySector.get(sector)
  return district ? freeze({ district, sector }) : null
}
