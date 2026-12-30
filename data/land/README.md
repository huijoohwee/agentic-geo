# Offline directory land

Singapore land is the Natural Earth 1:10m country with ISO numeric ID 702. World land uses the Natural Earth 1:110m land geometry rounded to four decimal places. Both are public domain and come from world-atlas 2.0.2, decoded with topojson-client 3.1.0. [Natural Earth](https://www.naturalearthdata.com/) · [world-atlas](https://github.com/topojson/world-atlas)

Map consumers load the Singapore land pack and the 55 planning areas together, then pass the same pack and Design System palette to `directoryStyle` or `directorySvgLayers`. For worldwide scenes, the world pack contains land and an empty district collection. All three data files are optional package exports. The planning areas' credit and licence are in [their description](../manifests/sg-planning-areas.json).

Malaysia land is derived from the checked-in adapted state polygons. Its
coastline shares the same source as the administrative display linework.
Attribution, limitations and the local rebuild command are in
[Malaysia administrative geography](../../docs/malaysia-administrative.md).
