# 🚀 IMPLEMENTATION.md — Gamified Map (Mapbox + Territory Game)

## 🎯 Objective
Transform a basic Mapbox map into a **gamified, real-time territory system** where:
* User movement creates a **trail**
* Closed loops form **territories**
* Territories are rendered as **polygons**
* Map acts as a competitive interface with **Global vs Group overlays**

---

## ⚙️ Tech Stack
* React (Vite)
* `mapbox-gl` (with `mapbox-gl/dist/mapbox-gl.css`)
* Browser Geolocation API
* Supabase / PostGIS (for backend territory spatial queries - *Pending*)

---

## 📍 UI / UX Updates (MapScreen.jsx)

### 1. Unified Search & Header
* Replaced the game-specific HUD (Start/Stop, Distance) with a clean **Search Bar** at the top.
* The map now acts primarily as a strategic overview rather than a pure live-tracker.

### 2. Map Overlays (Global vs Group)
* **Mode Toggles:** Added toggles for `Global` and `Group` views.
* Based on the selected mode, different GeoJSON data layers should be pulled from the backend and rendered:
  * `Global`: Shows large aggregate territories, heatmaps, and top faction colors.
  * `Group`: Shows granular territories owned by friends/squad members.

---

## 🛠️ Mapbox Core Implementation Steps

### Base Map Setup
```js
mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;

const map = new mapboxgl.Map({
  container: mapContainer.current,
  style: "mapbox://styles/mapbox/navigation-night-v1", // Dark aesthetic
  center: [lng, lat],
  zoom: 16,
});
```

### Territory Rendering (Polygons)
```js
// Example structure to be populated by backend data
const territoriesData = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { owner: "you", group: "alpha" },
      geometry: { type: "Polygon", coordinates: [[[...]]] }
    }
  ]
};

map.addSource("territories", {
  type: "geojson",
  data: territoriesData,
});

map.addLayer({
  id: "territory-fill",
  type: "fill",
  source: "territories",
  paint: {
    // Dynamic color rendering based on properties
    "fill-color": [
      "match",
      ["get", "owner"],
      "you", "#EB0003", // Primary Red
      "enemy", "#292524", // Dark Stone
      "#1a1a1a" // Fallback
    ],
    "fill-opacity": 0.4,
  },
});
```

---

## 🔁 Live Tracking Logic (Background Execution)
*Note: The actual recording of trails has been moved out of the primary UI thread to keep the map screen clean.*

### Path Trailing & GeoJSON Conversion
```js
setPath(prev => [...prev, [longitude, latitude]]);

const lineData = {
  type: "Feature",
  geometry: { type: "LineString", coordinates: path },
};

// Render glowing trail
map.addLayer({
  id: "trail-line",
  type: "line",
  source: "trail",
  paint: { "line-color": "#EB0003", "line-width": 4, "line-opacity": 0.8 },
});
```

### Loop Detection (Haversine)
```js
function getDistance(p1, p2) {
  const R = 6371e3; // Earth radius in meters
  // ... Haversine formula implementation ...
  return distanceInMeters;
}

// If distance between current point and start point < 30m, Loop is CLOSED.
```

---

## ⚡ Next Steps for Claude
1. **Extend `MapScreen.jsx`** to connect to Supabase/PostGIS.
2. Implement backend function to **fetch bounding box features** depending on whether `Global` or `Group` mode is active.
3. Hook up a Mapbox **Geocoder** plugin or custom search input to easily fly the map to different geographic zones.
