export type MalaysiaState = Readonly<{
  /** `my-state:` and the name in lower case with hyphens, such as `my-state:pulau-pinang`. */
  id: string
  name: string
  /** ISO 3166-2, such as `MY-07`. */
  iso: string
  aliases: readonly string[]
}>
export type MalaysiaDistrict = Readonly<{
  /** `my-district:` and the name in lower case with hyphens, such as `my-district:batu-pahat`. */
  id: string
  name: string
  /** The ID of its state or federal territory. */
  state: string
  aliases: readonly string[]
}>

export declare const MY_AREA_METADATA: Readonly<{
  id: 'my-areas'; source: string; sourceUrl: string; accessedOn: string; caveat: string
}>
export declare const MY_STATES: readonly MalaysiaState[]
export declare const MY_DISTRICTS: readonly MalaysiaDistrict[]
export declare function malaysiaState(value: unknown): MalaysiaState | null
/** `state` accepts anything `malaysiaState` does. An unknown state returns null. */
export declare function malaysiaDistrict(value: unknown, state?: unknown): MalaysiaDistrict | null
