# Source contract — AGENTIC-GEO-001 implementation candidate

Owner selected MIT on 2026-11-16 in the implementation chat. Native algorithm:
`agentic-graph@675d0ad10eea5d57fe101c1fb5d4318a804a7ff5`,
`grph-shared/src/geospatial/regionalPoiGeometry.ts`, lines 21–87.
Type annotations are removed in the portable JavaScript module; expressions,
branch order, tie selection, immutable result and errors remain native.
Frozen source SHA-256: `62e4d8982cebee5eedd869ca12a333380a488ecf01e0a8f804db02be9aeff528`.
The 3,038 local comparisons pass, including matching errors and no input mutation.
The owner approved extraction under MIT; no unrelated Graph code is moved.

Direct caller contracts accepted by the owner on 2026-11-16:

1. Graph's polygon projection and current map views import `agentic-geo/core`
   directly. Their existing acceptance limits, policies, data and async guards
   remain product-owned. Remove the old three function implementations and their
   convenience reexports once every known caller has migrated; no permanent shim.
2. Commerce's private listing editor offers an explicit on-device longitude-span
   preview for operator-supplied listing-region bounds (1–1,024 finite longitude
   values). Empty/malformed/oversized input has an accessible diagnostic. Preview
   values are transient, cleared on draft switch, and excluded from existing
   listing records, backups, launch packs and agent snapshots. No geocoder,
   location permission, address lookup, provider, storage schema or renderer.

Both direct callers run the package-owned cases against the exact installed
source pin. Commerce owns the bounded text adapter and presentation; Graph's
existing unbounded native signature is preserved. All other geometry remains
Graph-owned. Design controls stay with the existing design system; no new UI
framework, Base engine, Canvas facade or invocation server is introduced.

Annotation and hit-testing belong to the rendered product surface. Graph and
Commerce may mark their own visible semantic UI targets and run the one shared
Design System assertion; `agentic-geo` itself stays DOM-free and does not define
or depend on a target selector.

Owner-approved repository enrollment: `github.com/huijoohwee/agentic-geo`, public,
MIT, `main`, required `Integration Gate`, pull-request protected squash integration,
consumer runtime/release authority, retained refs and explicit clean-worktree
cleanup. Reuse the current Graph/Commerce profile contract and pinned Agentic OS
lifecycle rather than implementing a publisher. There is no application
deployment. Enrollment and provider readback passed on 2026-11-16. Core source
integration, distribution and consumer adoption require their own exact receipts.

Rollback restores each captured predecessor pin and native source through the
consumer's protected workflow. Commerce has no persisted-data migration. Keep
the predecessor source and exact package tarball recoverable. Renderer phases,
real-money pilot, clean integrator timing and shared-fix economics remain open.

## Street routing boundary

`agentic-geo/routing` is an independent implementation of published shortest-path
methods. It copies no third-party source and adds no dependency or service. Package
tests compare random networks with a brute-force reference written for the tests.
All fixtures are synthetic.

The caller supplies the network and owns its rights. The engine validates structure
and carries credit into each result. It does not establish licence, freshness or
physical access. An `agentic-data` edition of a network needs the source digest,
source date, bounds, attribution, licence, exclusion counts and content digest in its
manifest.

## Google Maps Experience MCP projection boundary

`agentic-geo/maps-mcp` and E5 (`1e5`) polylines in `agentic-geo/routes` extend the
portable geometry surface without modifying `src/core.mjs` or adding runtime
dependencies, DOM access or network transport. Google `{ latitude, longitude }`
and `{ low, high }` viewports project into frozen `[longitude, latitude]` tuples
and dateline-aware `geographicBounds`, preserving exact `Google Maps` attribution,
`translate: 'no'`, `googleMapsLinks`, `saveToMapsUrl` and `WALK` beta warnings
while stripping ephemeral `contentToken` and `retrievalToken` values from GeoJSON
output. Hosted MCP transport, credentials and `$0` hard-cap reservations remain
with `agentic-gateway` and each product host.
