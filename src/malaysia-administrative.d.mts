export interface MalaysiaAdministrativeFeature {
  type: 'Feature';
  properties: {name: string; state?: string; point?: [number, number]};
  geometry: {type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][]};
}
export interface MalaysiaAdministrativeCollection {
  type: 'FeatureCollection';
  features: MalaysiaAdministrativeFeature[];
}
export declare function loadMalaysiaStates(): Promise<MalaysiaAdministrativeCollection>;
export declare function loadMalaysiaDistricts(state: string): Promise<MalaysiaAdministrativeCollection>;

export interface MalaysiaBoundaryFeature {
  type: 'Feature';
  properties: {level: 1 | 2; state?: string};
  geometry: {type: 'LineString' | 'MultiLineString'; coordinates: number[][] | number[][][]};
}
export declare function loadMalaysiaStateBoundary(): Promise<MalaysiaBoundaryFeature>;
export declare function loadMalaysiaDistrictBoundary(state: string): Promise<MalaysiaBoundaryFeature>;

/** DUN electoral constituencies. Federal territories return an empty collection. */
export declare function loadMalaysiaConstituencies(state: string): Promise<MalaysiaAdministrativeCollection>;
export declare function loadMalaysiaConstituencyBoundary(state: string): Promise<{
  type: 'Feature'; properties: {level: 3; state: string};
  geometry: {type: 'LineString' | 'MultiLineString'; coordinates: number[][] | number[][][]};
}>;
