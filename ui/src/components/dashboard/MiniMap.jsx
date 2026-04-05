import { createContext, useContext } from 'react';

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || '';

/* ─── Context lets child overlays know the map bounds for SVG math ─── */
export const MapContext = createContext(null); // eslint-disable-line react-refresh/only-export-components
export const useMapContext = () => useContext(MapContext); // eslint-disable-line react-refresh/only-export-components

/**
 * MiniMap – renders a Mapbox Static Images API tile (plain <img>).
 * No mapboxgl canvas — works correctly inside any scroll/overflow container.
 *
 * Children receive { center, zoom, width, height } via MapContext
 * so they can draw SVG overlays with correct geo→pixel projection.
 */
export default function MiniMap({
  children,
  center = [72.8555, 19.0760],
  zoom   = 11,
  height = '200px',
  width  = 600,
}) {
  const imgH = 300; // pixel height of the static tile request

  const imgUrl = TOKEN
    ? `https://api.mapbox.com/styles/v1/mapbox/dark-v11/static/${center[0]},${center[1]},${zoom},0/${width}x${imgH}@2x?access_token=${TOKEN}`
    : null;

  const ctx = { center, zoom, width, height: imgH };

  return (
    <div
      className="relative w-full rounded-2xl overflow-hidden border border-white/10 group-hover:border-[#EB0003]/30 transition-colors duration-300"
      style={{ height }}
    >
      {/* Static map tile — key forces re-fetch when center/zoom changes */}
      {imgUrl ? (
        <img
          key={imgUrl}
          src={imgUrl}
          alt="map"
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
          draggable={false}
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-[#0d1117] via-[#111827] to-[#0a0f1a]" />
      )}

      {/* Subtle vignette */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />

      {/* SVG overlay children (territory polygons, route lines) */}
      <MapContext.Provider value={ctx}>
        <div className="absolute inset-0">
          {children}
        </div>
      </MapContext.Provider>
    </div>
  );
}
