export type DatasetCredit = {
  source: string; sourceUrl: string; licence: string; licenceUrl: string
  /** The source's own date: a day, or a month or year where it gives no more. */
  asOf: string
  accessedOn: string
  /** At least one of these four names the exact input. */
  inputSha256?: string; inputRevision?: string; inputPackage?: string; inputNote?: string
  [key: string]: unknown
}
export type DatasetFile = { id: string; path: string; bytes: number; sha256: string }
export type DatasetFormat = 'geojson' | 'json' | 'geojson-parts' | 'json-parts'
export type Dataset = { id: string; edition: string; format: DatasetFormat; credit: DatasetCredit; files: DatasetFile[] }

export declare const DATASET_SCHEMA: 'agentic-data/dataset/v1'
export declare const DATASET_FILE_BYTES: 499999
export declare function readDatasetManifest(manifest: unknown): Dataset
/**
 * Throws unless the credit is complete. `subject` and `where` only name it in the error message.
 * `linksOptional` allows a missing link, for a file whose source is not on the web.
 */
export declare function checkDatasetCredit(credit: unknown, options?: { subject?: string; where?: string; linksOptional?: boolean }): void
export declare function verifyDatasetFile(file: Pick<DatasetFile, 'path' | 'bytes' | 'sha256'>, bytes: Uint8Array): Promise<Uint8Array>
