export type DirectoryBoundaryLevel = 0 | 1 | 2 | 3;
export interface DirectoryBoundary {
  id: string;
  country: string;
  level: DirectoryBoundaryLevel;
  name: string;
  parent: string;
  feature: object;
}
export declare function directoryBoundaryLevel(zoom: number): DirectoryBoundaryLevel;
export declare function createDirectoryBoundaryPicker(options: {
  countries: object; malaysiaStates: object; singaporeAreas: object;
  loadDistricts: (state: string) => Promise<object>;
  loadConstituencies?: (state: string) => Promise<object>;
}): {
  at(point: readonly [number, number], level: DirectoryBoundaryLevel): Promise<DirectoryBoundary | null>;
  find(country: string, level: DirectoryBoundaryLevel, name?: string, parent?: string): Promise<DirectoryBoundary | null>;
};
