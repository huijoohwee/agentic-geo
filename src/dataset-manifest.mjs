/** The one description of a published dataset edition: what it is, its exact files, and whose data it came from. */
export const DATASET_SCHEMA = 'agentic-data/dataset/v1'
/** Every data file stays below this size, so a consumer can bound each read. */
export const DATASET_FILE_BYTES = 499_999
const FORMATS = new Map([['geojson', false], ['json', false], ['geojson-parts', true], ['json-parts', true]])

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = value => typeof value === 'string' && value !== '' && value.trim() === value
const matches = (value, pattern) => typeof value === 'string' && pattern.test(value)
const digest = value => matches(value, /^[a-f0-9]{64}$/u)
const day = value => matches(value, /^\d{4}-\d\d-\d\d$/u) && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString().slice(0, 10) === value
// A source may state only its year or month. It is never padded to a day it did not give.
const period = value => day(value) || matches(value, /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/u)
const link = value => { try { return new URL(value).protocol === 'https:' && text(value) } catch { return false } }
const safePath = value => matches(value, /^[\w.-]+(?:\/[\w.-]+)*$/u) && !value.split('/').some(part => /^\.+$/u.test(part))
function check(valid, what, subject = 'dataset manifest') {
  if (!valid) throw new RangeError(`Invalid ${subject}: ${what}`)
}

/**
 * Checks one source credit, wherever it is kept. `subject` and `where` only name it in the error message.
 * With `linksOptional` a missing link is allowed, for a file whose source is not on the web. A link that is given must be valid.
 */
export function checkDatasetCredit(credit, { subject = 'dataset manifest', where = 'attribution', linksOptional = false } = {}) {
  check(record(credit) && text(credit.source) && text(credit.licence), where + ' source or licence', subject)
  check(['sourceUrl', 'licenceUrl'].every(key => linksOptional && credit[key] === undefined || link(credit[key])), where + ' links', subject)
  check(period(credit.asOf) && day(credit.accessedOn) && credit.asOf <= credit.accessedOn, where + ' dates', subject)
  // Name the exact input. Where none was kept, inputNote must say so in words.
  const inputs = { inputSha256: digest, inputRevision: value => matches(value, /^[a-f0-9]{40}$/u),
    inputPackage: value => matches(value, /^(?:@[\w.-]+\/)?[\w.-]+@\d+\.\d+\.\d+$/u), inputNote: text }
  const given = Object.keys(inputs).filter(key => credit[key] !== undefined)
  check(given.length > 0 && given.every(key => inputs[key](credit[key])), where + ' input', subject)
  // A dataset joined from several sources credits each one the same way.
  for (const [key, value] of Object.entries(credit)) if (record(value))
    checkDatasetCredit(value, { subject, where: `${where}.${key}`, linksOptional })
}

function readFile(file, where) {
  check(record(file) && safePath(file.path), where + ' path')
  check(Number.isInteger(file.bytes) && file.bytes > 0 && file.bytes <= DATASET_FILE_BYTES && digest(file.sha256), where + ' size or digest')
  return { path: file.path, bytes: file.bytes, sha256: file.sha256 }
}

/** Checks a parsed manifest and returns its identity, credit and file list. It reads no files. */
export function readDatasetManifest(manifest) {
  check(record(manifest) && manifest.schema === DATASET_SCHEMA, 'schema')
  const { id, edition, format, parts } = manifest
  check(matches(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/u) && day(edition), 'id or edition')
  check(FORMATS.has(format), 'format')
  checkDatasetCredit(manifest.attribution)
  check(manifest.review === undefined || record(manifest.review), 'review')
  let files
  if (FORMATS.get(format)) {
    check(Array.isArray(parts) && parts.length > 0 && manifest.path === undefined, 'parts')
    files = parts.map((part, index) => {
      check(record(part) && text(part.id), `part ${index + 1} id`)
      return { id: part.id, ...readFile(part, `part ${index + 1}`) }
    })
    for (const key of ['id', 'path']) check(new Set(files.map(file => file[key])).size === files.length, `repeated part ${key}`)
  } else {
    check(parts === undefined, 'parts')
    files = [{ id, ...readFile(manifest, 'file') }]
  }
  return { id, edition, format, credit: structuredClone(manifest.attribution), files }
}

/** Confirms that bytes are exactly the file a manifest describes. */
export async function verifyDatasetFile(file, bytes) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('Expected file bytes')
  const hash = bytes.length === file.bytes ? new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)) : []
  if (Array.from(hash, value => value.toString(16).padStart(2, '0')).join('') !== file.sha256)
    throw new RangeError('Dataset file does not match its manifest: ' + file.path)
  return bytes
}
