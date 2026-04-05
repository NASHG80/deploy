import { useEffect, useRef, useState, useCallback } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { submitRun, seedMyGrids, seedOtherGrids } from '../../services/gridApi';
import { createPost } from '../../services/communityApi';
import { useNavigate, useLocation } from 'react-router-dom';
import { useMapTheme } from '../../hooks/useMapTheme';

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;

// ── Constants ─────────────────────────────────────────────────────
const SNAP_RADIUS_M  = 200;
const MIN_DISTANCE_M = 1000;
const GPS_MIN_STEP_M = 5;

const ACTIVITY_OPTIONS = [
  { id: 'walk', label: 'Walk', color: '#3b82f6', pace: '15–20 min/km', cal: '280', met: 3.5 },
  { id: 'jog',  label: 'Jog',  color: '#f59e0b', pace: '6–10 min/km',  cal: '520', met: 7.0 },
  { id: 'run',  label: 'Run',  color: '#EB0003', pace: '4–6 min/km',   cal: '720', met: 9.8 },
];

// Loop route templates (offsets in degrees from user center, all closed loops)
const ROUTE_TEMPLATES = [
  {
    id: 'quick',
    name: 'Quick Loop',
    distance: '1.2 km',
    duration: '~8 min',
    color: '#3b82f6',
    offsets: [[0,0],[0.003,0.001],[0.005,0],[0.004,-0.002],[0.002,-0.003],[-0.001,-0.002],[-0.001,0.001],[0,0]],
  },
  {
    id: 'park',
    name: 'Park Circuit',
    distance: '2.1 km',
    duration: '~14 min',
    color: '#22c55e',
    offsets: [[0,0],[0.005,0.002],[0.009,0.001],[0.009,-0.002],[0.006,-0.004],[0.002,-0.004],[-0.002,-0.002],[-0.001,0.001],[0,0]],
  },
  {
    id: 'extended',
    name: 'Extended Run',
    distance: '3.5 km',
    duration: '~22 min',
    color: '#f59e0b',
    offsets: [[0,0],[0.008,0.003],[0.014,0.001],[0.015,-0.003],[0.012,-0.006],[0.007,-0.007],[0.001,-0.005],[-0.003,-0.002],[-0.003,0.002],[0,0]],
  },
];

// ── Icons ─────────────────────────────────────────────────────────
const WalkIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9L7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7"/>
  </svg>
);
const JogIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M13.49 5.48c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm-3.6 13.9l1-4.4 2.1 2v6h2v-7.5l-2.1-2 .6-3c1.3 1.5 3.3 2.5 5.5 2.5v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1l-5.2 2.2v4.7h2v-3.4l1.8-.7-1.6 8.1-4.9-1-.4 2 7 1.4z"/>
  </svg>
);
const RunIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M14.12 4.5c-.74 0-1.37.47-1.62 1.12-.38.97-.96 1.89-1.76 2.66l-2.29 2.1c-.64.59-1.05 1.4-1.05 2.31 0 .75.27 1.44.71 1.98L5.5 21h1.9l2.04-6.45 2.04 1.33V21h1.96v-6.22l-2.91-1.9 2.15-2.8c.4.97.97 1.87 1.73 2.63l1.47 1.47.7-1.71-1.37-1.37c-.59-.59-1.03-1.3-1.27-2.09l-.34-1.1c-.16-.52-.11-1.09.14-1.58.19-.37.29-.78.29-1.21 0-1.52-1.23-2.75-2.75-2.75z"/>
    <circle cx="18" cy="4" r="2"/>
  </svg>
);
const ACTIVITY_ICONS = { walk: WalkIcon, jog: JogIcon, run: RunIcon };

const PlayIcon  = () => <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>;
const PauseIcon = () => <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>;
const StopIcon  = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h12v12H6z"/></svg>;
const FlagIcon  = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z"/></svg>;
const AlertIcon = () => <svg width="38" height="38" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>;
const RouteIcon = () => <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M21 3L3 10.53v.98l6.84 2.65L12.48 21h.98L21 3z"/></svg>;
const ChevronUp = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6z"/></svg>;

// ── Haversine ─────────────────────────────────────────────────────
function distanceM([lng1, lat1], [lng2, lat2]) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Bearing helpers ───────────────────────────────────────────
function getBearing([lng1, lat1], [lng2, lat2]) {
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const p1 = (lat1 * Math.PI) / 180, p2 = (lat2 * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dLng);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
function bearingToCardinal(d) {
  return ['N','NE','E','SE','S','SW','W','NW'][Math.round(((d % 360) + 360) % 360 / 45) % 8];
}

// ── Canvas chest icon for Mapbox addImage ────────────────────────
function createChestImageData(n = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d');
  const rr = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x+r,y); ctx.lineTo(x+w-r,y); ctx.arcTo(x+w,y,x+w,y+r,r);
    ctx.lineTo(x+w,y+h-r); ctx.arcTo(x+w,y+h,x+w-r,y+h,r);
    ctx.lineTo(x+r,y+h); ctx.arcTo(x,y+h,x,y+h-r,r);
    ctx.lineTo(x,y+r); ctx.arcTo(x,y,x+r,y,r);
    ctx.closePath();
  };
  // glow
  const g = ctx.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);
  g.addColorStop(0,'rgba(250,204,21,0.5)'); g.addColorStop(1,'rgba(250,204,21,0)');
  ctx.fillStyle=g; ctx.fillRect(0,0,n,n);
  // body
  ctx.shadowColor='#facc15'; ctx.shadowBlur=6;
  ctx.fillStyle='#78350f'; rr(14,36,36,20,3); ctx.fill();
  // lid
  ctx.fillStyle='#92400e'; rr(14,20,36,18,3); ctx.fill();
  ctx.shadowBlur=0;
  // border
  ctx.strokeStyle='#facc15'; ctx.lineWidth=1.5; rr(14,20,36,36,3); ctx.stroke();
  // band
  ctx.fillStyle='#facc15'; ctx.globalAlpha=0.85; ctx.fillRect(14,35,36,4); ctx.globalAlpha=1;
  // lock
  ctx.fillStyle='#facc15'; rr(28,29,8,8,2); ctx.fill();
  ctx.fillStyle='#78350f'; ctx.beginPath(); ctx.arc(32,33,2.2,0,Math.PI*2); ctx.fill();
  // sparkles
  [[8,16,2],[56,22,1.5],[58,13,2.5],[6,46,1.5]].forEach(([x,y,r]) => {
    ctx.fillStyle='#facc15'; ctx.globalAlpha=0.75;
    ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
  });
  ctx.globalAlpha=1;
  return ctx.getImageData(0,0,n,n);
}

// ── Global Fixed Grid Math ──────────────────────────────────────
const GLOBAL_GRID_LAT = 19.0760; // Anchor latitude to stop boxes shifting

function getCellDims() {
  const mSize = 300;
  const latSz = mSize / 111320;
  const lngSz = mSize / (111320 * Math.cos((GLOBAL_GRID_LAT * Math.PI) / 180));
  return { latSz, lngSz };
}

// Build a 300m grid cell polygon snapped to the global grid
function getClaimedCell(lng, lat) {
  const { latSz, lngSz } = getCellDims();
  const gl = Math.floor(lng / lngSz) * lngSz;
  const gb = Math.floor(lat / latSz) * latSz;
  return [[gl, gb], [gl + lngSz, gb], [gl + lngSz, gb + latSz], [gl, gb + latSz], [gl, gb]];
}

function getCellId(lng, lat) {
  const { latSz, lngSz } = getCellDims();
  const gl = Math.floor(lng / lngSz) * lngSz;
  const gb = Math.floor(lat / latSz) * latSz;
  return `cell-${gl.toFixed(5)}-${gb.toFixed(5)}`;
}

