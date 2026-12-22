# Malaysia administrative geography

The local map pack contains a country outline in `data/land/malaysia.json`,
state and territory boundaries in `data/my/administrative/states.json`, and
one district collection per state or territory. The public
`agentic-geo/malaysia-administrative` API loads district collections on demand.
The explorer's manually curated navigation points are checked against the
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

The pack makes no external requests. It has no official endorsement and is
unsuitable for surveying, legal or cadastral decisions. Administrative coverage
follows the referenced snapshot and can change over time.
