// Local, bounded 2D POI imports. The caller supplies its review and field allowlist.
export const LOCAL_POI_MAX_BYTES = 500_000

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const failure = error => ({ ok: false, error })

function position(coords) {
  if (!Array.isArray(coords) || coords.length !== 2) return null
  const [lon, lat] = coords
  return Number.isFinite(lon) && Math.abs(lon) <= 180 && Number.isFinite(lat) && Math.abs(lat) <= 90
    ? [lon, lat] : null
}

function mapCoordinates(values, normalize) {
  if (!Array.isArray(values) || !values.length) return null
  const result = []
  for (const value of values) {
    const normalized = normalize(value)
    if (!normalized) return null
    result.push(normalized)
  }
  return result
}

function ring(values) {
  if (!Array.isArray(values) || values.length < 4) return null
  const points = mapCoordinates(values, position)
  if (!points) return null
  const first = points[0], last = points.at(-1)
  return first[0] === last[0] && first[1] === last[1] ? points : null
}

const polygon = values => mapCoordinates(values, ring)

export function normalizePoiGeometry(value) {
  if (!record(value)) return null
  const { type } = value
  let coordinates
  switch (type) {
    case 'Point': coordinates = position(value.coordinates); break
    case 'Polygon': coordinates = polygon(value.coordinates); break
    case 'MultiPolygon': coordinates = mapCoordinates(value.coordinates, polygon); break
    default: return null
  }
  return coordinates ? { type, coordinates } : null
}

async function digest(bytes) {
  const hash = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('')
}

/** Read one in-memory file. Check geometry only after the caller approves its type and precision.
 * Hash the original input and JSON.stringify(featureCollection) in its actual export order.
 * Pass expectedText when the host decoded the file independently.
 */
export async function importLocalPoiGeoJson(bytes, policy, expectedText) {
  if (!ArrayBuffer.isView(bytes) || Object.prototype.toString.call(bytes) !== '[object Uint8Array]' ||
      !bytes.byteLength || bytes.byteLength > LOCAL_POI_MAX_BYTES) {
    return failure('Choose a GeoJSON file of 500 kB or less.')
  }
  if ('error' in policy) return failure(policy.error)
  const source = new Uint8Array(bytes)
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(source)
  } catch {
    return failure('The selected file must be readable UTF-8 GeoJSON.')
  }
  const stripBom = value => value.replace(/^\uFEFF/u, '')
  if (expectedText !== undefined && stripBom(text) !== stripBom(expectedText)) {
    return failure('The parsed text does not match the selected file bytes.')
  }
  let collection
  try {
    collection = JSON.parse(stripBom(expectedText ?? text))
  } catch {
    return failure('The selected file is not valid JSON.')
  }
  if (!record(collection) || collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
    return failure('Use a GeoJSON FeatureCollection.')
  }

  const features = []
  let pointCount = 0
  for (const [index, raw] of collection.features.entries()) {
    if (!record(raw) || raw.type !== 'Feature' || !record(raw.geometry)) continue
    const type = raw.geometry.type
    if (type !== 'Point' && type !== 'Polygon' && type !== 'MultiPolygon') continue
    const properties = record(raw.properties) ? raw.properties : {}
    if (!policy.accepts(type, properties)) continue
    const geometry = normalizePoiGeometry(raw.geometry)
    if (!geometry) {
      const problem = type === 'Point' ? 'invalid point coordinates' : 'invalid region geometry'
      return failure('Feature ' + (index + 1) + ' has ' + problem + '.')
    }
    const fields = policy.project(raw, properties, type === 'Point' ? 'place' : 'region', index + 1)
    if ('error' in fields) return failure(fields.error)
    features.push({ type: 'Feature', id: fields.id, properties: fields.properties, geometry })
    if (type === 'Point') pointCount++
  }
  if (!features.length) return failure('No approved places or region polygons remain after validation.')
  const featureCollection = { type: 'FeatureCollection', attribution: policy.attribution, features }
  const output = new TextEncoder().encode(JSON.stringify(featureCollection))
  if (output.length > LOCAL_POI_MAX_BYTES) return failure('Allowlisted output exceeds 500 kB; reduce the local dataset before export.')
  if (!globalThis.crypto?.subtle) return failure('SHA-256 is unavailable in this browser; no dataset was loaded.')
  try {
    const [inputSha256, outputSha256] = await Promise.all([digest(source), digest(output)])
    return { ok: true, featureCollection, provenance: {
      inputBytes: source.length, outputBytes: output.length, inputSha256, outputSha256,
      pointCount, regionCount: features.length - pointCount, withheldCount: collection.features.length - features.length,
    } }
  } catch {
    return failure('SHA-256 manifest generation failed; no dataset was loaded.')
  }
}
