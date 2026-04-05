import { useState, useRef, useEffect, useCallback } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Search, Map as MapIcon, Globe, Users, RefreshCw, X, Layers } from 'lucide-react';
import { getAllGrids } from '../../services/gridApi';

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;

const MAP_MODES = [
  { id: 'Personal', icon: MapIcon },
  { id: 'Global', icon: Globe },
  { id: 'Group', icon: Users },
];

const MAP_STYLES = [
  { id: 'Dark', url: 'mapbox://styles/mapbox/dark-v11' },
  { id: 'Streets (POIs)', url: 'mapbox://styles/mapbox/streets-v12' },
  { id: 'Satellite', url: 'mapbox://styles/mapbox/satellite-v9' },
  { id: 'Hybrid', url: 'mapbox://styles/mapbox/satellite-streets-v12' },
];

// Deterministic color per user_id — 8-hue palette
const OTHER_COLORS = [
  '#3b82f6', '#8b5cf6', '#f59e0b', '#10b981',
  '#06b6d4', '#f97316', '#ec4899', '#a3e635',
];
function colorForUser(uid = '') {
  let h = 0;
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0;
  return OTHER_COLORS[h % OTHER_COLORS.length];
}

// Build two GeoJSON collections from a flat grid list + current user id
function splitGeoJSON(all, myId) {
  const toFeature = (cell, color) => {
    const [sw_lng, sw_lat, ne_lng, ne_lat] = cell.bounds;
    return {
      type: 'Feature',
      properties: {
        grid_id: cell.grid_id,
        owner_id: cell.owner_id,
        color,
        top_score: cell.top_score ?? 1,
        activity_type: cell.activity_type ?? 'run',
        area_km2: cell.area_km2 ?? 0,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [sw_lng, sw_lat], [ne_lng, sw_lat],
          [ne_lng, ne_lat], [sw_lng, ne_lat],
          [sw_lng, sw_lat],
        ]],
      },
    };
  };

  const mine = all.filter(c => c.owner_id === myId);
  const others = all.filter(c => c.owner_id !== myId);

  const myGeo = {
    type: 'FeatureCollection',
    features: mine.map(c => toFeature(c, '#EB0003')),
  };
  const otherGeo = {
    type: 'FeatureCollection',
    features: others.map(c => toFeature(c, c.owner_color || colorForUser(c.owner_id))),
  };

  return { mine, others, myGeo, otherGeo };
}

