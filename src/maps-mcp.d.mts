export declare const GOOGLE_MAPS_ATTRIBUTION_TEXT: 'Google Maps'
export declare const GOOGLE_MAPS_WALKING_BETA_WARNING: string
export declare const GOOGLE_MAPS_EARTH_RADIUS_METERS: 6371008.8
export declare const GOOGLE_MAPS_MAX_CIRCLE_RADIUS_METERS: 50000
export type GoogleMapsMcpTool =
  | 'search_places'
  | 'search_along_route'
  | 'compute_routes'
  | 'lookup_weather'
  | 'resolve_names'
  | 'resolve_maps_urls'
export declare const GOOGLE_MAPS_MCP_TOOLS: readonly GoogleMapsMcpTool[]
export declare const GOOGLE_MAPS_LOCAL_VIEW_IDS: readonly ('2d-svg' | 'offline-directory')[]
export type GoogleMapsConfidence = 'HIGH' | 'MEDIUM' | 'CONFIDENCE_UNSPECIFIED'
export declare const GOOGLE_MAPS_CONFIDENCE_LEVELS: readonly GoogleMapsConfidence[]

export type LngLatTuple = readonly [longitude: number, latitude: number]
export type GeographicBounds = readonly [
  readonly [west: number, south: number],
  readonly [east: number, north: number],
]
export type MapsLatLng = Readonly<{ latitude: number; longitude: number }>
export type MapsViewport = Readonly<{ low: MapsLatLng; high: MapsLatLng }>
export type MapsCircleBias = Readonly<{
  circle: Readonly<{ center: MapsLatLng; radius_meters?: number }>
}>
export type MapsCircleBiasCamel = Readonly<{
  circle: Readonly<{ center: MapsLatLng; radiusMeters?: number }>
}>
export type MapsWaypointSnake =
  | Readonly<{ lat_lng: MapsLatLng }>
  | Readonly<{ place_id: string }>
  | Readonly<{ address: string }>
export type MapsWaypointCamel =
  | Readonly<{ latLng: MapsLatLng }>
  | Readonly<{ placeId: string }>
  | Readonly<{ address: string }>

export interface GoogleMapsAttribution {
  readonly provider: 'Google Maps'
  readonly sourceTitle: string
  readonly creditText: string
  readonly url: string | null
  readonly nowrap: true
  readonly noWrap: true
  readonly translate: 'no'
}

export interface GoogleMapsLinks {
  readonly placeUrl?: string
  readonly directionsUrl?: string
  readonly reviewsUrl?: string
  readonly photosUrl?: string
  readonly writeAReviewUrl?: string
}

export interface ProjectedMapsPlace {
  readonly id: string
  readonly resourceName: string
  readonly label: string
  readonly point: LngLatTuple | null
  readonly viewport: GeographicBounds | null
  readonly links: GoogleMapsLinks
  readonly attribution: GoogleMapsAttribution
  readonly detour: Readonly<{
    durationText: string | null
    durationSeconds: number | null
    localizedDistance: string | null
  }> | null
  readonly citationIndex: number | null
}

export interface ProjectedPlacesResponse {
  readonly summary: string
  readonly places: readonly ProjectedMapsPlace[]
  readonly svgPlaces: readonly Readonly<{ id: string; label: string; point: LngLatTuple }>[]
  readonly bounds: GeographicBounds | null
  readonly featureCollection: Readonly<{
    type: 'FeatureCollection'
    attribution: string
    features: readonly object[]
  }>
  readonly attributions: readonly GoogleMapsAttribution[]
  readonly creditText: string
  readonly hasEphemeralContentToken: boolean
}

export interface ProjectedMapsRouteStep {
  readonly distanceMeters: number | null
  readonly durationText: string | null
  readonly durationSeconds: number | null
  readonly coordinates: readonly LngLatTuple[]
  readonly startPoint: LngLatTuple | null
  readonly endPoint: LngLatTuple | null
}

export interface ProjectedMapsRouteLeg extends ProjectedMapsRouteStep {
  readonly steps: readonly ProjectedMapsRouteStep[]
}

export interface ProjectedMapsRoute {
  readonly id: string
  readonly index: number
  readonly distanceMeters: number | null
  readonly durationText: string | null
  readonly durationSeconds: number | null
  readonly coordinates: readonly LngLatTuple[]
  readonly bounds: GeographicBounds | null
  readonly legs: readonly ProjectedMapsRouteLeg[]
  readonly attribution: GoogleMapsAttribution
  readonly hasEphemeralRetrievalToken: boolean
}

export interface ProjectedRoutesResponse {
  readonly travelMode: string
  readonly walkingBetaWarning: string | null
  readonly routes: readonly ProjectedMapsRoute[]
  readonly lines: readonly (readonly LngLatTuple[])[]
  readonly bounds: GeographicBounds | null
  readonly routeFeatureCollection: Readonly<{
    type: 'FeatureCollection'
    attribution: string
    features: readonly object[]
  }>
  readonly attributions: readonly GoogleMapsAttribution[]
  readonly creditText: string
}

export interface ProjectedWeatherResponse {
  readonly id: string
  readonly label: string
  readonly point: LngLatTuple | null
  readonly bounds: GeographicBounds | null
  readonly placeId: string | null
  readonly address: string | null
  readonly timeZone: string | null
  readonly svgPlace: Readonly<{ id: string; label: string; point: LngLatTuple }> | null
  readonly feature: object | null
  readonly attributions: readonly GoogleMapsAttribution[]
  readonly creditText: string
}

export interface ProjectedResolutionResponse {
  readonly items: readonly Readonly<{
    index: number
    resolved: boolean
    id: string | null
    resourceName: string | null
    confidence?: GoogleMapsConfidence | null
    error: Readonly<{ code: number; message: string }> | null
  }>[]
  readonly resolvedIds: readonly string[]
  readonly saveToMapsUrl: string | null
  readonly creditText: 'Google Maps'
}

