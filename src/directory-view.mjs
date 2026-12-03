import { svgGeometry } from './svg-view.mjs'

/** A local data pack supplies inline WGS84 land and region polygons, labels and optional region groups. */
export function directoryStyle({ land, areas, route, labelProperty = 'name', groupProperty, groupFills = {} }, palette) {
  if (!land || !areas || typeof land !== 'object' || typeof areas !== 'object')
    throw new TypeError('A directory requires local land and area geometry')
  const groups = Object.entries(groupFills)
  const fill = groupProperty && groups.length ? ['match', ['get', groupProperty],
    ...groups.flatMap(([value, role]) => {
      if (!Object.hasOwn(palette, role)) throw new TypeError('Unknown region color role: ' + role)
      return [value, palette[role]]
    }), palette.area] : palette.area
  return { version: 8, sources: {
    land: { type: 'geojson', data: land }, areas: { type: 'geojson', data: areas },
    ...(route && { 'directory-route': { type: 'geojson', data: route }}),
  }, layers: [
    { id: 'sea', type: 'background', paint: { 'background-color': palette.water } },
    { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': palette.land } },
    { id: 'coast', type: 'line', source: 'land', paint: { 'line-color': palette.boundary, 'line-width': 1 } },
    { id: 'district-fill', type: 'fill', source: 'areas', paint: { 'fill-color': fill } },
    { id: 'district-border', type: 'line', source: 'areas', paint: { 'line-color': palette.boundary, 'line-width': 0.8, 'line-opacity': 0.65 } },
    ...(route ? [{ id: 'directory-route', type: 'line', source: 'directory-route',
      layout: { 'line-join':'round', 'line-cap':'round' }, paint: { 'line-color':palette.route ?? palette.label, 'line-width':4 } }] : []),
    { id: 'district-label', type: 'symbol', source: 'areas', minzoom: 10,
      layout: { 'text-field': ['get', labelProperty], 'text-font': ['sans-serif'], 'text-size': 12, 'text-padding': 7 },
      paint: { 'text-color': palette.label, 'text-halo-color': palette.halo, 'text-halo-width': 1.5 } },
  ] }
}

/** Repaint the current map without reloading data or invalidating the camera and markers. */
export function applyDirectoryPalette(map, pack, palette) {
  for (const layer of directoryStyle(pack, palette).layers) {
    for (const [key, value] of Object.entries(layer.paint)) map.setPaintProperty(layer.id, key, value)
  }
}

/** Prepare the same land and districts for the directory's non-WebGL renderer. */
export function directorySvgLayers(pack, palette) {
  const features = source => source.type === 'FeatureCollection' ? source.features : [source]
  const layer = (feature, color) => ({
    polygons: svgGeometry(feature.geometry ?? feature).polygons, fit: false,
    fill: color, stroke: palette.boundary, strokeWidth: 0.8,
  })
  return [
    ...features(pack.land).map(feature => layer(feature, palette.land)),
    ...features(pack.areas).map(feature => {
      const group = feature.properties?.[pack.groupProperty]
      return layer(feature, palette[pack.groupFills?.[group] ?? 'area'])
    }),
  ]
}