// ── MapScreen ──────────────────────────────────────────────────────
export default function MapScreen() {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const modeRef = useRef('Personal');
  const myIdRef = useRef(null);
  const myGeoRef = useRef({ type: 'FeatureCollection', features: [] });
  const otherGeoRef = useRef({ type: 'FeatureCollection', features: [] });

  const [mapMode, setMapMode] = useState('Personal');
  const [mapStyle, setMapStyle] = useState(MAP_STYLES[0]);
  const [showStyles, setShowStyles] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [userLocation, setUserLocation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [myCount, setMyCount] = useState(0);
  const [otherCount, setOtherCount] = useState(0);
  const [ready, setReady] = useState(false);
  const [isSideView, setIsSideView] = useState(true); // 3-D side vs top-down

  useEffect(() => { modeRef.current = mapMode; }, [mapMode]);

  // Resolve own user id once on mount
  useEffect(() => {
    try {
      const u = JSON.parse(localStorage.getItem('auth_user') || '{}');
      myIdRef.current = u.user_id || u.id || null;
    } catch { /* ignore */ }
  }, []);

  // ── Add / ensure sources + layers exist on the map ────────────
  const ensureLayers = useCallback((map) => {
    if (!map.getSource('my-territories')) {
      map.addSource('my-territories', { type: 'geojson', data: myGeoRef.current });
    } else {
      map.getSource('my-territories').setData(myGeoRef.current);
    }
    if (!map.getSource('other-territories')) {
      map.addSource('other-territories', { type: 'geojson', data: otherGeoRef.current });
    } else {
      map.getSource('other-territories').setData(otherGeoRef.current);
    }

    if (!map.getLayer('other-territory-fill')) {
      map.addLayer({
        id: 'other-territory-fill',
        type: 'fill-extrusion',
        source: 'other-territories',
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-opacity': 0.78,
          'fill-extrusion-height': ['+', 50, ['*', ['get', 'top_score'], 25]],
          'fill-extrusion-base': 0,
          'fill-extrusion-vertical-gradient': true,
        },
      });
    }
    if (!map.getLayer('other-territory-outline')) {
      map.addLayer({
        id: 'other-territory-outline',
        type: 'line',
        source: 'other-territories',
        paint: { 'line-color': ['get', 'color'], 'line-width': 1.5, 'line-opacity': 0.9 },
      });
    }
    if (!map.getLayer('my-territory-fill')) {
      map.addLayer({
        id: 'my-territory-fill',
        type: 'fill-extrusion',
        source: 'my-territories',
        paint: {
          'fill-extrusion-color': '#EB0003',
          'fill-extrusion-opacity': 0.92,
          'fill-extrusion-height': ['+', 80, ['*', ['get', 'top_score'], 40]],
          'fill-extrusion-base': 0,
          'fill-extrusion-vertical-gradient': true,
        },
      });
    }
    if (!map.getLayer('my-territory-outline')) {
      map.addLayer({
        id: 'my-territory-outline',
        type: 'line',
        source: 'my-territories',
        paint: { 'line-color': '#EB0003', 'line-width': 2, 'line-opacity': 1 },
      });
    }
  }, []);

  // ── Apply mode visibility ──────────────────────────────────────
  const applyVisibility = useCallback((map, mode) => {
    const show = (id, visible) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    };
    const showMine = mode === 'Personal' || mode === 'Global';
    const showOthers = mode === 'Global' || mode === 'Group';
    show('my-territory-fill', showMine);
    show('my-territory-outline', showMine);
    show('other-territory-fill', showOthers);
    show('other-territory-outline', showOthers);
  }, []);

  // ── Click popup ───────────────────────────────────────────────
  const attachClicks = useCallback((map) => {
    const makePopup = (p, lngLat) => {
      const isMine = p.owner_id === myIdRef.current;
      const col    = isMine ? '#EB0003' : (p.color || '#3b82f6');
      const label  = isMine ? '🏴 YOU' : `User …${String(p.owner_id).slice(-6)}`;
      const score  = Number(p.top_score  || 0);
      const area   = Number(p.area_km2   || 0).toFixed(4);
      const act    = String(p.activity_type || 'run').toUpperCase();

      const playBtn = isMine
        ? `<a href="/HayDayClone_v2.html"
              style="
                display:block;margin-top:10px;padding:8px 0;
                background:linear-gradient(135deg,#EB0003,#a00002);
                color:#fff;border:none;border-radius:8px;
                font-weight:900;font-size:12px;letter-spacing:.5px;
                text-align:center;cursor:pointer;text-decoration:none;
                box-shadow:0 3px 10px rgba(235,0,3,.45);
                transition:filter .15s;
              "
              onmouseover="this.style.filter='brightness(1.15)'"
              onmouseout="this.style.filter='none'"
            >🌾 Play Farm</a>`
        : '';

      new mapboxgl.Popup({ closeButton: true, offset: [0, -4], maxWidth: '200px' })
        .setLngLat(lngLat)
        .setHTML(`
          <div style="
            background:#111827;color:#fff;
            padding:12px 14px 10px;border-radius:12px;
            font-family:system-ui,sans-serif;
            border-left:3px solid ${col};
            min-width:150px;
          ">
            <div style="font-size:8px;color:#6b7280;text-transform:uppercase;letter-spacing:2px;margin-bottom:6px">${act}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
              <span style="font-size:11px;color:#9ca3af">Area</span>
              <span style="font-size:13px;font-weight:800">${area} km²</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <span style="font-size:11px;color:#9ca3af">Score</span>
              <span style="font-size:13px;font-weight:800;color:${col}">${score}</span>
            </div>
            <div style="font-size:10px;font-weight:700;color:${col};border-top:1px solid #1f2937;padding-top:6px">${label}</div>
            ${playBtn}
          </div>
        `)
        .addTo(map);
    };

    ['my-territory-fill', 'other-territory-fill'].forEach(layer => {
      map.on('click',      layer, e  => makePopup(e.features[0].properties, e.lngLat));
      map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
    });
  }, []);

  // ── Territory loader ──────────────────────────────────────────
  const loadTerritories = useCallback(async (mode) => {
    const map = mapRef.current;
    if (!map) return;

    setLoading(true);
    try {
      const all = await getAllGrids();
      const { mine, others, myGeo, otherGeo } = splitGeoJSON(all, myIdRef.current);

      myGeoRef.current = myGeo;
      otherGeoRef.current = otherGeo;
      setMyCount(mine.length);
      setOtherCount(others.length);

      console.log(`[MapScreen] ${mine.length} mine / ${others.length} others (mode=${mode})`);

      // Ensure layers exist, then push data
      if (map.isStyleLoaded()) {
        ensureLayers(map);
        applyVisibility(map, mode);
      }
      // (if style not loaded yet, style.load handler will pick up myGeoRef/otherGeoRef)

      // Auto-fit
      const target = mode === 'Personal' ? mine : mode === 'Global' ? all : others;
      if (target.length > 0) {
        const minLng = Math.min(...target.map(c => c.bounds[0]));
        const minLat = Math.min(...target.map(c => c.bounds[1]));
        const maxLng = Math.max(...target.map(c => c.bounds[2]));
        const maxLat = Math.max(...target.map(c => c.bounds[3]));
        map.fitBounds([[minLng, minLat], [maxLng, maxLat]], { padding: 60, maxZoom: 16, duration: 800 });
      }
    } catch (err) {
      console.error('[MapScreen] grid fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [ensureLayers, applyVisibility]);

  // ── Map init ─────────────────────────────────────────────────
  useEffect(() => {
    let destroyed = false;

    const map = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: mapStyle.url,
      center: [72.8777, 19.0760],
      zoom: 13.5,
      pitch: 80,
      bearing: -20,
      maxPitch: 85,
    });
    mapRef.current = map;

    // Called every time a style finishes loading (initial + after setStyle)
    const onStyleLoad = () => {
      if (destroyed) return;
      ensureLayers(map);
      applyVisibility(map, modeRef.current);
      setReady(true);
      // Re-load territory data after style switch
      loadTerritories(modeRef.current);
    };

    map.on('style.load', onStyleLoad);

    // Attach click events only once after initial full load
    map.on('load', () => {
      if (destroyed) return;
      attachClicks(map);
    });

    // GPS
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (destroyed) return;
          const { longitude, latitude } = coords;
          setUserLocation({ longitude, latitude });
          map.flyTo({ center: [longitude, latitude], zoom: 14, pitch: 80, bearing: -20, duration: 1200 });
          const el = Object.assign(document.createElement('div'), { style: '' });
          el.style.cssText = `
            width:16px;height:16px;border-radius:50%;
            background:#EB0003;border:2.5px solid white;
            box-shadow:0 0 0 6px rgba(235,0,3,0.25);
          `;
          new mapboxgl.Marker({ element: el }).setLngLat([longitude, latitude]).addTo(map);
        },
        err => console.warn('[MapScreen] GPS:', err.message),
        { enableHighAccuracy: true }
      );
    }

    return () => {
      destroyed = true;
      map.off('style.load', onStyleLoad);
      map.remove();
      mapRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Mode change → reload + visibility ────────────────────────
  useEffect(() => {
    loadTerritories(mapMode);
  }, [mapMode, loadTerritories]);

  // ── Style change ─────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.isStyleLoaded()) {
      map.setStyle(mapStyle.url);
    } else {
      map.once('idle', () => map.setStyle(mapStyle.url));
    }
  }, [mapStyle]);

  const totalVisible =
    mapMode === 'Personal' ? myCount :
      mapMode === 'Global' ? myCount + otherCount :
        otherCount;

  /* ── UI ─────────────────────────────────────────────────────────── */
  return (
    <div className="relative w-full h-screen bg-[#0a0a0a] overflow-hidden">
      <div ref={mapContainerRef} className="absolute inset-0 w-full h-full" />

      {/* Loading overlay */}
      {!ready && (
        <div className="absolute inset-0 z-30 bg-[#0a0a0a] flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 rounded-full border-[3px] border-[#EB0003] border-t-transparent animate-spin" />
          <span className="text-[11px] font-bold text-[#a8a29e] uppercase tracking-widest">Loading map…</span>
        </div>
      )}

      {/* Top bar */}
      <div
        className="absolute top-0 left-0 right-0 z-20 px-4 pt-5 pb-3 flex flex-col gap-3"
        style={{ background: 'linear-gradient(to bottom,rgba(0,0,0,0.92) 0%,transparent 100%)' }}
      >
        {/* Search */}
        <div className="flex items-center bg-[#1a1a1a]/95 backdrop-blur-md rounded-full border border-white/10 px-4 py-3 shadow-lg">
          <Search size={15} className="text-[#EB0003] shrink-0" />
          <input
            type="text"
            placeholder="Search zones or users…"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="flex-1 bg-transparent border-none outline-none text-white text-[13px] px-3 placeholder:text-[#57534e]"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')}>
              <X size={15} className="text-[#57534e] hover:text-white transition-colors" />
            </button>
          )}
        </div>

        {/* Mode tabs */}
        <div className="flex gap-2">
          {MAP_MODES.map(({ id, icon: Icon }) => { // eslint-disable-line no-unused-vars
            const active = mapMode === id;
            return (
              <button
                key={id}
                onClick={() => setMapMode(id)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-wide transition-all duration-200 border cursor-pointer
                  ${active
                    ? 'bg-[#EB0003] text-white border-[#EB0003] shadow-[0_0_12px_rgba(235,0,3,0.4)]'
                    : 'bg-[#1a1a1a]/80 text-[#a8a29e] border-white/10 hover:border-white/30'}`}
              >
                <Icon size={13} />
                {id}
              </button>
            );
          })}
        </div>
      </div>

      {/* Legend (top-left) */}
      {ready && (
        <div className="absolute top-[118px] left-4 z-20 flex flex-col gap-1.5">
          {(mapMode === 'Personal' || mapMode === 'Global') && (
            <div className="flex items-center gap-2 bg-[#1a1a1a]/90 border border-white/[0.07] rounded-xl px-3 py-2">
              <div className="w-3 h-3 rounded-sm bg-[#EB0003] shadow-[0_0_6px_rgba(235,0,3,0.6)]" />
              <span className="text-[9px] font-black text-white uppercase tracking-widest">Mine</span>
              <span className="text-[13px] font-black text-[#EB0003] ml-1">{myCount}</span>
            </div>
          )}
          {(mapMode === 'Global' || mapMode === 'Group') && (
            <div className="flex items-center gap-2 bg-[#1a1a1a]/90 border border-white/[0.07] rounded-xl px-3 py-2">
              <div className="w-3 h-3 rounded-sm bg-[#3b82f6] shadow-[0_0_6px_rgba(59,130,246,0.5)]" />
              <span className="text-[9px] font-black text-white uppercase tracking-widest">Others</span>
              <span className="text-[13px] font-black text-[#3b82f6] ml-1">{otherCount}</span>
            </div>
          )}
        </div>
      )}

      {/* Zone count (top-right) */}
      {ready && (
        <div className="absolute top-[118px] right-4 z-20 bg-[#1a1a1a]/90 border border-white/10 rounded-xl px-3 py-2 text-center min-w-[52px]">
          <div className="text-[8px] font-bold text-[#78716c] uppercase tracking-wide">Zones</div>
          <div className="text-[20px] font-black text-[#EB0003] leading-tight">{totalVisible}</div>
        </div>
      )}

      {/* Bottom-right controls */}
      {ready && (
        <div className="absolute bottom-[88px] right-4 z-20 flex flex-col gap-2 items-end">
          {/* Style picker */}
          <div className="relative">
            {showStyles && (
              <div className="absolute bottom-14 right-0 mb-2 w-44 bg-[#1a1a1a]/95 backdrop-blur-md border border-white/10 rounded-2xl shadow-xl overflow-hidden py-1">
                {MAP_STYLES.map(s => (
                  <button
                    key={s.id}
                    onClick={() => { setMapStyle(s); setShowStyles(false); }}
                    className={`w-full text-left px-4 py-3 text-[11px] font-bold uppercase tracking-wide transition-colors ${mapStyle.id === s.id ? 'bg-[#EB0003] text-white' : 'text-[#a8a29e] hover:bg-white/5 hover:text-white'
                      }`}
                  >{s.id}</button>
                ))}
              </div>
            )}
            <button
              onClick={() => setShowStyles(!showStyles)}
              className={`w-12 h-12 bg-[#1a1a1a]/90 backdrop-blur-sm border border-white/10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${showStyles ? 'text-[#EB0003] border-[#EB0003]' : 'text-[#a8a29e] hover:text-white hover:border-white/30'
                }`}
            ><Globe size={18} /></button>
          </div>

          {/* Tilt toggle — side view ↔ top-down */}
          <button
            onClick={() => {
              const next = !isSideView;
              setIsSideView(next);
              mapRef.current?.easeTo({ pitch: next ? 80 : 30, bearing: next ? -20 : 0, duration: 800 });
            }}
            title={isSideView ? 'Switch to top-down' : 'Switch to side view'}
            className={`w-12 h-12 bg-[#1a1a1a]/90 backdrop-blur-sm border rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${isSideView ? 'border-[#EB0003] text-[#EB0003]' : 'border-white/10 text-[#a8a29e] hover:text-white hover:border-white/30'
              }`}
          >
            <Layers size={16} />
            <span className="text-[7px] font-black uppercase tracking-wide leading-none">{isSideView ? '3D' : '2D'}</span>
          </button>

          {/* Refresh */}
          <button
            onClick={() => loadTerritories(mapMode)}
            disabled={loading}
            className={`w-12 h-12 bg-[#1a1a1a]/90 backdrop-blur-sm border border-white/10 rounded-full flex items-center justify-center text-[#EB0003] hover:border-[#EB0003] transition-colors cursor-pointer ${loading ? 'animate-spin' : ''}`}
          ><RefreshCw size={18} /></button>

          {/* My location */}
          <button
            onClick={() => {
              if (mapRef.current && userLocation)
                mapRef.current.flyTo({ center: [userLocation.longitude, userLocation.latitude], zoom: 16 });
            }}
            className="w-12 h-12 bg-[#1a1a1a]/90 backdrop-blur-sm border border-white/10 rounded-full flex items-center justify-center text-[#EB0003] hover:border-[#EB0003] transition-colors cursor-pointer"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="3 11 22 2 13 21 11 13 3 11" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}