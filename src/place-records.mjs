import { checkDatasetCredit } from './dataset-manifest.mjs'
import { normalizePoiGeometry } from './local-poi.mjs'

/** The one format for passing places between products: a GeoJSON collection with a name, category, area and source credit. */
export const PLACE_RECORDS_SCHEMA = 'place-records/v1'
export const PLACE_RECORDS_LIMITS = Object.freeze({ maxPlaces: 5000, maxBytes: 499_999 })
const MAX_TEXT = 600

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = value => typeof value === 'string' && value !== '' && value.trim() === value && value.length <= MAX_TEXT
  && !/[\u0000-\u001f\u007f]/u.test(value)
const code = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/u.test(value)
function check(valid, what) {
  if (!valid) throw new RangeError('Invalid place records: ' + what)
}
function limit(value, name) {
  const most = PLACE_RECORDS_LIMITS[name]
  if (value === undefined) return most
  if (!Number.isInteger(value) || value < 1 || value > most) throw new RangeError(`Expected ${name} from 1 to ${most}`)
  return value
}

/**
 * Checks a parsed collection and returns `{ credit, places }`. Each place has its ID, name, category and geometry, and its
 * area, area ID and summary, or null where the source gives none. Any other property is left out, so a product that uses
 * one reads and checks it itself. Callers may tighten `maxPlaces` and `maxBytes` to their own budget.
 */
export function readPlaceRecords(collection, options = {}) {
  const maxPlaces = limit(options.maxPlaces, 'maxPlaces'), maxBytes = limit(options.maxBytes, 'maxBytes')
  check(record(collection) && collection.type === 'FeatureCollection' && Array.isArray(collection.features), 'collection')
  // Editions published before the format was named carry no schema.
  const { schema = PLACE_RECORDS_SCHEMA, attribution: credit, features } = collection
  check(schema === PLACE_RECORDS_SCHEMA, 'schema')
  check(features.length > 0 && features.length <= maxPlaces, 'number of places')
  check(new TextEncoder().encode(JSON.stringify(collection)).length <= maxBytes, 'size')
  // An operator's own file may have no public link.
  checkDatasetCredit(credit, { subject: 'place records', linksOptional: true })

  const ids = new Set()
  const places = features.map((feature, index) => {
    const where = 'place ' + (index + 1), id = feature?.id, properties = feature?.properties
    check(feature?.type === 'Feature' && record(properties), where)
    check(code(id) && !ids.has(id), where + ' ID')
    ids.add(id)
    const { name, category, area = null, areaId = null, summary = null } = properties
    check(text(name), where + ' name')
    check(text(category), where + ' category')
    check(area === null ? areaId === null : text(area) && (areaId === null || code(areaId)), where + ' area')
    check(summary === null || text(summary), where + ' summary')
    const geometry = normalizePoiGeometry(feature.geometry)
    check(geometry, where + ' geometry')
    return { id, name, category, area, areaId, summary, geometry }
  })
  return { credit: structuredClone(credit), places }
}
