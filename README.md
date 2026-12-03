# agentic-geo

Portable longitude normalization, shortest wrapped spans and unwrapping. MIT.
Zero production dependencies; no network, model, renderer or host globals.

`sphericalDistanceMeters(from, to, radiusMeters)` in `agentic-geo/core` measures the shortest
surface distance on a sphere. Both points are [longitude, latitude] in degrees within
[-180, 180] and [-90, 90]. Supply a finite positive radius in metres. The result is unrounded.
Callers own the sphere model, display precision and route evidence. Invalid points or radius,
or a distance outside the finite numeric range, throw.

```js
import { deriveRegionalPoiLongitudeSpan } from 'agentic-geo/core';
deriveRegionalPoiLongitudeSpan([179, -179]);
// { center: -180, east: 181, spanDegrees: 2, west: 179 }
```

`geographicBounds(points)` fits a nonempty iterable of longitude/latitude pairs to the shortest
wrapped interval. It returns frozen southwest and northeast corners in degrees. East may exceed
180° across the dateline. Longitudes may be wrapped, latitudes must be within ±90°, and both
must be finite. A single point produces coincident corners. The renderer owns padding and zoom.

The initial API retains native symbol names and behavior. It computes longitude
math; consumers retain validation, provenance, precision, storage and publication
rules. Consumers must choose their own input bounds. Existing callers are not
silently capped. Map rendering remains in its current product owner.

Geo remains headless: it owns no page, DOM, renderer, selection selector, or
annotation-target audit, and it has no Design System runtime dependency. A product
that renders Geo results owns visible semantic target names and calls the shared
`agentic-design-system` annotation assertion from its browser release check. Do not
add annotation markup to this longitude package.

Run `npm run check`. Both consumers run the same exported compatibility cases at
`agentic-geo/testing/longitude-cases` against their own installed `core` export.
Use exact immutable source pins and commit lockfiles; no sibling source imports.

The owner approved MIT, repository enrollment and both direct caller contracts
on 2026-11-16. Source integration and consumer adoption have separate receipts.
See [source contract](docs/source-contract.md).

Use the pinned Agentic OS setup, START, ADLC and RELEASE workflows. There is no
application deployment in this repository. CI uses public standard Linux runners
without paid runners, caches or artifact storage. Product deployment authority
remains with each consumer. Rollback restores the captured predecessor source
and lockfile through its protected consumer workflow; no data schema is changed.
