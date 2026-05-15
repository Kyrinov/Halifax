// src/map/osmWorker.js -- Classic Web Worker: parse map.osm off the main thread
// No ES6 import/export -- classic Workers do not support ES6 module syntax.
// Spawned by WorldScene.create() via: new Worker('src/map/osmWorker.js')

// Values below are inlined from src/constants.js -- keep in sync manually.
// Classic Workers cannot use ES6 import.
const BOUNDS = {
  minLat:  44.6280200,
  maxLat:  44.6451800,
  minLon: -63.5995100,
  maxLon: -63.5676700
};
const WORLD_W = 7566;
const WORLD_H = 5730;

// Road types that pass the filter (STATE.md locked decision).
// Excluded: footway, service, steps, cycleway, path, track, busway, *_link types.
const ROAD_TYPES = new Set([
  'primary', 'secondary', 'tertiary',
  'residential', 'unclassified', 'pedestrian'
]);

// Convert geographic coordinates to world pixel coordinates.
// Y is inverted: maxLat (northernmost) maps to y=0 (screen top).
// Spot-check: lat 44.640, lon -63.585 → x~3448, y~1730
function latLonToPx(lat, lon) {
  const x = (lon - BOUNDS.minLon) / (BOUNDS.maxLon - BOUNDS.minLon) * WORLD_W;
  // Y inverted: maxLat (north) → y=0 (screen top). See RESEARCH.md Pitfall 7.
  const y = (BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat) * WORLD_H;
  return { x: Math.round(x), y: Math.round(y) };
}

// Parse OSM XML text into roads[] and buildings[] arrays of pixel-space point arrays.
function parseOSM(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

  // Step 1: Build node lookup table (id → {lat, lon})
  const nodeMap = {};
  const nodeEls = doc.getElementsByTagName('node');
  for (let i = 0; i < nodeEls.length; i++) {
    const n = nodeEls[i];
    nodeMap[n.getAttribute('id')] = {
      lat: parseFloat(n.getAttribute('lat')),
      lon: parseFloat(n.getAttribute('lon'))
    };
  }

  const roads = [];
  const buildings = [];

  // Step 2: Walk <way> elements, filter by tag, resolve nd refs to px points
  const wayEls = doc.getElementsByTagName('way');
  for (let i = 0; i < wayEls.length; i++) {
    const way = wayEls[i];

    const tags = {};
    const tagEls = way.getElementsByTagName('tag');
    for (let j = 0; j < tagEls.length; j++) {
      tags[tagEls[j].getAttribute('k')] = tagEls[j].getAttribute('v');
    }

    const ndEls = way.getElementsByTagName('nd');
    const points = [];
    for (let j = 0; j < ndEls.length; j++) {
      const node = nodeMap[ndEls[j].getAttribute('ref')];
      if (node) points.push(latLonToPx(node.lat, node.lon));
    }

    // Defensive guard -- no ways with < 2 nds exist in this file, but guard anyway
    if (points.length < 2) continue;

    if (ROAD_TYPES.has(tags['highway'])) {
      roads.push({ points, highway: tags['highway'], name: tags['name'] || '' });
    } else if (tags['building']) {
      buildings.push({ points });
    }
  }

  return { roads, buildings };
}

// Auto-execute: fetch and parse immediately when Worker loads (no onmessage trigger needed).
// '/map.osm' = absolute path from server root.
// WARNING: do NOT use 'map.osm' or './map.osm' -- fetch() in a Worker resolves relative
// URLs from the Worker file's own URL (src/map/), which would 404. See RESEARCH.md Pitfall 3.
fetch('/map.osm')
  .then(function(r) { return r.text(); })
  .then(function(xmlText) {
    var result = parseOSM(xmlText);
    self.postMessage(result);
  })
  .catch(function(err) {
    self.postMessage({ error: err.message });
  });
