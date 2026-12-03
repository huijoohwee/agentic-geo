# Singapore planning areas

This pack contains 55 indicative areas from Singapore’s Master Plan 2019. `agentic-geo` maintains this derivative. The Urban Redevelopment Authority maintains the original. The manifest records review and access date, source revision, attribution, and the checksum of the shipped bytes. A feature’s `updated` date records the pack’s source access date. Coordinates use WGS84 longitude, latitude. Each feature ID identifies a planning area and survives changes to its display name or geometry.

Contains information from Master Plan 2019 Planning Area Boundary (No Sea), accessed on 3 December 2026 from the Urban Redevelopment Authority and made available under the Singapore Open Data Licence. Include a visible attribution with any distributed app or map that uses the pack. [Source dataset](https://data.gov.sg/datasets/d_4765db0e87b9c86336792efe8a1f7a66/view) · [Singapore Open Data Licence](https://data.gov.sg/open-data-licence)

## Use offline

- Pin an exact `agentic-geo` Git revision and extract `data/sg/planning-areas/planning-areas.geojson` and its `manifest.json` at build time. Check the manifest SHA-256 and bundle the pack with the map or directory when needed. The `agentic-geo` runtime package can be used independently of the data pack.
- In Agentic Graph's local POI directory, choose the GeoJSON file and use the publisher, licence and attribution from the manifest. Review the public fields and approve coarse region polygons. Graph retains the feature IDs and provides its own styling and relationships.
- For an Agentic Base table or linked view, derive rows with `id`, `name` and `region` from each feature’s `id` and `properties`. Store relationships using the ID, for example `sg-planning-area:bedok`. Keep business listing IDs and consent with the listing owner.

Refresh through the Geo repository. Carry forward existing feature IDs, adjust the source metadata and checksum with the data, and verify the pack before bumping a consumer pin. A consumer can roll back by restoring its previous exact pin and rebuilding its offline assets.
