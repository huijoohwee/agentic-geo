export type SgPostalDistrict = Readonly<{ district: string; sectors: readonly string[] }>

export type SgPostalDistrictMetadata = Readonly<{
  id: 'sg-postal-districts'
  source: string
  sourceUrl: string
  asOf: string
  accessedOn: string
  inputSha256: string
  caveat: string
}>

export declare const SG_POSTAL_DISTRICT_METADATA: SgPostalDistrictMetadata
export declare const SG_POSTAL_DISTRICTS: readonly SgPostalDistrict[]

export declare function sgPostalDistrict(postcode: unknown): Readonly<{ district: string; sector: string }> | null
