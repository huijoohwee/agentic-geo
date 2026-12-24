---
title: "Agentic geo — shared geographic capabilities"
doc_type: "PRD-TAD-ADR-MVP-GTM"
version: "0.5.0"
date: "2026-12-24"
lang: "en-US"
frontmatter_contract: "required"
owner: "Geospatial capability architecture"
continuity_id: "AGENTIC-GEO-001"
prd_revision: "0.5.0"
tad_revision: "0.5.0"
adr_revision: "0.5.0"
mvp_revision: "0.5.0"
gtm_revision: "0.5.0"
local_rung: "undocumented"
delivered_rung: "undocumented"
lane: "authoring"
universal_scope: true
lifecycle_status: "active"
load_policy: "on-demand"
---
# Agentic geo — shared geographic capabilities

This plan owns portable geographic contracts and their adoption boundaries. The
[implementation evidence](prd-tad-adr-mvp-gtm-agentic-geo-evidence.md) retains
historical receipts. [Source contracts](source-contract.md), the package exports
and their tests define behavior. Product owners retain their workflows and data.

**Continuity:** `AGENTIC-GEO-001@0.5.0` joins all five roles. This revision
adds on-device street routing. Revision 0.4.0 moved the plan from Joohwee and
reconciled the earlier coordinate-only scope with the existing package. It grants no release or delivery authority.

## PRD

Integrators need reusable geographic behavior across products. Operators need
consistent place selection and local data handling. Their pain, willingness to
pay and measured time savings remain unvalidated. Existing product adapters and
map views are the baseline.

| Requirement | Observable outcome | Acceptance |
|---|---|---|
| PRD-01 portable geometry | One versioned implementation handles longitude normalization, wrapped spans, bounds and distance | Exact exports pass shared valid, invalid, antimeridian and immutable-input cases in each adopted consumer |
| PRD-02 local POI | Reuse bounded GeoJSON normalization and import with caller-supplied policy | Reject invalid input, bind input/output digests and retain approved fields; product controls approvals and publication |
| PRD-03 geographic views | Reuse the view catalog, injected map constructor, SVG and directory boundary behavior | One active host, explicit activation and visible fallback; preserve feature identity and local style constraints |
| PRD-04 routes and transit | Reuse existing polyline projections and bounded transit indexing | Preserve format, attribution and explicit model versus schedule semantics; no inferred live ETA |
| PRD-05 administrative data | Consume the existing jurisdiction data and boundary picker | Preserve source attribution, indicative geometry limits and lazy data loading |
| PRD-06 street routing | Compute street routes, one-to-many times and reachable streets on the device from a supplied network | Totals match the returned geometry and a brute-force reference; off-network and unreachable stay distinct; every result carries source credit and basis; no request is made |

Journey J1 discovers an export and its version. J2 rehearses it locally against
the shared corpus. J3 pins and verifies the consumer. J4 explicitly opens the
existing map view and selects a feature. J5 verifies a shared fix across
adopters. Unsupported inputs fail visibly; restore the previous exact pin if
compatibility fails. Human action counts and timings remain unmeasured.

## TAD

| Owner / public surface | Responsibility | Boundary |
|---|---|---|
| `agentic-geo/core` | Coordinate math, bounds, distance and existing point utilities | Portable functions; no product state |
| `agentic-geo/local-poi` | Bounded local GeoJSON import and geometry normalization | Caller supplies policy and attestations; 500,000-byte limit |
| `agentic-geo/routes`, `agentic-geo/maps-mcp` | Polyline and Maps payload projections | Transport and provider authority belong to the caller |
| `agentic-geo/views`, `agentic-geo/svg-view` | View catalog, injected map host and SVG projections | Caller supplies rendering resources and owns selection lifecycle |
| `agentic-geo/directory-view`, `agentic-geo/directory-boundaries`, `agentic-geo/boundaries` | Local styles, boundary selection and geometry | Existing data packs carry attribution and limitations |
| `agentic-geo/routing` | Street network validation, snapping, route, matrix and reach | Caller supplies the network and profile; walk and cycle only; up to 100,000 nodes and 200,000 edges |
| `agentic-geo/transit` | Bounded model or scheduled network indexing | Model assumptions stay distinct from supplied schedules |
| Graph and Commerce | Product integration, approval, persistence and release | Consume exact pins; retain product identity, policy and rollback |

```mermaid
flowchart LR
  A[Product input and policy] --> B[Owned geo export]
  B --> C[Product projection and selection]
  C --> D[Explicit local view or export]
  B -->|Invalid input| E[Visible failure]
```