export declare function mapsLatLngToLngLat(latLng: MapsLatLng): LngLatTuple
export declare function lngLatToMapsLatLng(point: LngLatTuple, options?: { allowWrappedLongitude?: boolean }): MapsLatLng
export declare function mapsViewportToBounds(viewport: MapsViewport): GeographicBounds
export declare function boundsToMapsViewport(bounds: GeographicBounds): MapsViewport
export declare function pointsToMapsViewport(points: Iterable<LngLatTuple>): MapsViewport
export declare function mapsCircleBiasFromPoint(
  point: LngLatTuple,
  radiusMeters?: number,
  options?: { casing?: 'snake' },
): MapsCircleBias
export declare function mapsCircleBiasFromPoint(
  point: LngLatTuple,
  radiusMeters: number | undefined,
  options: { casing: 'camel' },
): MapsCircleBiasCamel
export declare function mapsWaypointFromInput(input: unknown, options?: { casing?: 'snake' }): MapsWaypointSnake
export declare function mapsWaypointFromInput(input: unknown, options: { casing: 'camel' }): MapsWaypointCamel
export declare function mapsDistanceMeters(from: unknown, to: unknown, radiusMeters?: number): number
export declare function decodeGoogleMapsPolyline(encoded: string, options?: { strict?: boolean }): LngLatTuple[]
export declare function encodeGoogleMapsPolyline(points: Iterable<LngLatTuple>): string
export declare function normalizeGooglePlaceResource(value: unknown): Readonly<{ id: string; resourceName: string }>
export declare function normalizeGoogleMapsAttribution(
  attribution: unknown,
  options?: { fallbackUrl?: string | null },
): GoogleMapsAttribution
export declare function assertGoogleMapsSurfacePolicy(
  viewId: string,
  options?: { allowGoogleBasemap?: boolean },
): string
export declare function parseGoogleDurationSeconds(
  duration: string | Readonly<{ seconds?: string | number; nanos?: number }>,
): number
export declare function unwrapMapsMcpToolResult(input: unknown): Record<string, unknown>
export declare function projectMapsPlaceView(
  placeView: unknown,
  options?: {
    index?: number | null
    detourSummary?: unknown
    labelForPlace?: (place: Record<string, unknown>, index: number | null) => string | undefined
  },
): ProjectedMapsPlace
export declare function projectSearchPlacesResponse(
  payload: unknown,
  options?: { labelForPlace?: (place: Record<string, unknown>, index: number | null) => string | undefined },
): ProjectedPlacesResponse
export declare function projectSearchAlongRouteResponse(
  payload: unknown,
  options?: { labelForPlace?: (place: Record<string, unknown>, index: number | null) => string | undefined },
): ProjectedPlacesResponse
export declare function projectComputeRoutesResponse(
  payload: unknown,
  options?: { travelMode?: string },
): ProjectedRoutesResponse
export declare function projectLookupWeatherResponse(
  payload: unknown,
  options?: { id?: string; label?: string },
): ProjectedWeatherResponse
export declare function projectResolveNamesResponse(payload: unknown): ProjectedResolutionResponse
export declare function projectResolveMapsUrlsResponse(payload: unknown): ProjectedResolutionResponse
export type MapsDirectoryPaletteRole =
  | 'water'
  | 'land'
  | 'area'
  | 'area-muted'
  | 'boundary'
  | 'label'
  | 'halo'
  | 'route'

export interface MapsDirectoryPack {
  land: object
  areas: object
  route?: object
  labelProperty?: string
  groupProperty?: string
  groupFills?: Record<string, MapsDirectoryPaletteRole>
}

export declare function toMapsSvgScene(options: {
  label: string
  placesProjection?: ProjectedPlacesResponse | null
  alongRouteProjection?: ProjectedPlacesResponse | null
  routesProjection?: ProjectedRoutesResponse | null
  weatherProjection?: ProjectedWeatherResponse | null
  namesProjection?: ProjectedResolutionResponse | null
  urlsProjection?: ProjectedResolutionResponse | null
  viewId?: string
  allowGoogleBasemap?: boolean
}): Readonly<{
  label: string
  places: readonly Readonly<{ id: string; label: string; point: LngLatTuple }>[]
  lines: readonly (readonly LngLatTuple[])[]
  bounds: GeographicBounds | null
  attributions: readonly GoogleMapsAttribution[]
  creditText: string
  walkingBetaWarning: string | null
  resolvedPlaceIds: readonly string[]
  saveToMapsUrls: readonly string[]
}>
export declare function toMapsDirectoryPack(options: {
  land: object
  areas: object
  routesProjection?: ProjectedRoutesResponse | null
  placesProjection?: ProjectedPlacesResponse | null
  alongRouteProjection?: ProjectedPlacesResponse | null
  weatherProjection?: ProjectedWeatherResponse | null
  namesProjection?: ProjectedResolutionResponse | null
  urlsProjection?: ProjectedResolutionResponse | null
  labelProperty?: string
  groupProperty?: string
  groupFills?: Record<string, MapsDirectoryPaletteRole>
  viewId?: string
  allowGoogleBasemap?: boolean
}): Readonly<{
  pack: Readonly<MapsDirectoryPack>
  placesFeatureCollection: Readonly<{
    type: 'FeatureCollection'
    attribution: string
    features: readonly object[]
  }>
  bounds: GeographicBounds | null
  attributions: readonly GoogleMapsAttribution[]
  creditText: string
  walkingBetaWarning: string | null
  resolvedPlaceIds: readonly string[]
  saveToMapsUrls: readonly string[]
}>
