import type { RegionalPoiLongitudeSpan } from '../src/core.mjs'

export type LongitudeCaseMethod =
  | 'normalizeRegionalPoiLongitude'
  | 'deriveRegionalPoiLongitudeSpan'
  | 'unwrapRegionalPoiLongitude'

export type LongitudeCaseError = Readonly<{
  error: string
  message: string
}>

export type LongitudeCaseExpected = number | RegionalPoiLongitudeSpan | LongitudeCaseError

export type LongitudeCase = readonly [
  label: string,
  name: LongitudeCaseMethod,
  makeArgs: () => unknown[],
  expected: LongitudeCaseExpected,
]

export declare const longitudeCases: readonly LongitudeCase[]

export declare function observeLongitudeCase(
  implementation: Record<string, (...args: never[]) => unknown>,
  name: string,
  args: readonly unknown[],
): { value: unknown } | { error: string; message: string }
