# Malaysia administrative geography

The local map pack contains a country outline in `data/land/malaysia.json`,
shared state borders in `data/my/boundaries/states.json` and one internal
district line pack per state in `data/my/boundaries/districts`.
State and territory boundaries for navigation are in `data/my/administrative/states.json`, and
one district collection per state or territory. The public
`agentic-geo/malaysia-administrative` API loads district collections on demand.
Use the country outline for land and coastline, then draw the state and district
line packs once each. The line packs omit borders already drawn at a higher
level. The public API exposes `loadMalaysiaStateBoundary` and
`loadMalaysiaDistrictBoundary` for these display lines. Original polygon packs
remain available for navigation and bounds. The explorer's manually curated
navigation points are checked against the
corresponding local boundaries.

## Reference and attribution

Contains information from the Department of Statistics Malaysia (DOSM)
[geodata catalogue](https://github.com/dosm-malaysia/data-open/tree/21a78e98efd4cd9b022a27a1bf67d167076b7591/datasets/geodata)
under the [DOSM Open Data License](https://github.com/dosm-malaysia/data-open/blob/21a78e98efd4cd9b022a27a1bf67d167076b7591/LICENSE.md).
The reference revision is `21a78e98efd4cd9b022a27a1bf67d167076b7591`.
This pack is an adapted, generalized representation of the country, state and
district geography. The source files and source record schema are not bundled.
The authoring process repaired invalid polygon parts, generalized boundaries
and rounded coordinates to 0.001 degrees. Country tolerance was 0.004 degrees
and state and district tolerance was 0.002 degrees. The resulting geometry
may differ from the source at fine scales and where source levels disagree.

## Rebuilding display geometry

Run `uv run --with shapely==2.1.2 python scripts/build-malaysia-boundaries.py`
from the repository root. The generator uses only the checked-in adapted
polygons. It partitions overlapping faces, assigns gaps within the extent,
and removes previously drawn linework at each level. The country coastline is
derived from the state polygons. Output coordinates are snapped to a
0.0000001-degree grid. Shapely is a build-time tool and is absent from the
runtime package.

The pack makes no external requests. It has no official endorsement and is
unsuitable for surveying, legal or cadastral decisions. Administrative coverage
follows the referenced snapshot and can change over time.

## Matching source labels

`agentic-geo/malaysia-areas` resolves names and spellings to one ID. A matching name does not mean a matching boundary,
because many datasets use older districts. To place a record in a current district, look up its coordinates:

```js
import { createBoundaryIndex } from 'agentic-geo/boundaries'
import { loadMalaysiaDistricts } from 'agentic-geo/malaysia-administrative'
import { malaysiaDistrict } from 'agentic-geo/malaysia-areas'
const perak = createBoundaryIndex(await loadMalaysiaDistricts('Perak'))
malaysiaDistrict(perak.lookupPoint([101.153, 4.308]).name).id // 'my-district:kampar'
```

Two cases in the Humanitarian OpenStreetMap Team extract dated 1 December 2026 show why:

- Its state codes have no hyphen and follow another order. Its `MY04` is Kuala Lumpur, while ISO's `MY-04` is Melaka.
  `malaysiaState` refuses the form without a hyphen.
- It labels places in Selama as Kampar, and places in Kampar as Kinta. Its district codes are therefore not listed here.

## Interactive directory boundaries

The `agentic-geo/directory-boundaries` picker uses the local land, state and
district polygons for hit testing and highlighting. Singapore uses its planning
regions at level 1 and planning areas at level 2. Malaysia uses states and
territories at level 1 and districts at level 2. District packs load on demand.
The directory chooses the level by zoom and can select a named boundary directly.
The shared directory style and SVG projection support the same highlight in
both renderers. These indicative geometries retain the source limitations above.

## State assembly constituencies

The optional directory level 3 displays Malaysia's Dewan Undangan Negeri (DUN)
electoral constituencies. DUN boundaries can cross administrative districts.
They are indexed by state, independently of level 2. Federal territories have
no DUN constituencies. Singapore remains at planning-area level 2.

Contains information from the Department of Statistics Malaysia (DOSM)
[electoral_1_dun.geojson](https://github.com/dosm-malaysia/data-open/blob/21a78e98efd4cd9b022a27a1bf67d167076b7591/datasets/geodata/electoral_1_dun.geojson)
under the [DOSM Open Data License](https://github.com/dosm-malaysia/data-open/blob/21a78e98efd4cd9b022a27a1bf67d167076b7591/LICENSE.md).
The pinned source SHA-256 is
`692bdccedcc31f1abe84c0f47c8bb53434034fd20edf9a74aac87a9dc4631c38`.
The local packs normalize names and navigation points, generalize polygons at
0.001 degrees and partition them within the existing state extent. Interior
line packs remove previously drawn state and coastline edges. Gaps in source
coverage are assigned to the nearest constituency during partitioning.
These are indicative electoral boundaries, unsuitable for legal or survey use.
No official endorsement is implied.

Rebuild with a separately obtained, checksum-verified source file using
`uv run --with shapely==2.1.2 python scripts/build-malaysia-constituencies.py SOURCE`.
The source file is not bundled. The build script and runtime make no requests.

`loadMalaysiaConstituencies(state)` and
`loadMalaysiaConstituencyBoundary(state)` are exported from
`agentic-geo/malaysia-administrative`. Directory picking accepts
`loadConstituencies` and uses level 3 at zoom 10 or greater. Named DUN selections
use the state as parent. The level 3 geometry is an electoral overlay and
does not change administrative district membership.