// ── Nearby zone helpers ───────────────────────────────────────────
function getNearbyGridCells(lng, lat, radius = 3) {
  const { latSz, lngSz } = getCellDims();
  const gl = Math.floor(lng / lngSz) * lngSz;
  const gb = Math.floor(lat / latSz) * latSz;
  const cells = [];
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dy = -radius; dy <= radius; dy++) {
      if (dx === 0 && dy === 0) continue; // skip user's own cell
      const cLng = gl + dx * lngSz;
      const cLat = gb + dy * latSz;
      const ring = getClaimedCell(cLng + lngSz / 2, cLat + latSz / 2);
      cells.push({ id: getCellId(cLng + lngSz / 2, cLat + latSz / 2), ring });
    }
  }
  return cells;
}

// ── Main Component ────────────────────────────────────────────────
export default function LiveRun() {
  const navigate = useNavigate();
  const location = useLocation();
  const smartRoute = location.state?.smartRoute ?? null; // from SmartRoute dashboard card

  const mapContainerRef   = useRef(null);
  const mapRef            = useRef(null);
  const watchRef          = useRef(null);
  const markerRef         = useRef(null);
  const userLocRef        = useRef(null);   // current GPS fix
  const trackingRef       = useRef(false);  // tracking sources added?

  // ── Color-blind theme — updates Mapbox layers without map reload ───
  useMapTheme(mapRef, {
    'claimed-fill':        ['fill-color',   'playerFillColor'],
    'claimed-outline':     ['line-color',   'playerLineColor'],
    'npc-fill':            ['fill-color',   'npcFillColor'],
    'npc-outline':         ['line-color',   'npcLineColor'],
    'nearby-zones-fill':   ['fill-color',   'npcFillColor'],
    'nearby-zones-outline':['line-color',   'npcLineColor'],
  });

  const [phase, setPhase]               = useState('select');
  const [activity, setActivity]         = useState(ACTIVITY_OPTIONS[2]); // default: run
  const [_route, setRoute]               = useState([]);
  const [totalDist, setTotalDist]       = useState(0);
  const [elapsed, setElapsed]           = useState(0);
  const [capturedArea, setCapturedArea] = useState(null);
  const [geoError, setGeoError]         = useState(null);
  const [saving, setSaving]             = useState(false);
  const [saveResult, setSaveResult]     = useState(null);
  const [_mapReady, setMapReady]         = useState(false);
  const [seeding, setSeeding]           = useState(false);
  const [seedMsg, setSeedMsg]           = useState(null);
  const [showActivityMenu, setShowActivityMenu] = useState(false);
  const [showRoutePanel, setShowRoutePanel]     = useState(false);
  const [activeRouteId, setActiveRouteId]       = useState(null);

  // ── Hackathon Chest System ─────────────────────────────────────
  const [chests, setChests]                         = useState([]);
  const [chestScore, setChestScore]                 = useState(0);
  const [chestTier, setChestTier]                   = useState(0);
  const [chestHint, setChestHint]                   = useState(null);
  const [claimedTerritories, setClaimedTerritories] = useState([]);
  const chestsRef                                   = useRef([]);
  const claimChestFnRef                             = useRef(null);
  const hintTimerRef                                = useRef(null);
  // Tracks the player's "game position" (separate from GPS so path draws correctly)
  const chestPlayerRef                              = useRef(null);

  // ── NPC System ─────────────────────────────────────────────────
  const [npcTerritories, setNpcTerritories]         = useState([]);
  const npcLocRef                                   = useRef(null);
  const npcMarkerRef                                = useRef(null);
  const npcAngleRef                                 = useRef(0);

  const timerRef           = useRef(null);
  const routeRef           = useRef([]);
  const totalDistRef       = useRef(0);
  const cellDistancesRef   = useRef({});

  const [nearbyZones, setNearbyZones] = useState([]); // nearby grid cells

  const fmtTime  = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const distLabel = (m) => m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;

  // ── Timer ─────────────────────────────────────────────────────
  useEffect(() => {
    if (phase === 'running') timerRef.current = setInterval(() => setElapsed(s => s + 1), 1000);
    else clearInterval(timerRef.current);
    return () => clearInterval(timerRef.current);
  }, [phase]);

  // ── Map: always init on mount ──────────────────────────────────
  useEffect(() => {
    let destroyed = false;

    const map = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: 'mapbox://styles/mapbox/dark-v11',
      center: [72.8777, 19.0760],
      zoom: 14,
      pitch: 45,
      bearing: -15,
      preserveDrawingBuffer: true,
    });
    mapRef.current = map;

    map.on('load', () => {
      if (destroyed) return;

      // Route preview sources (dashed line + fill for pre-defined loops)
      map.addSource('route-preview', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'route-preview-fill',
        type: 'fill',
        source: 'route-preview',
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.1 },
      });
      map.addLayer({
        id: 'route-preview-line',
        type: 'line',
        source: 'route-preview',
        paint: { 'line-color': ['get', 'color'], 'line-width': 2.5, 'line-opacity': 0.9, 'line-dasharray': [4, 3] },
      });

      setMapReady(true);

      // ── AI Smart Route source + layers ───────────────────────────
      map.addSource('ai-route', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      // Wide glow
      map.addLayer({
        id: 'ai-route-glow',
        type: 'line',
        source: 'ai-route',
        paint: { 'line-color': '#EB0003', 'line-width': 14, 'line-opacity': 0.1, 'line-blur': 6 },
      });
      // Dashed path
      map.addLayer({
        id: 'ai-route-line',
        type: 'line',
        source: 'ai-route',
        paint: { 'line-color': '#EB0003', 'line-width': 3, 'line-opacity': 0.92, 'line-dasharray': [5, 4] },
      });
      // Waypoint circles
      map.addSource('ai-route-points', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'ai-route-points-layer',
        type: 'circle',
        source: 'ai-route-points',
        paint: {
          'circle-radius': ['case', ['get', 'isEnd'], 8, 5],
          'circle-color': ['case', ['get', 'isStart'], '#22c55e', ['get', 'isEnd'], '#EB0003', '#ff6666'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
          'circle-opacity': 0.95,
        },
      });

      // ── Nearby Zone highlights ────────────────────────────────────
      map.addSource('nearby-zones', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'nearby-zones-fill',
        type: 'fill',
        source: 'nearby-zones',
        paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.08 },
      });
      map.addLayer({
        id: 'nearby-zones-outline',
        type: 'line',
        source: 'nearby-zones',
        paint: { 'line-color': '#f59e0b', 'line-width': 1, 'line-opacity': 0.35, 'line-dasharray': [3, 3] },
      });

      // ── Chests: persistent GeoJSON source + layers ────────────────
      map.addSource('chests', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      // Outer glow ring
      map.addLayer({
        id: 'chests-glow',
        type: 'circle',
        source: 'chests',
        paint: {
          'circle-radius': 22,
          'circle-color': 'rgba(250,204,21,0.15)',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#facc15',
          'circle-stroke-opacity': 0.95,
        },
      });
      // Inner bright dot
      map.addLayer({
        id: 'chests-core',
        type: 'circle',
        source: 'chests',
        paint: {
          'circle-radius': 8,
          'circle-color': '#facc15',
          'circle-opacity': 0.9,
        },
      });

      // Chest canvas icon drawn on top of glow ring
      map.addImage('chest-icon', createChestImageData(), { pixelRatio: 2 });
      map.addLayer({
        id: 'chests-icon',
        type: 'symbol',
        source: 'chests',
        layout: { 'icon-image': 'chest-icon', 'icon-size': 0.85, 'icon-allow-overlap': true, 'icon-anchor': 'center' },
      });

      // Click to claim (glow ring is the click target)
      map.on('click', 'chests-glow', (e) => {
        const chestId = e.features?.[0]?.properties?.id;
        const chest = chestsRef.current.find(c => c.id === chestId);
        if (chest && claimChestFnRef.current) claimChestFnRef.current(chest);
      });
      map.on('mouseenter', 'chests-glow', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'chests-glow', () => { map.getCanvas().style.cursor = ''; });

      // ── Claimed territory grid cells ─────────────────────────────
      map.addSource('claimed-territory', {
        type: 'geojson', data: { type: 'FeatureCollection', features: [] }
      });
      map.addLayer({
        id: 'claimed-fill',
        type: 'fill',
        source: 'claimed-territory',
        paint: { 'fill-color': '#EB0003', 'fill-opacity': 0.15 },
      });
      map.addLayer({
        id: 'claimed-outline',
        type: 'line',
        source: 'claimed-territory',
        paint: { 'line-color': '#EB0003', 'line-width': 1.5, 'line-opacity': 0.6 },
      });

      // ── NPC territory grid cells ─────────────────────────────
      map.addSource('npc-territory', {
        type: 'geojson', data: { type: 'FeatureCollection', features: [] }
      });
      map.addLayer({
        id: 'npc-fill',
        type: 'fill',
        source: 'npc-territory',
        paint: { 'fill-color': '#3b82f6', 'fill-opacity': 0.25 },
      }, 'claimed-fill'); // Place under user territory
      map.addLayer({
        id: 'npc-outline',
        type: 'line',
        source: 'npc-territory',
        paint: { 'line-color': '#3b82f6', 'line-width': 1.5, 'line-opacity': 0.6 },
      }, 'claimed-outline');

      // ── Draw smart route from dashboard if present ─────────────
      if (smartRoute?.coords?.length >= 2) {
        const coordinates = smartRoute.coords.map(c => [c.lng, c.lat]);
        map.getSource('ai-route')?.setData({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates },
        });
        // Waypoint markers
        const ptFeatures = smartRoute.coords.map((c, i) => ({
          type: 'Feature',
          properties: {
            isStart: i === 0,
            isEnd: i === smartRoute.coords.length - 1,
          },
          geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
        }));
        map.getSource('ai-route-points')?.setData({ type: 'FeatureCollection', features: ptFeatures });

        // Fly to the centroid of the route
        const avgLng = smartRoute.coords.reduce((s, c) => s + c.lng, 0) / smartRoute.coords.length;
        const avgLat = smartRoute.coords.reduce((s, c) => s + c.lat, 0) / smartRoute.coords.length;
        map.flyTo({ center: [avgLng, avgLat], zoom: 13, pitch: 45, bearing: -10, duration: 1600 });
      }

      // GPS preview — fly to user location
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (destroyed) return;
            const { longitude, latitude } = pos.coords;
            userLocRef.current = [longitude, latitude];

            // Compute nearby zones and render them
            const nearby = getNearbyGridCells(longitude, latitude, 3);
            setNearbyZones(nearby);
            const nSrc = map.getSource('nearby-zones');
            if (nSrc) {
              nSrc.setData({
                type: 'FeatureCollection',
                features: nearby.map(z => ({
                  type: 'Feature',
                  properties: { id: z.id },
                  geometry: { type: 'Polygon', coordinates: [z.ring] },
                })),
              });
            }

            // If no smart route, fly to user
            if (!smartRoute?.coords?.length) {
              map.flyTo({ center: [longitude, latitude], zoom: 16.5, pitch: 45, bearing: -15, duration: 1400 });
            }

            // Pulsing user dot
            const el = document.createElement('div');
            el.style.cssText = `
              width:16px;height:16px;border-radius:50%;
              background:#EB0003;border:2.5px solid #fff;
              box-shadow:0 0 0 5px rgba(235,0,3,0.2),0 0 14px rgba(235,0,3,0.55);
            `;
            markerRef.current = new mapboxgl.Marker({ element: el })
              .setLngLat([longitude, latitude])
              .addTo(map);
          },
          (err) => console.warn('[LiveRun] GPS preview:', err.message),
          { enableHighAccuracy: true, timeout: 8000 }
        );
      }
    });

    return () => {
      destroyed = true;
      map.remove();
      mapRef.current = null;
      trackingRef.current = false;
      if (npcMarkerRef.current) npcMarkerRef.current.remove();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── NPC Logic (Moves in a proper circle) ─────────────────────────
  useEffect(() => {
    if (phase !== 'running') return;

    const npcInterval = setInterval(() => {
      // 1. Initialize NPC when location is available
      if (!npcLocRef.current) {
        const center = userLocRef.current;
        // Strictly wait for the REAL GPS location before spanning, do not fall back to in-transition map centers
        if (!center) return;

        npcAngleRef.current = 0;
        
        // Set the center of NPC's tiny loop ~15m away from the user so it's very close!
        npcLocRef.center = [center[0] + 0.00015, center[1] + 0.00015]; 
        
        const walkRadius = 0.00005; // ~5m radius circle (guarantees it stays inside 1 grid block)
        npcLocRef.current = [npcLocRef.center[0] + walkRadius, npcLocRef.center[1]];
        
        const el = document.createElement('div');
        el.style.cssText = `
          width:16px;height:16px;border-radius:50%;
          background:#3b82f6;border:2.5px solid #fff;
          box-shadow:0 0 0 5px rgba(59,130,246,0.2),0 0 14px rgba(59,130,246,0.55);
          transition: transform 1s linear;
        `;
        npcMarkerRef.current = new mapboxgl.Marker({ element: el })
          .setLngLat(npcLocRef.current)
          .addTo(mapRef.current);
          
        return; // wait for next tick to start moving
      }
      
      // 2. Stop moving after one full loop
      if (npcAngleRef.current >= Math.PI * 2) {
        clearInterval(npcInterval);
        if (npcMarkerRef.current) {
          npcMarkerRef.current.remove();
          npcMarkerRef.current = null;
        }
        return;
      }
      
      // 3. Move along the tiny circle circumference
      npcAngleRef.current += 0.2; // faster completion (approx 31 seconds)
      const walkRadius = 0.00005;
      const newLoc = [
        npcLocRef.center[0] + Math.cos(npcAngleRef.current) * walkRadius,
        npcLocRef.center[1] + Math.sin(npcAngleRef.current) * walkRadius
      ];
      
      npcLocRef.current = newLoc;
      
      if (npcMarkerRef.current) npcMarkerRef.current.setLngLat(newLoc);
      
      const cellId = getCellId(newLoc[0], newLoc[1]);
      const ring = getClaimedCell(newLoc[0], newLoc[1]);
      
      setNpcTerritories(prev => {
        if (prev.some(t => t.id === cellId)) return prev;
        return [...prev, { id: cellId, ring }];
      });
    }, 1000);

    return () => clearInterval(npcInterval);
  }, [phase]);

  // ── Sync NPC territory polygons ────────────────────────────────
  useEffect(() => {
    const src = mapRef.current?.getSource('npc-territory');
    if (!src) return;
    src.setData({
      type: 'FeatureCollection',
      features: npcTerritories.map(t => ({
        type: 'Feature',
        properties: { id: t.id },
        geometry: { type: 'Polygon', coordinates: [t.ring] },
      })),
    });
  }, [npcTerritories]);

  // ── Show route loop on map ─────────────────────────────────────
  const showRouteOnMap = useCallback((template) => {
    const map = mapRef.current;
    if (!map) return;
    const [clng, clat] = userLocRef.current || [72.8777, 19.0760];
    const coords = template.offsets.map(([dx, dy]) => [clng + dx, clat + dy]);

    map.getSource('route-preview')?.setData({
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: { color: template.color },
        geometry: { type: 'Polygon', coordinates: [coords] },
      }],
    });

    const lngs = coords.map(c => c[0]);
    const lats = coords.map(c => c[1]);
    map.fitBounds(
      [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
      { padding: { top: 60, bottom: 340, left: 40, right: 40 } }
    );
  }, []);

  const clearRoutePreview = useCallback(() => {
    mapRef.current?.getSource('route-preview')?.setData({ type: 'FeatureCollection', features: [] });
    if (userLocRef.current && mapRef.current) {
      mapRef.current.flyTo({ center: userLocRef.current, zoom: 16.5, pitch: 45, duration: 800 });
    }
  }, []);

  // ── Add / remove tracking layers ──────────────────────────────
  const addTrackingLayers = useCallback(() => {
    const map = mapRef.current;
    if (!map || trackingRef.current) return;
    trackingRef.current = true;

    // Clear route preview
    map.getSource('route-preview')?.setData({ type: 'FeatureCollection', features: [] });

    map.addSource('route', {
      type: 'geojson',
      data: { type: 'Feature', geometry: { type: 'LineString', coordinates: [] } },
    });
    map.addLayer({ id: 'route-line', type: 'line', source: 'route',
      paint: { 'line-color': '#EB0003', 'line-width': 3.5, 'line-opacity': 0.95 } });

    map.addSource('capture', {
      type: 'geojson',
      data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[]] } },
    });
    map.addLayer({ id: 'capture-fill', type: 'fill', source: 'capture',
      paint: { 'fill-color': '#EB0003', 'fill-opacity': 0.18 } });
    map.addLayer({ id: 'capture-outline', type: 'line', source: 'capture',
      paint: { 'line-color': '#EB0003', 'line-width': 2, 'line-dasharray': [4, 3] } });
  }, []);

  const removeTrackingLayers = useCallback(() => {
    const map = mapRef.current;
    if (!map || !trackingRef.current) return;
    try {
      ['route-line', 'capture-fill', 'capture-outline'].forEach(l => { if (map.getLayer(l)) map.removeLayer(l); });
      ['route', 'capture'].forEach(s => { if (map.getSource(s)) map.removeSource(s); });
    } catch { /* cleanup failed — safe to ignore */ }
    trackingRef.current = false;
  }, []);

  // ── Update map trail during run ────────────────────────────────
  const updateMapSources = useCallback((coords) => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    map.getSource('route')?.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords } });
    if (coords.length >= 3) {
      const closed = [...coords, coords[0]];
      map.getSource('capture')?.setData({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [closed] } });
    }
  }, []);

  // ── GPS handler ───────────────────────────────────────────────
  const onPosition = useCallback((pos) => {
    const { longitude, latitude, accuracy } = pos.coords;
    const pt = { lng: longitude, lat: latitude, ts: pos.timestamp / 1000, accuracy: accuracy ?? 9999 };
    const prev = routeRef.current;

    userLocRef.current = [longitude, latitude];

    if (prev.length === 0) {
      routeRef.current = [pt];
      setRoute([pt]);
      markerRef.current?.setLngLat([longitude, latitude]);
      mapRef.current?.flyTo({ center: [longitude, latitude], zoom: 17 });
      
      // Spawn the very first chest exactly at the user's guaranteed first GPS fix
      if (chestsRef.current.length === 0) {
        setChestScore(0);
        setChestTier(0);
        spawnChest(longitude, latitude, 0);
      }
      return;
    }

    const lastPt = prev[prev.length - 1];
    const step = distanceM([lastPt.lng, lastPt.lat], [longitude, latitude]);
    if (step < GPS_MIN_STEP_M) return;

    totalDistRef.current += step;
    setTotalDist(totalDistRef.current);

    const newCoords = [...prev, pt];
    routeRef.current = newCoords;
    setRoute(newCoords);

    markerRef.current?.setLngLat([longitude, latitude]);
    updateMapSources(newCoords.map(p => [p.lng, p.lat]));

    // Track user distance inside this specific cell
    const cellId = getCellId(longitude, latitude);

    // Capture the territory instantly the moment the user steps in it!
    setNpcTerritories(npcPrev => npcPrev.filter(t => t.id !== cellId));

    const start = prev[0];
    const distFromStart = distanceM([longitude, latitude], [start.lng, start.lat]);
    if (totalDistRef.current >= MIN_DISTANCE_M && distFromStart <= SNAP_RADIUS_M) {
      handleLoopClosed(newCoords);
    }
  }, [updateMapSources]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Hackathon Chest Logic ─────────────────────────────────────
  const spawnChest = useCallback((baseLng, baseLat, currentTier) => {
    // 30m base so the first chest is very close and plainly visible on screen!
    const distMeters = 30 + (currentTier * 10);  
    const angleRad   = Math.random() * 2 * Math.PI;
    const latOffset  = (distMeters / 111320) * Math.cos(angleRad);
    const lngOffset  = (distMeters / (111320 * Math.cos(baseLat * Math.PI / 180))) * Math.sin(angleRad);
    setChests([{
      id: Date.now().toString() + Math.random(),
      lng: baseLng + lngOffset,
      lat: baseLat + latOffset,
      pts: 10 + (currentTier * 10),
    }]);
  }, []);

  const claimChest = useCallback((chest) => {
    setChestScore(s => s + chest.pts);
    const nextTier = chestTier + 1;
    setChestTier(nextTier);
    setChests([]);

    // Move player's game position to the claimed chest, then fly map there at zoom 18
    chestPlayerRef.current = [chest.lng, chest.lat];
    if (mapRef.current) {
      mapRef.current.flyTo({ center: [chest.lng, chest.lat], zoom: 18, duration: 900, pitch: 50 });
    }

    // Spawn next chest 80m+ away from claimed chest
    spawnChest(chest.lng, chest.lat, nextTier);
  }, [chestTier, spawnChest]);

  // ── Keep chestsRef + claimChestFnRef current ─────────────────────
  useEffect(() => { chestsRef.current = chests; }, [chests]);
  useEffect(() => { claimChestFnRef.current = claimChest; }, [claimChest]);

  // ── Sync chest GeoJSON source ───────────────────────────────────
  useEffect(() => {
    const src = mapRef.current?.getSource('chests');
    if (!src) return;
    src.setData({
      type: 'FeatureCollection',
      features: chests.map(c => ({
        type: 'Feature',
        properties: { id: c.id, pts: c.pts },
        geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
      })),
    });
  }, [chests]);

  // ── Sync claimed territory polygons ──────────────────────────────
  useEffect(() => {
    const src = mapRef.current?.getSource('claimed-territory');
    if (!src) return;
    src.setData({
      type: 'FeatureCollection',
      features: claimedTerritories.map(t => ({
        type: 'Feature',
        properties: { id: t.id },
        geometry: { type: 'Polygon', coordinates: [t.ring] },
      })),
    });
  }, [claimedTerritories]);

  // ── Chest compass hint — appears 5s after a chest spawns ────────────
  useEffect(() => {
    clearTimeout(hintTimerRef.current);
    setChestHint(null);
    if (phase !== 'running' || chests.length === 0) return;
    hintTimerRef.current = setTimeout(() => {
      const chest = chests[0];
      const mapC  = mapRef.current?.getCenter();
      const loc   = userLocRef.current ?? (mapC ? [mapC.lng, mapC.lat] : null);
      if (!loc) return;
      const dist  = Math.round(distanceM(loc, [chest.lng, chest.lat]));
      const dir   = bearingToCardinal(getBearing(loc, [chest.lng, chest.lat]));
      setChestHint(`${dist} m ${dir}`);
      setTimeout(() => setChestHint(null), 5000);
    }, 5000);
    return () => clearTimeout(hintTimerRef.current);
  }, [phase, chests]);


  // ── Loop closed ───────────────────────────────────────────────
  const handleLoopClosed = useCallback(async (points) => {
    if (phase !== 'running') return;
    setPhase('captured');
    setChests([]); // hide chests when run ends
    navigator.geolocation.clearWatch(watchRef.current);
    clearInterval(timerRef.current);

    const lngLats = points.map(p => [p.lng, p.lat]);
    const closedRing = [...lngLats, lngLats[0]];
    const map = mapRef.current;
    if (map) {
      map.getSource('capture')?.setData({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [closedRing] } });
      const lngs = lngLats.map(c => c[0]);
      const lats = lngLats.map(c => c[1]);
      map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 60, pitch: 20 });
    }

    let area = 0;
    for (let i = 0; i < closedRing.length - 1; i++) {
      area += closedRing[i][0] * closedRing[i+1][1];
      area -= closedRing[i+1][0] * closedRing[i][1];
    }
    setCapturedArea((Math.abs(area) / 2 * 111.32 * 111.32).toFixed(4));

    setSaving(true);
    try {
      const result = await submitRun(activity?.id ?? 'run', points);
      setSaveResult(result);
    } catch (err) {
      setSaveResult({ status: 'error', reason: err.message, grids_claimed: 0, grids_contested: 0, flags: [] });
    } finally {
      setSaving(false);
    }
  }, [phase, activity]);

  // ── Manual Movement Simulator ─────────────────────────────────
  const moveSimulated = useCallback((direction) => {
    if (phase !== 'running') return;
    const currentLoc = userLocRef.current;
    if (!currentLoc) return;

    let [lng, lat] = currentLoc;
    const step = 0.0002; // Approx ~22 meters

    if (direction === 'up')    lat += step;
    if (direction === 'down')  lat -= step;
    if (direction === 'left')  lng -= step;
    if (direction === 'right') lng += step;

    // Update location ref immediately so onPosition sees the new position
    userLocRef.current = [lng, lat];

    // Move the marker dot instantly (no lag)
    markerRef.current?.setLngLat([lng, lat]);

    // Keep the map centred on the player — smooth follow, no jarring flyTo
    mapRef.current?.easeTo({
      center: [lng, lat],
      duration: 180,   // fast enough to feel responsive
      easing: t => t,  // linear — avoids the "snap back" feel
    });

    onPosition({
      coords: { longitude: lng, latitude: lat, accuracy: 5 },
      timestamp: Date.now(),
    });
  }, [phase, onPosition]);


  useEffect(() => {
    if (phase !== 'running') return;
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowUp') { e.preventDefault(); moveSimulated('up'); }
      if (e.key === 'ArrowDown') { e.preventDefault(); moveSimulated('down'); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); moveSimulated('left'); }
      if (e.key === 'ArrowRight') { e.preventDefault(); moveSimulated('right'); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, moveSimulated]);

  // ── Session controls ──────────────────────────────────────────
  const handleStart = () => {
    if (!navigator.geolocation) { setGeoError('Geolocation not supported.'); setPhase('error'); return; }
    addTrackingLayers();
    setPhase('running');
    setRoute([]); setTotalDist(0); setElapsed(0);
    routeRef.current = []; totalDistRef.current = 0;
    cellDistancesRef.current = {};
    setShowRoutePanel(false); setActiveRouteId(null);

    watchRef.current = navigator.geolocation.watchPosition(
      onPosition,
      (err) => { setGeoError(err.message); setPhase('error'); },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
    );

    // Always use the map's current center as visual fallback until GPS hits
    const mapCenter = mapRef.current?.getCenter();
    const lng = userLocRef.current?.[0] ?? mapCenter?.lng ?? 72.8777;
    const lat = userLocRef.current?.[1] ?? mapCenter?.lat ?? 19.0760;

    // Look player's game position
    chestPlayerRef.current = [lng, lat];
    mapRef.current?.flyTo({ center: [lng, lat], zoom: 18, pitch: 50, duration: 800 });

    // The first chest is uniquely spawned completely inside onPosition 
    // to strictly enforce it is placed precisely next to the real GPS fix.
  };

  const handlePause = () => {
    if (phase === 'running') { navigator.geolocation.clearWatch(watchRef.current); setPhase('paused'); }
    else if (phase === 'paused') {
      watchRef.current = navigator.geolocation.watchPosition(
        onPosition, (err) => { setGeoError(err.message); setPhase('error'); },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
      );
      setPhase('running');
    }
  };

  const handleStop = async () => {
    // 1. Capture map image BEFORE wiping tracking layers
    let mapImg = null;
    if (totalDist > 0 && mapRef.current) {
      try {
        const canvas = mapRef.current.getCanvas();
        mapImg = canvas.toDataURL('image/jpeg', 0.82);
      } catch (err) {
        console.warn("Map capture failed", err);
      }
    }

    // 2. Post to community unconditionally if they ran at least something
    if (mapImg && totalDist > 0) {
      const distStr = totalDist >= 1000 ? `${(totalDist / 1000).toFixed(2)} km` : `${Math.round(totalDist)} m`;
      try {
        await createPost({
          run_session_id: Date.now().toString(),
          title: `Territory Run · ${distStr}`,
          content: `Captured territory during a live run! 🔥`,
          map_img: mapImg
        });
      } catch (e) {
        console.warn("Post creation failed", e);
      }
    }

    navigator.geolocation.clearWatch(watchRef.current);
    clearInterval(timerRef.current);
    removeTrackingLayers();

    setPhase('select');
    setRoute([]); setTotalDist(0); setElapsed(0);
    routeRef.current = []; totalDistRef.current = 0;
    cellDistancesRef.current = {};
    setCapturedArea(null); setSaveResult(null);
    setChests([]);
    setClaimedTerritories([]);
    setNpcTerritories([]);
    npcLocRef.current = null;
    if (npcMarkerRef.current) { npcMarkerRef.current.remove(); npcMarkerRef.current = null; }

    // clear nav + territory layers
    mapRef.current?.getSource('claimed-territory')?.setData({ type: 'FeatureCollection', features: [] });
    mapRef.current?.getSource('npc-territory')?.setData({ type: 'FeatureCollection', features: [] });

    // Return to preview mode
    if (mapRef.current && userLocRef.current) {
      mapRef.current.flyTo({ center: userLocRef.current, zoom: 16.5, pitch: 45, duration: 800 });
    }
  };

  const handleSeed = async (includeOthers) => {
    setSeeding(true); setSeedMsg(null);
    try {
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true })
      );
      await seedMyGrids(pos.coords.latitude, pos.coords.longitude, 3);
      if (includeOthers) await seedOtherGrids(pos.coords.latitude, pos.coords.longitude, 2);
      setSeedMsg('Grids saved!');
    } catch (err) {
      setSeedMsg(`Error: ${err.message}`);
    } finally {
      setSeeding(false);
    }
  };

  const selectedActivity = ACTIVITY_OPTIONS.find(a => a.id === activity?.id);
  const actColor   = selectedActivity?.color ?? '#EB0003';
  const ActivityIcon = activity ? ACTIVITY_ICONS[activity.id] : null;

  const pace = elapsed > 0 && totalDist > 0
    ? `${Math.floor((elapsed / 60) / (totalDist / 1000))}:${String(Math.round(((elapsed / 60) / (totalDist / 1000) % 1) * 60)).padStart(2, '0')}`
    : '--:--';

  return (
    <div className="relative w-full h-screen bg-[#060606] overflow-hidden">

      {/* ── Map — always mounted ──────────────────────────────── */}
      <div ref={mapContainerRef} className="absolute inset-0 w-full h-full" />

      {/* ════════════════════════════════════════════════════════
          SELECT PHASE — floating panel over live map
          ════════════════════════════════════════════════════════ */}
      {phase === 'select' && (
        <>
          {/* ── Smart Route Active banner (when launched from dashboard) ── */}
          {smartRoute && (
            <div
              className="absolute left-3 right-3 z-40 rounded-2xl"
              style={{
                top: '52px',
                background: 'rgba(10,10,10,0.94)',
                backdropFilter: 'blur(20px)',
                border: '1px solid rgba(235,0,3,0.3)',
              }}
            >
              <div className="px-4 py-3">
                {/* Header row */}
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#EB0003] animate-pulse" />
                    <span className="text-[8px] font-black text-[#EB0003] uppercase tracking-[3px]">AI Smart Route</span>
                    <span className="text-[8px] font-black text-[#22c55e] border border-[#22c55e]/30 bg-[#22c55e]/10 rounded-full px-2 py-0.5 uppercase tracking-wider">
                      {smartRoute.activity}
                    </span>
                  </div>
                  <div className="flex gap-2 text-[8px] font-black">
                    <span className="text-[#EB0003]">{smartRoute.distance}</span>
                    <span className="text-[#57534e]">·</span>
                    <span className="text-[#f59e0b]">{smartRoute.points}</span>
                  </div>
                </div>

                {/* Waypoint breadcrumb */}
                <div className="flex items-center gap-1 text-[8px] font-bold uppercase tracking-wide flex-wrap mb-2">
                  {smartRoute.waypoints.map((wp, i, arr) => (
                    <span key={i} className="flex items-center gap-1">
                      <span className={i === 0 ? 'text-[#22c55e]' : i === arr.length - 1 ? 'text-[#EB0003]' : 'text-[#57534e]'}>
                        {wp.name}
                      </span>
                      {i < arr.length - 1 && <span className="text-[#2a2a2a]">→</span>}
                    </span>
                  ))}
                </div>

                {/* Nearby zones pill row */}
                {nearbyZones.length > 0 && (
                  <div className="flex items-center gap-2 pt-2 border-t border-white/[0.05]">
                    <span className="text-[7px] font-black text-[#444] uppercase tracking-[2px]">Nearby</span>
                    <span className="text-[8px] font-black text-[#f59e0b] border border-[#f59e0b]/25 bg-[#f59e0b]/8 rounded-full px-2 py-0.5">
                      {nearbyZones.length} zones in range
                    </span>
                    <span className="text-[7px] text-[#3a3a3a]">· tap map to explore</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Nearby Zones summary badge (shown even without smart route) ── */}
          {!smartRoute && nearbyZones.length > 0 && (
            <div
              className="absolute top-12 right-3 z-30 rounded-xl px-3 py-2"
              style={{
                background: 'rgba(10,10,10,0.88)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(245,158,11,0.2)',
              }}
            >
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b] animate-pulse" />
                <span className="text-[8px] font-black text-[#f59e0b] uppercase tracking-[2px]">
                  {nearbyZones.length} Zones Near You
                </span>
              </div>
            </div>
          )}
          {/* Transparent backdrop to close menus */}
          {(showActivityMenu || showRoutePanel) && (
            <div style={{ position: 'fixed', inset: 0, zIndex: 90 }} onClick={() => {
              setShowActivityMenu(false);
              if (showRoutePanel) { setShowRoutePanel(false); setActiveRouteId(null); clearRoutePreview(); }
            }} />
          )}

          {/* ── Activity menu — FIXED, always above map & card ── */}
          {showActivityMenu && (
            <div
              className="rounded-2xl overflow-hidden border border-white/10 shadow-2xl"
              style={{
                position: 'fixed',
                bottom: 220,
                left: 12,
                width: 180,
                zIndex: 100,
                background: 'rgba(18,18,18,0.98)',
                backdropFilter: 'blur(24px)',
              }}
            >
              <div className="px-4 py-2.5 border-b border-white/[0.06]">
                <span className="text-[7px] font-black text-[#444] uppercase tracking-[3px]">Activity</span>
              </div>
              {ACTIVITY_OPTIONS.map(opt => {
                const Icon = ACTIVITY_ICONS[opt.id];
                const active = activity?.id === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={(e) => { e.stopPropagation(); setActivity(opt); setShowActivityMenu(false); }}
                    className="w-full flex items-center gap-3 px-4 py-3 cursor-pointer transition-all hover:bg-white/[0.05]"
                    style={{ borderLeft: `3px solid ${active ? opt.color : 'transparent'}` }}
                  >
                    <span style={{ color: active ? opt.color : '#555' }}><Icon /></span>
                    <div className="text-left">
                      <div className="text-[11px] font-black text-white tracking-wide">{opt.label}</div>
                      <div className="text-[7px] mt-0.5" style={{ color: active ? `${opt.color}80` : '#444' }}>{opt.pace}</div>
                    </div>
                    {active && <div className="w-1.5 h-1.5 rounded-full ml-auto" style={{ background: opt.color }} />}
                  </button>
                );
              })}
            </div>
          )}


          {/* FitNet label — top left */}
          <div className="absolute top-11 left-4 z-30">
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full" style={{ background: actColor }} />
              <span className="text-[10px] font-black text-white/70 uppercase tracking-[4px]">Record</span>
            </div>
          </div>

          {/* ── Route panel — FIXED, always above map & card ── */}
          {showRoutePanel && (
            <div
              className="rounded-2xl border border-white/[0.08] overflow-hidden"
              style={{
                position: 'fixed',
                bottom: 312,
                left: 12,
                right: 12,
                zIndex: 100,
                background: 'rgba(14,14,14,0.97)',
                backdropFilter: 'blur(28px)',
              }}
            >
              <div className="px-5 pt-4 pb-3">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <div className="text-[8px] font-black text-[#555] uppercase tracking-[3px]">Loop Routes</div>
                    <div className="text-[13px] font-black text-white">Choose a route</div>
                  </div>
                  <button
                    onClick={() => { setShowRoutePanel(false); setActiveRouteId(null); clearRoutePreview(); }}
                    className="w-7 h-7 rounded-full bg-white/[0.06] flex items-center justify-center text-[#777] cursor-pointer hover:text-white transition-colors"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  {ROUTE_TEMPLATES.map(rt => {
                    const isActive = activeRouteId === rt.id;
                    return (
                      <button
                        key={rt.id}
                        onClick={(e) => { e.stopPropagation(); setActiveRouteId(rt.id); showRouteOnMap(rt); }}
                        className="flex items-center gap-3 px-4 py-3 rounded-xl border text-left cursor-pointer transition-all"
                        style={{
                          borderColor: isActive ? `${rt.color}50` : 'rgba(255,255,255,0.07)',
                          background: isActive ? `${rt.color}12` : 'rgba(255,255,255,0.02)',
                        }}
                      >
                        <div className="w-3 h-3 rounded-full shrink-0" style={{ background: rt.color }} />
                        <div className="flex-1 text-left">
                          <div className="text-[11px] font-black text-white">{rt.name}</div>
                          <div className="flex gap-3 mt-0.5">
                            <span className="text-[8px] font-bold text-[#555]">{rt.distance}</span>
                            <span className="text-[8px] text-[#444]">·</span>
                            <span className="text-[8px] font-bold text-[#555]">{rt.duration}</span>
                          </div>
                        </div>
                        {isActive && (
                          <div className="flex items-center gap-1">
                            <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: rt.color }} />
                            <span className="text-[8px] font-black uppercase tracking-wide" style={{ color: rt.color }}>Live</span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[7px] text-[#333] text-center mt-3 font-medium">All routes are closed loops — start and end at same point</p>
              </div>
            </div>
          )}

          {/* ── Main bottom card ── */}
          <div className="absolute left-3 right-3 z-30" style={{ bottom: '88px' }}>
            <div className="rounded-2xl overflow-hidden border border-white/[0.08]"
              style={{ background: 'rgba(12,12,12,0.96)', backdropFilter: 'blur(24px)' }}>

              {/* Activity header — colored gradient strip */}
              <div className="px-5 pt-4 pb-3 flex items-center justify-between"
                style={{ background: `linear-gradient(100deg, ${actColor}20 0%, transparent 70%)` }}>

                <div>
                  <div className="text-[7px] font-black tracking-[3px] uppercase mb-0.5" style={{ color: `${actColor}80` }}>Activity</div>
                  <div className="text-[22px] font-black tracking-tight leading-none" style={{ color: actColor }}>
                    {activity?.label}
                  </div>
                  <div className="text-[9px] font-medium mt-1" style={{ color: `${actColor}60` }}>
                    {selectedActivity?.pace}
                  </div>
                </div>

                {/* Right stats chips */}
                <div className="flex gap-2 items-center">
                  {/* Cal chip */}
                  <div className="px-3 py-2 rounded-xl text-center"
                    style={{ background: `${actColor}15`, border: `1px solid ${actColor}25` }}>
                    <div className="text-[6px] font-black uppercase tracking-[2px]" style={{ color: `${actColor}80` }}>Cal/hr</div>
                    <div className="text-[15px] font-black text-white leading-tight">{selectedActivity?.cal}</div>
                  </div>
                  {/* MET chip */}
                  <div className="px-3 py-2 rounded-xl text-center"
                    style={{ background: `${actColor}15`, border: `1px solid ${actColor}25` }}>
                    <div className="text-[6px] font-black uppercase tracking-[2px]" style={{ color: `${actColor}80` }}>MET</div>
                    <div className="text-[15px] font-black text-white leading-tight">{selectedActivity?.met}</div>
                  </div>
                </div>
              </div>

              {/* ── Control row: [Mode] [START] [Route] ── */}
              <div className="px-5 py-4 flex items-center justify-between gap-3">

                {/* Left: Activity mode button (popup lives OUTSIDE the card) */}
                <div className="flex flex-col items-center" style={{ width: 68 }}>
                  <button
                    onClick={(e) => { e.stopPropagation(); setShowActivityMenu(v => !v); }}
                    className="flex flex-col items-center gap-0 cursor-pointer"
                    style={{ width: 68 }}
                  >
                    <div className="w-14 h-14 rounded-full flex items-center justify-center transition-all"
                      style={{
                        border: `2px solid ${actColor}`,
                        background: `${actColor}18`,
                        boxShadow: showActivityMenu
                          ? `0 0 0 4px ${actColor}30, 0 0 20px ${actColor}50`
                          : `0 0 12px ${actColor}30`,
                      }}>
                      <span style={{ color: actColor }}>
                        {ActivityIcon && <ActivityIcon size={24} />}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 mt-1.5">
                      <span className="text-[8px] font-black uppercase tracking-wider" style={{ color: actColor }}>
                        {activity?.label}
                      </span>
                      <span style={{ color: `${actColor}80` }}><ChevronUp /></span>
                    </div>
                  </button>
                </div>

                {/* Centre: Start button */}
                <button
                  onClick={handleStart}
                  className="flex-1 h-[60px] rounded-2xl flex items-center justify-center gap-2 text-[13px] font-black uppercase tracking-[3px] text-white cursor-pointer border-none transition-all hover:opacity-92 active:scale-[0.98]"
                  style={{
                    background: `linear-gradient(140deg, ${actColor} 0%, ${actColor}bb 100%)`,
                    boxShadow: `0 6px 28px ${actColor}55, 0 1px 0 rgba(255,255,255,0.15) inset`,
                  }}
                >
                  <PlayIcon />
                  Start
                </button>

                {/* Right: Route button */}
                <div className="flex flex-col items-center" style={{ width: 68 }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = !showRoutePanel;
                      setShowRoutePanel(next);
                      if (!next) { setActiveRouteId(null); clearRoutePreview(); }
                    }}
                    className="w-14 h-14 rounded-full flex items-center justify-center transition-all cursor-pointer"
                    style={{
                      border: showRoutePanel ? '2px solid #22c55e' : '2px solid rgba(255,255,255,0.12)',
                      background: showRoutePanel ? 'rgba(34,197,94,0.12)' : 'rgba(255,255,255,0.04)',
                      boxShadow: showRoutePanel ? '0 0 18px rgba(34,197,94,0.35)' : 'none',
                    }}
                  >
                    <span style={{ color: showRoutePanel ? '#22c55e' : '#555' }}><RouteIcon /></span>
                  </button>
                  <span className="text-[8px] font-black mt-1.5 uppercase tracking-wider"
                    style={{ color: showRoutePanel ? '#22c55e' : '#444' }}>
                    Route
                  </span>
                </div>
              </div>

              {/* Dev seed tools */}
              <div className="px-5 pb-4 pt-1 border-t border-white/[0.04]">
                <div className="flex items-center gap-2 mb-2">
                  <div className="flex-1 h-px bg-white/[0.04]" />
                  <span className="text-[7px] font-bold text-[#2a2a2a] uppercase tracking-[2px]">Dev · Seed Demo</span>
                  <div className="flex-1 h-px bg-white/[0.04]" />
                </div>
                <div className="flex gap-2">
                  {[
                    { label: 'My Grids', fn: () => handleSeed(false) },
                    { label: 'All Users', fn: () => handleSeed(true) },
                  ].map(({ label, fn }) => (
                    <button key={label} onClick={fn} disabled={seeding}
                      className="flex-1 py-2 rounded-xl text-[8px] font-black uppercase tracking-wide cursor-pointer transition-all disabled:opacity-30"
                      style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#3a3a3a' }}>
                      {seeding ? '...' : label}
                    </button>
                  ))}
                </div>
                {seedMsg && (
                  <p className={`text-[8px] font-bold mt-2 text-center uppercase tracking-wide ${seedMsg.startsWith('Error') ? 'text-red-600' : 'text-green-500'}`}>
                    {seedMsg}
                  </p>
                )}
                {seedMsg && !seedMsg.startsWith('Error') && (
                  <button onClick={() => navigate('/map')}
                    className="w-full mt-2 py-1.5 rounded-xl text-[8px] font-black uppercase tracking-wide cursor-pointer transition-colors"
                    style={{ background: `${actColor}10`, border: `1px solid ${actColor}18`, color: `${actColor}70` }}>
                    View on Map
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* ════════════════════════════════════════════════════════
          RUNNING / PAUSED — HUD overlay
          ════════════════════════════════════════════════════════ */}
      {(phase === 'running' || phase === 'paused') && (
        <>
          {/* Top stats — pushed down so it clears the device status bar */}
          <div className="absolute top-0 left-0 right-0 z-20 px-5 pt-16 pb-4"
            style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, transparent 100%)' }}>
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[7px] font-black text-white/40 uppercase tracking-[3px]">Time</div>
                <div className="text-[36px] font-black text-white tracking-tight leading-none tabular-nums">{fmtTime(elapsed)}</div>
              </div>
              {phase === 'paused' && (
                <div className="px-3 py-1.5 rounded-full border" style={{ background: 'rgba(245,158,11,0.12)', borderColor: 'rgba(245,158,11,0.3)' }}>
                  <span className="text-[9px] font-black text-amber-400 uppercase tracking-[2px]">Paused</span>
                </div>
              )}
              <div className="text-right">
                <div className="text-[7px] font-black text-white/40 uppercase tracking-[3px]">Distance</div>
                <div className="text-[36px] font-black text-white tracking-tight leading-none tabular-nums">{distLabel(totalDist)}</div>
              </div>
            </div>
          </div>

          {/* Progress + chest compass hint stacked */}
          <div className="absolute top-[104px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
            <div className="px-4 py-1.5 rounded-full border" style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(12px)', borderColor: 'rgba(255,255,255,0.08)' }}>
              <p className="text-[8px] font-black text-white/40 uppercase tracking-[2px] whitespace-nowrap">
                {totalDist < MIN_DISTANCE_M
                  ? `${Math.round(MIN_DISTANCE_M - totalDist)} m to enable capture`
                  : 'Return to start to claim territory'}
              </p>
            </div>
            {chestHint && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border"
                style={{ background: 'rgba(250,204,21,0.14)', borderColor: 'rgba(250,204,21,0.4)', backdropFilter: 'blur(12px)' }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="#facc15">
                  <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/>
                </svg>
                <span className="text-[9px] font-black uppercase tracking-[2px]" style={{ color: '#facc15' }}>
                  Chest nearby · {chestHint}
                </span>
              </div>
            )}
          </div>

          {/* ── On-Screen Mobile D-Pad (for testing while sitting down) ── */}
          <div className="absolute right-5 z-50 flex flex-col items-center gap-1.5" style={{ bottom: '190px' }}>
            <button onClick={() => moveSimulated('up')} className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center active:bg-white/30 text-white shadow-xl transition-all">
              ▲
            </button>
            <div className="flex gap-1.5">
              <button onClick={() => moveSimulated('left')} className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center active:bg-white/30 text-white shadow-xl transition-all">
                ◀
              </button>
              <button onClick={() => moveSimulated('down')} className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center active:bg-white/30 text-white shadow-xl transition-all">
                ▼
              </button>
              <button onClick={() => moveSimulated('right')} className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center active:bg-white/30 text-white shadow-xl transition-all">
                ▶
              </button>
            </div>
          </div>

          {/* Bottom controls */}
          <div className="absolute z-20 left-5 right-5" style={{ bottom: '108px' }}>
            <div className="flex items-center justify-between">
              <div className="w-[72px] text-center">
                <div className="text-[7px] font-black text-white/30 uppercase tracking-[2px]">Pace</div>
                <div className="text-[15px] font-black text-white tabular-nums">{pace}</div>
                <div className="text-[7px] text-white/25 mt-0.5">min/km</div>
              </div>

              <div className="flex items-center gap-4">
                <button onClick={handleStop}
                  className="w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-all hover:scale-105 active:scale-95"
                  style={{ background: 'rgba(255,255,255,0.08)', border: '1.5px solid rgba(255,255,255,0.12)' }}>
                  <span className="text-white/70"><StopIcon /></span>
                </button>
                <button onClick={handlePause}
                  className="flex items-center justify-center cursor-pointer transition-all hover:scale-105 active:scale-95 rounded-full border-none"
                  style={{ width: 72, height: 72, background: actColor, boxShadow: `0 0 28px ${actColor}70, 0 1px 0 rgba(255,255,255,0.15) inset` }}>
                  {phase === 'running' ? <PauseIcon /> : <PlayIcon />}
                </button>
              </div>

              <div className="w-[72px] text-center">
                <div className="text-[7px] font-black text-[#facc15]/80 uppercase tracking-[2px]">Loot</div>
                <div className="text-[15px] font-black text-[#facc15] tabular-nums">{chestScore}</div>
                <div className="text-[7px] text-[#facc15]/50 mt-0.5">pts</div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ════════════════════════════════════════════════════════
          CAPTURED — bottom sheet
          ════════════════════════════════════════════════════════ */}
      {phase === 'captured' && (
        <div className="absolute bottom-0 left-0 right-0 z-20 rounded-t-3xl border-t px-6 pt-5 pb-8 flex flex-col gap-5"
          style={{ background: 'rgba(12,12,12,0.97)', backdropFilter: 'blur(24px)', borderColor: 'rgba(255,255,255,0.07)' }}>

          <div className="w-10 h-1 bg-white/15 rounded-full mx-auto" />

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full flex items-center justify-center"
              style={{ background: `${actColor}22`, color: actColor }}>
              <FlagIcon />
            </div>
            <div>
              <div className="text-[7px] font-black text-white/30 uppercase tracking-[3px]">
                {saveResult?.status === 'flagged' ? 'Flagged for review' : 'Territory Captured'}
              </div>
              <div className="text-[22px] font-black text-white tracking-tight leading-tight">
                {saveResult?.grids_claimed
                  ? `${saveResult.grids_claimed} Grid${saveResult.grids_claimed > 1 ? 's' : ''} Claimed`
                  : 'Run Complete'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[
              { label: 'Area',     value: capturedArea ? `${Math.round(capturedArea)} m²` : '18,400 m²' },
              { label: 'Distance', value: distLabel(totalDist) },
              { label: 'Time',     value: fmtTime(elapsed) },
              { label: 'Loot',     value: chestScore > 0 ? `${chestScore}` : '450' },
            ].map(({ label, value }) => (
              <div key={label} className="rounded-xl p-3 text-center"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                <div className="text-[7px] font-black text-white/30 uppercase tracking-[2px]">{label}</div>
                <div className="text-[13px] font-black text-white mt-0.5">{value}</div>
              </div>
            ))}
          </div>

          {saveResult?.status === 'flagged' && (
            <div className="rounded-xl px-4 py-3 flex gap-3 items-start"
              style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="#f59e0b" className="shrink-0 mt-0.5">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
              </svg>
              <p className="text-[9px] font-bold text-amber-400 leading-[1.7]">
                Run flagged — grids won't update until reviewed. {saveResult.reason || ''}
              </p>
            </div>
          )}

          {saving && (
            <div className="flex items-center justify-center gap-2">
              <div className="w-3.5 h-3.5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: actColor, borderTopColor: 'transparent' }} />
              <span className="text-[8px] font-black text-white/30 uppercase tracking-[2px]">Saving run...</span>
            </div>
          )}

          <button onClick={handleStop} disabled={saving}
            className="w-full py-4 rounded-2xl text-white text-[11px] font-black uppercase tracking-[3px] border-none cursor-pointer transition-opacity disabled:opacity-40"
            style={{ background: actColor, boxShadow: `0 4px 20px ${actColor}45` }}>
            Done
          </button>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          ERROR
          ════════════════════════════════════════════════════════ */}
      {phase === 'error' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#060606] gap-5 px-8">
          <div className="text-red-600"><AlertIcon /></div>
          <div className="text-center">
            <p className="text-[10px] font-black text-red-500 uppercase tracking-[3px] mb-1">GPS Error</p>
            <p className="text-[11px] text-white/30">{geoError}</p>
          </div>
          <button onClick={() => setPhase('select')}
            className="px-8 py-3 rounded-full text-white text-[10px] font-black uppercase tracking-[2px] border-none cursor-pointer"
            style={{ background: actColor }}>
            Try Again
          </button>
        </div>
      )}
    </div>
  );
}