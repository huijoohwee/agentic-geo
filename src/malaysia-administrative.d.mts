export interface MalaysiaAdministrativeFeature {
  type: 'Feature';
  properties: {name: string; state?: string};
  geometry: {type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][]};
}
export interface MalaysiaAdministrativeCollection {
  type: 'FeatureCollection';
  features: MalaysiaAdministrativeFeature[];
}
export declare function loadMalaysiaStates(): Promise<MalaysiaAdministrativeCollection>;
export declare function loadMalaysiaDistricts(state: string): Promise<MalaysiaAdministrativeCollection>;
