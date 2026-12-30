# Singapore planning areas

This pack contains 55 indicative areas from Singapore’s Master Plan 2019. `agentic-geo` maintains this derivative. The Urban Redevelopment Authority maintains the original. [Its description](../../manifests/sg-planning-areas.json) records the source, licence, credit, dates, and the checksums of the source file and the shipped file. A feature’s `updated` date records the pack’s source access date. Coordinates use WGS84 longitude, latitude. Each feature ID identifies a planning area and survives changes to its display name or geometry.

Its predecessor was `data/planning-areas.geojson` in [`msme-launch`](https://github.com/huijoohwee/msme-launch) at commit `5a208c05db8888c79b02dab5b76069e9598c9b1e`, SHA-256 `bb9d1ff0e58328c286bf0525415463d401f618ed2f6d1451736171f999eaa538`.

Contains information from Master Plan 2019 Planning Area Boundary (No Sea), accessed on 3 December 2026 from the Urban Redevelopment Authority and made available under the Singapore Open Data Licence. Include a visible attribution with any distributed app or map that uses the pack. [Source dataset](https://data.gov.sg/datasets/d_4765db0e87b9c86336792efe8a1f7a66/view) · [Singapore Open Data Licence](https://data.gov.sg/open-data-licence)

## Use offline

- Pin an exact `agentic-geo` Git revision and extract `data/sg/planning-areas/planning-areas.geojson` and `data/manifests/sg-planning-areas.json` at build time. Check the pack against the SHA-256 in that description and bundle the pack with the map or directory when needed. The `agentic-geo` runtime package can be used independently of the data pack.
- In Agentic Graph's local POI directory, choose the GeoJSON file and use the source, licence and credit from the description. Review the public fields and approve coarse region polygons. Graph retains the feature IDs and provides its own styling and relationships.
- For an Agentic Base table or linked view, derive rows with `id`, `name` and `region` from each feature’s `id` and `properties`. Store relationships using the ID, for example `sg-planning-area:bedok`. Keep business listing IDs and consent with the listing owner.

Refresh through the Geo repository. Carry forward existing feature IDs, adjust `SG_PLANNING_AREA_METADATA` in `src/boundaries.mjs` with the data, run `node scripts/build-data-manifests.mjs`, and verify the pack before bumping a consumer pin. A consumer can roll back by restoring its previous exact pin and rebuilding its offline assets.
