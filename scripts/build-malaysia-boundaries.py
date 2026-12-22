"""Build local, non-overlapping display boundaries from the adapted Malaysia pack.

Run with Python 3 and shapely==2.1.2. No network or source data is accessed.
"""
import json
from pathlib import Path

from shapely import STRtree, difference, line_merge, make_valid, set_precision, unary_union
from shapely.geometry import mapping, shape
from shapely.ops import polygonize

ROOT = Path(__file__).resolve().parents[1]
ADMIN = ROOT / "data/my/administrative"
OUTPUT = ROOT / "data/my/boundaries"
OUTPUT_GRID = 0.0000001


def read(path):
    return json.loads(path.read_text())


def parts(geometry, kinds):
    if geometry.geom_type in kinds:
        yield geometry
    elif hasattr(geometry, "geoms"):
        for part in geometry.geoms:
            yield from parts(part, kinds)


def polygonal(geometry):
    return unary_union(list(parts(make_valid(geometry), {"Polygon"})))


def source(feature):
    return polygonal(shape(feature["geometry"]))


def partition(geometries, extent):
    """Assign each noded face to one source, resolving overlaps and small gaps."""
    clipped = [polygonal(g.intersection(extent)) for g in geometries]
    tree = STRtree(clipped)
    edges = unary_union([extent.boundary, *(g.boundary for g in clipped if not g.is_empty)])
    groups = [[] for _ in clipped]
    for face in polygonize(edges):
        point = face.representative_point()
        if not extent.covers(point):
            continue
        candidates = list(tree.query(point, predicate="covered_by"))
        if candidates:
            owner = min(candidates)
        else:
            owner = int(tree.nearest(point))
        groups[owner].append(face)
    result = [unary_union(group) for group in groups]
    difference = unary_union(result).symmetric_difference(extent).area
    if difference > max(0.0001, extent.area * 0.0001):
        raise ValueError(f"Partition coverage differs by {difference}")
    return result


def interior_lines(polygons, extent):
    edges = unary_union([g.boundary for g in polygons if not g.is_empty])
    return edges.difference(extent.boundary)


def unique_lines(lines, existing):
    # Snap only the output linework, then remove all previously drawn edges.
    lines = set_precision(lines, OUTPUT_GRID)
    return line_merge(difference(lines, existing, grid_size=OUTPUT_GRID))


def rounded(value):
    if isinstance(value, float):
        return round(value, 8)
    if isinstance(value, (list, tuple)):
        return [rounded(item) for item in value]
    if isinstance(value, dict):
        return {key: rounded(item) for key, item in value.items()}
    return value


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(rounded(value), separators=(",", ":")) + "\n")


def clean_path(path):
    result = []
    for point in path:
        point = rounded(point)
        if not result or result[-1] != point:
            result.append(point)
    return result


def feature(geometry, properties):
    data = rounded(mapping(geometry))
    if geometry.is_empty:
        data = {"type": "MultiLineString", "coordinates": []}
    if data["type"] == "MultiLineString":
        data["coordinates"] = [path for raw in data["coordinates"] if len(path := clean_path(raw)) > 1]
    elif data["type"] == "LineString":
        data["coordinates"] = clean_path(data["coordinates"])
    return {"type": "Feature", "properties": properties, "geometry": data}


def main():
    features = sorted(read(ADMIN / "states.json")["features"], key=lambda f: f["properties"]["name"])
    originals = [source(f) for f in features]
    land = unary_union(originals)
    states = partition(originals, land)
    land_output = set_precision(land, OUTPUT_GRID)
    write(ROOT / "data/land/malaysia.json", feature(land_output, {"name": "Malaysia", "accuracy": "generalized"}))
    coast = land_output.boundary
    state_lines = unique_lines(interior_lines(states, land), coast)
    write(OUTPUT / "states.json", feature(state_lines, {"level": 1}))
    existing = unary_union([coast, state_lines], grid_size=OUTPUT_GRID)
    for feature_data, state in zip(features, states):
        name = feature_data["properties"]["name"]
        slug = name.lower().replace(" ", "-")
        districts = read(ADMIN / "districts" / (slug + ".json"))["features"]
        districts.sort(key=lambda f: f["properties"]["name"])
        areas = partition([source(f) for f in districts], state)
        district_lines = unique_lines(interior_lines(areas, state), existing)
        write(OUTPUT / "districts" / (slug + ".json"), feature(district_lines, {"level": 2, "state": name}))
        existing = unary_union([existing, district_lines], grid_size=OUTPUT_GRID)
        print(name, len(districts))


if __name__ == "__main__":
    main()
