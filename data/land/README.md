# Offline directory land

Singapore land is the Natural Earth 1:10m country with ISO numeric ID 702. World land uses the Natural Earth 1:110m land geometry rounded to four decimal places. Both are public domain and come from world-atlas 2.0.2, decoded with topojson-client 3.1.0. [Natural Earth](https://www.naturalearthdata.com/) · [world-atlas](https://github.com/topojson/world-atlas)

Map consumers load the Singapore land pack and the 55 planning areas together, then pass the same pack and Design System palette to `directoryStyle` or `directorySvgLayers`. For worldwide scenes, the world pack contains land and an empty district collection. All three data files are optional package exports. Singapore planning-area credit and licence accompany the boundaries in [the source manifest](../sg/planning-areas/manifest.json).

Malaysia land is an original, native schematic drawn for offline navigation.
It generalizes the peninsula and East Malaysia and includes a few island shapes.
It is not an authoritative coastline or administrative boundary. Its source is
the checked-in malaysia.json itself and it requires no external data fetch.
