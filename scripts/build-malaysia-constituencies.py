"""Adapt the pinned DOSM DUN snapshot into local, state-scoped display packs.

Run with uv run --with shapely==2.1.2 python scripts/build-malaysia-constituencies.py SOURCE
SOURCE is the separately obtained electoral_1_dun.geojson at the documented revision.
No network access is performed. The unmodified source is never bundled.
"""
import hashlib
import json
import runpy
import sys
from pathlib import Path

from shapely import unary_union
from shapely.geometry import mapping, shape

ROOT = Path(__file__).resolve().parents[1]
SOURCE_SHA256 = "692bdccedcc31f1abe84c0f47c8bb53434034fd20edf9a74aac87a9dc4631c38"
GRID = 0.0000001
TOLERANCE = 0.001
helpers = runpy.run_path(str(ROOT / "scripts/build-malaysia-boundaries.py"))
read, source, partition = (helpers[key] for key in ("read", "source", "partition"))
write, feature, interior_lines, unique_lines = (
    helpers[key] for key in ("write", "feature", "interior_lines", "unique_lines"))


def main(path):
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != SOURCE_SHA256:
        raise ValueError("Unexpected DOSM DUN source checksum")
    records = json.loads(raw)["features"]
    states = read(ROOT / "data/my/administrative/states.json")["features"]
    coast = source(read(ROOT / "data/land/malaysia.json"))
    existing = unary_union([coast.boundary, shape(read(ROOT / "data/my/boundaries/states.json")["geometry"])],
                           grid_size=GRID)
    for state in sorted(states, key=lambda f: f["properties"]["name"]):
        name = state["properties"]["name"]
        items = sorted((f for f in records if f["properties"]["state"] == name),
                       key=lambda f: f["properties"]["code_dun"])
        if not items:
            continue  # Federal territories have no state assembly constituencies.
        extent = source(state)
        shapes = [source(f).simplify(TOLERANCE, preserve_topology=True).intersection(extent) for f in items]
        areas = partition(shapes, extent)
        slug = name.lower().replace(" ", "-")
        features = []
        for item, area in zip(items, areas):
            if area.is_empty:
                raise ValueError(f"Empty constituency: {item['properties']['dun']}")
            point = area.representative_point()
            props = {"name": item["properties"]["dun"], "state": name,
                     "point": [round(point.x, 6), round(point.y, 6)]}
            features.append({"type": "Feature", "properties": props, "geometry": mapping(area)})
        lines = unique_lines(interior_lines(areas, extent), existing)
        # Keep each independently loadable browser chunk below the asset budget.
        groups = [features[:len(features)//2], features[len(features)//2:]] if name == "Sarawak" else [features]
        for index, group in enumerate(groups):
            suffix = f"-{index + 1}" if len(groups) > 1 else ""
            write(ROOT / "data/my/constituencies" / (slug + suffix + ".json"),
                  {"type": "FeatureCollection", "features": group})
        write(ROOT / "data/my/constituency-boundaries" / (slug + ".json"),
              feature(lines, {"level": 3, "state": name}))
        print(name, len(features))


if __name__ == "__main__":
    main(sys.argv[1])