Dependencies run from products to released geographic contracts. Shared geo
keeps host injection explicit. Browser, edge and local execution use the
supported public surface. Offline loaded data, cold reload and offline tiles
require separate proof. Graph owns its `/geo`, `#`, `@` and MCP invocation
bindings. Gateway transport and provider effects remain with their owners.

## ADR

| Decision | Rationale and consequence |
|---|---|
| ADR-01 one portable source | Keep shared geographic algorithms and their compatibility cases in this package. Remove replaced product implementations after verified cutover. |
| ADR-02 product policy stays local | Graph owns directory journeys, graph identity and selection. Commerce owns listing truth and its transient preview. Neither delegates approvals or publication to math helpers. |
| ADR-03 explicit adapters | Inject rendering and provider capabilities. Keep source rights, attribution and exact pins visible. No automatic provider calls or new stores. |
| ADR-04 preserve source meaning | Keep local POI identity and approval rules in the owning caller policy. Coarse regions retain area geometry. No fabricated point or universal merchant schema. |
| ADR-05 bounded recovery | Preserve original inputs and exact predecessor pins. Revert through each consumer's protected workflow; validate persisted-format compatibility. |
| ADR-06 route on the device | Listing pages compare a few places in a small area, so a bounded in-memory search is enough. It keeps the selected place private and works offline. A hosted engine or precomputed shortcuts would add a service, cost or build step. Revisit when a measured query exceeds 200 ms on a target phone, or when driving with turn restrictions is required. |
| ADR-07 keep the basis visible | A street route, a transit model and a straight-line estimate answer different questions. Results name their basis and hosts label it. |

Use MIT only for the package-owned material with its notices. Additional
sources require their own rights review. USD 0 incremental provider spend is
required. Unknown cost or headroom blocks the dependent effect. Runtime
modules and external services are outside this document migration.

## MVP

The original coordinate core was accepted under PD-01 with Graph and Commerce
direct callers. Its source integration and local parity are recorded in the
companion. Later package exports exist in source. Their presence does not
establish acceptance or delivery for every consumer.

| Gate | Status and scope |
|---|---|
| VCC-01 / VCC-02 | Original core direct callers and portable local checks passed for the recorded candidates. Recheck the exact installed pins on change. |
| VCC-03 | Original source cutover and isolated source reversion passed. Applied product rollback remains separately authorized. |
| VCC-04 / VCC-05 | Existing view and POI contracts have owner tests. A new consumer must prove activation, selection, fallback, approval and attribution on its candidate. |
| VCC-06 | Reuse registered product invocation handlers. Any new route needs a real caller and owner admission. |
| VCC-07 / VCC-08 | Human time to value and a real shared-fix cycle remain unmeasured. Record effort including migration, CI and support before claiming savings. |
| VCC-09 | Routing owner tests pass locally on synthetic networks. A run with a licensed extract, on-foot comparison of sample routes, phone timing and consumer adoption are open. |

**Handoff:** use package tests and affected consumer checks on exact source
pins. A source merge, local browser observation and product delivery each need
their own evidence. See the companion for recorded results and limits.

## GTM

The nearest hypothesis is assisted setup of a permitted local places file for
a directory operator. The product owner controls the workflow and any offer.
With consent, observe task completion, help, time and withheld-field
comprehension before testing a manual $1 offer. Record refusal and cash
separately. No demand, revenue, savings or market size is established.
Hosted data, paid services and automatic publication remain unselected.

## Continuity and disposition

| Coverage | Disposition |
|---|---|
| C01, C03–C11, C14, C16 | Addressed through the requirements, decisions and scoped evidence above |
| C02, C12, C15 | Deferred until sourced sizing, financial inputs or an audience decision exist |
| C13 | No funding or spend decision selected |

The former [GeoStack plan](https://github.com/huijoohwee/joohwee/blob/432bab94e4e7645345dc440264e152b53e0c3840/undocumented-draft/prd-tad-adr-mvp-gtm-geostack.md) and [GeoMaps companion](https://github.com/huijoohwee/joohwee/blob/432bab94e4e7645345dc440264e152b53e0c3840/undocumented-draft/prd-tad-adr-mvp-gtm-geomaps.md)
are historical inputs. Graph's Mapping Stack and Local POI Directory plans own
product integration. Their product decisions do not create a second package
contract. The [prior shared plan](https://github.com/huijoohwee/joohwee/blob/432bab94e4e7645345dc440264e152b53e0c3840/undocumented-draft/prd-tad-adr-mvp-gtm-agentic-geo.md) remains available as an immutable
source record.
