# Singapore rail stations

This pack contains 187 MRT and LRT stations and 12 ordered routes in the `transit-stops/v1` format. Each point is the average of a station's exit coordinates in the Land Transport Authority's MRT Station Exit dataset, so it marks the station's middle rather than an entrance. Coordinates use WGS84 longitude, latitude. A feature's ID is one of its station codes, and `codes` lists them all.

Contains information from [LTA MRT Station Exit](https://data.gov.sg/datasets/d_b39d3a0871985372d7e1637193335da5/view), dated 29 December 2026, accessed on 31 December 2026 and made available under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence). Route order follows the [LTA train map](https://www.lta.gov.sg/content/ltagov/en/map/train.html). Include a visible attribution with any distributed app or map that uses the pack.

## Known gap

The snapshot is dated 29 December 2026. It includes Bedok South, Sungei Bedok and Xilin, which opened on 26 December with the [Thomson-East Coast and Downtown line extension](https://www.lta.gov.sg/content/ltagov/en/newsroom/2026/11/news-releases/tel5-dtl3e-passenger-service-26-dec-2026.html). It leaves out stations that were not open then. LTA's file already lists Marina South, which has not opened, and the manifest counts its 4 withheld exits. The pack is a model of the network. It holds no timetable and does not show whether a service is running.

## Refresh

1. Agentic Gateway's `open-data-sg-network` connector turns a reviewed exit file into stations and routes. Review departures, station codes, order, digest, dates and exclusions there first.
2. Publish the result as a new `agentic-data` edition with its `scripts/refresh-sg-rail.mjs`.
3. Update the edition and digest in `scripts/build-sg-rail.mjs` and run it with `--dataset=<edition file>`. Add `--check` to confirm that the files here match that edition.

The script copies the stations, routes and LTA credit. Venues, stall records and walking links stay in `agentic-data`.
