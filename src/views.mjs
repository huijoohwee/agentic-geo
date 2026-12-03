// Public view IDs preserve persisted Graph modes. GrabMaps is a provider preset of 2D Modern.
const classic = 'https://demotiles.maplibre.org/style.json'
const modern = 'https://tiles.openfreemap.org/styles/liberty'
const globe = 'https://demotiles.maplibre.org/globe.json'
export const grabMapsHost = 'maps.grab.com'
const grab = 'https://' + grabMapsHost + '/api/style.json?theme=light'

function view(id, label, kind, mode, projection, styleUrl, accessibleLabel) {
  return Object.freeze({ id, label, kind, mode, projection, styleUrl, accessibleLabel })
}

export const geoViews = Object.freeze([
  view('2d-svg', 'SVG fallback', 'Static', '2d-svg', null, null, '2D (SVG, fallback) No runtime'),
  view('grabmaps', 'GrabMaps', 'Preset', '2d-modern', 'mercator', grab, 'GrabMaps 2D modern preset'),
  view('2d', '2D Classic', 'Tiles', '2d', 'mercator', classic, '2D (MapLibre, Classic) Demo tiles'),
  view('2d-modern', '2D Modern', 'Style', '2d-modern', 'mercator', modern, '2D (MapLibre, Modern) Liberty style'),
  view('3d', '3D Classic', 'Globe', '3d', 'globe', globe, '3D (MapLibre, Classic) Globe style'),
  view('3d-modern', '3D Modern', 'Style', '3d-modern', 'globe', modern, '3D (MapLibre, Modern) Liberty style'),
  view('offline-directory', 'Offline directory', 'Local data', 'offline-directory', 'mercator', null, 'Offline 2D directory'),
])

export function geoView(id) {
  const entry = geoViews.find(item => item.id === id)
  if (!entry) throw new RangeError('Unknown geographic view: ' + id)
  return entry
}

/** Configure an injected MapLibre constructor. The caller explicitly supplies approved style data or URL.
 * GrabMaps callers supply their configured provider adapter; this module does not acquire credentials.
 */
export function openMapLibreView(id, createMap, options, { allowProvider = false } = {}) {
  const view = geoView(id)
  if (!view.projection) throw new TypeError('Use the SVG renderer for this view')
  if (id === 'grabmaps' && !allowProvider) throw new TypeError('GrabMaps requires an explicitly enabled provider adapter')
  if (!options?.container || !options.style) throw new TypeError('A container and a style are required')
  if (id === 'offline-directory') assertLocalStyle(options.style)
  const map = createMap(options)
  const project = () => map.setProjection({ type: view.projection })
  map.on('style.load', project)
  return map
}

function assertLocalStyle(style) {
  if (!style || typeof style !== 'object' || style.version !== 8 || !style.sources || !Array.isArray(style.layers)
      || style.glyphs || style.sprite || style.imports || style.terrain || style.models) throw new TypeError('Expected a bundled directory style')
  for (const source of Object.values(style.sources)) {
    if (source?.type !== 'geojson' || !source.data || typeof source.data !== 'object' || source.url || source.tiles)
      throw new TypeError('Offline directory sources require inline GeoJSON')
  }
}
