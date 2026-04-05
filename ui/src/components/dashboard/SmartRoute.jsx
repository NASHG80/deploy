import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Crosshair, Sparkles, AlertTriangle, RotateCcw,
  Brain, Target, Flame, Droplets, Map, ChevronDown, ChevronUp,
  Dumbbell, Moon, Zap, TrendingUp, Shield,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import MiniMap, { useMapContext } from './MiniMap';
import { getToken } from '../../services/authApi';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

/* ─────────────────────────────────────────────────────────────────────────────
   GEO → PIXEL (Web Mercator)
───────────────────────────────────────────────────────────────────────────── */
function lngLatToPixel(lng, lat, centerLng, centerLat, zoom, imgW, imgH) {
  const scale = 256 * Math.pow(2, zoom);
  const xC = ((centerLng + 180) / 360) * scale;
  const yC = ((1 - Math.log(Math.tan((centerLat * Math.PI) / 180) + 1 / Math.cos((centerLat * Math.PI) / 180)) / Math.PI) / 2) * scale;
  const xP = ((lng + 180) / 360) * scale;
  const yP = ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * scale;
  return [imgW / 2 + (xP - xC), imgH / 2 + (yP - yC)];
}

/* ─────────────────────────────────────────────────────────────────────────────
   GEOCODING — Nominatim (OpenStreetMap, free, no key)
───────────────────────────────────────────────────────────────────────────── */
const geocodeCache = {};

async function geocodePlace(name, cityHint = 'Mumbai, India') {
  const cacheKey = `${name}|${cityHint}`;
  if (geocodeCache[cacheKey]) return geocodeCache[cacheKey];

  const query = encodeURIComponent(`${name}, ${cityHint}`);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${query}&format=json&limit=1`,
      { headers: { 'User-Agent': 'FitNet-SmartRoute/1.0' } }
    );
    const data = await res.json();
    if (data?.length) {
      const result = { lng: parseFloat(data[0].lon), lat: parseFloat(data[0].lat) };
      geocodeCache[cacheKey] = result;
      return result;
    }
  } catch { /* geocode failed — return null */ }
  return null;
}

/* ─────────────────────────────────────────────────────────────────────────────
   HELPERS
───────────────────────────────────────────────────────────────────────────── */
function centroid(coords) {
  if (!coords.length) return { lng: 72.8427, lat: 19.0760 };
  const lng = coords.reduce((s, c) => s + c.lng, 0) / coords.length;
  const lat = coords.reduce((s, c) => s + c.lat, 0) / coords.length;
  return { lng, lat };
}

function boundsZoom(coords) {
  if (coords.length < 2) return 13;
  const lngs = coords.map(c => c.lng);
  const lats = coords.map(c => c.lat);
  const dLng = Math.max(...lngs) - Math.min(...lngs);
  const dLat = Math.max(...lats) - Math.min(...lats);
  const span = Math.max(dLng, dLat * 1.5);
  if (span < 0.01) return 14;
  if (span < 0.03) return 13;
  if (span < 0.07) return 12;
  if (span < 0.15) return 11;
  if (span < 0.4)  return 10;
  return 9;
}

/* ─────────────────────────────────────────────────────────────────────────────
   ROUTE OVERLAY — draws the actual geocoded path as SVG
───────────────────────────────────────────────────────────────────────────── */
function RouteOverlay({ coords }) {
  const ctx = useMapContext();
  if (!ctx || !coords?.length) return null;
  const { center, zoom, width, height } = ctx;
  const [cLng, cLat] = center;

  const pixels = coords.map(({ lng, lat }) =>
    lngLatToPixel(lng, lat, cLng, cLat, zoom, width, height)
  );
  const polyline = pixels.map(([x, y]) => `${x},${y}`).join(' ');

  return (
    <svg
      className="absolute inset-0 w-full h-full"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
    >
      <polyline
        points={polyline}
        fill="none"
        stroke="#EB0003"
        strokeWidth={8}
        strokeOpacity={0.18}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points={polyline}
        fill="none"
        stroke="#EB0003"
        strokeWidth={2.5}
        strokeOpacity={0.95}
        strokeDasharray="6 5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {pixels.map(([x, y], i) => (
        <g key={i}>
          <circle
            cx={x} cy={y}
            r={i === 0 || i === pixels.length - 1 ? 8 : 5}
            fill={i === 0 ? '#22c55e' : i === pixels.length - 1 ? '#EB0003' : '#ff6666'}
            stroke="white"
            strokeWidth={1.5}
            opacity={0.95}
          />
          {(i === 0 || i === pixels.length - 1) && (
            <circle
              cx={x} cy={y}
              r={12}
              fill="none"
              stroke={i === 0 ? '#22c55e' : '#EB0003'}
              strokeWidth={1}
              opacity={0.4}
            />
          )}
        </g>
      ))}
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   INTENSITY BADGE
───────────────────────────────────────────────────────────────────────────── */
function IntensityBadge({ intensity }) {
  const cfg = {
    High:   { color: '#EB0003', bg: 'rgba(235,0,3,0.12)',   border: 'rgba(235,0,3,0.3)',   icon: <Flame size={9} /> },
    Medium: { color: '#f59e0b', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.3)', icon: <Zap size={9} /> },
    Low:    { color: '#22c55e', bg: 'rgba(34,197,94,0.12)',  border: 'rgba(34,197,94,0.3)',  icon: <TrendingUp size={9} /> },
    Rest:   { color: '#6b7280', bg: 'rgba(107,114,128,0.12)', border: 'rgba(107,114,128,0.3)', icon: <Moon size={9} /> },
  };
  const c = cfg[intensity] || cfg.Medium;
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider"
      style={{ color: c.color, background: c.bg, border: `1px solid ${c.border}` }}
    >
      {c.icon} {intensity}
    </span>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   PERSONALIZED PLAN PANEL
───────────────────────────────────────────────────────────────────────────── */
function PersonalizedPlanPanel({ plan, loading, error, onGenerate }) {
  const focusIcons = { Endurance: <TrendingUp size={12} />, Recovery: <Moon size={12} />, Speed: <Zap size={12} />, Strength: <Dumbbell size={12} />, 'Zone Capture': <Target size={12} />, Defense: <Shield size={12} /> };

  return (
    <div className="relative flex flex-col gap-5 bg-gradient-to-br from-[#0d1117] to-[#0a0f1a] rounded-[28px] p-6 border border-[#4f46e5]/20 hover:border-[#4f46e5]/40 transition-colors shadow-xl overflow-hidden mt-1">
      {/* Background glow */}
      <div className="absolute top-[-20%] right-[-10%] w-56 h-56 bg-[#4f46e5] rounded-full blur-[130px] opacity-[0.08] pointer-events-none" />
      <div className="absolute bottom-[-15%] left-[-5%] w-40 h-40 bg-[#7c3aed] rounded-full blur-[100px] opacity-[0.06] pointer-events-none" />

      {/* Header */}
      <div className="relative z-10 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#4f46e5]/25 to-[#7c3aed]/10 flex items-center justify-center border border-[#4f46e5]/30">
          <Brain size={17} className="text-[#818cf8]" />
        </div>
        <div>
          <h3 className="text-[13px] font-black text-white uppercase tracking-widest">Groq Personalized Plan</h3>
          <p className="text-[10px] text-[#6b7280] font-medium mt-0.5">
            {loading
              ? 'Analysing your profile & run history with Groq…'
              : plan
              ? 'LLaMA-3.3-70b · Tailored to your stats & history'
              : 'Generate a route first, then unlock your weekly plan'}
          </p>
        </div>
        {loading && (
          <div className="ml-auto w-4 h-4 border-2 border-[#818cf8] border-t-transparent rounded-full animate-spin shrink-0" />
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="relative z-10 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-2 text-[11px] text-red-400 font-medium flex items-center gap-2">
          <AlertTriangle size={13} /> {error}
        </div>
      )}

      {/* No plan yet */}
      {!plan && !loading && !error && (
        <div className="relative z-10 flex flex-col items-center gap-3 py-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#4f46e5]/10 border border-[#4f46e5]/20 flex items-center justify-center">
            <Brain size={22} className="text-[#818cf8] opacity-50" />
          </div>
          <p className="text-[11px] text-[#4b5563] font-medium max-w-[240px] leading-relaxed">
            Generate a Smart Route above, then click <span className="text-[#818cf8] font-bold">Generate Plan</span> to get your AI-powered weekly fitness program.
          </p>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div className="relative z-10 flex flex-col gap-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-10 rounded-xl bg-white/[0.03] animate-pulse border border-white/[0.04]" />
          ))}
        </div>
      )}

      {/* Plan content */}
      {plan && !loading && (
        <div className="relative z-10 flex flex-col gap-4">

          {/* Summary */}
          <div className="bg-white/[0.03] rounded-2xl px-4 py-3 border border-white/[0.05]">
            <div className="flex items-start gap-2.5">
              <Sparkles size={13} className="text-[#818cf8] shrink-0 mt-0.5" />
              <p className="text-[11px] text-[#9ca3af] leading-relaxed italic">{plan.summary}</p>
            </div>
          </div>

          {/* Weekly Goal */}
          <div className="flex items-center gap-3 bg-gradient-to-r from-[#4f46e5]/10 to-transparent rounded-xl px-4 py-3 border border-[#4f46e5]/20">
            <Target size={15} className="text-[#818cf8] shrink-0" />
            <div>
              <div className="text-[9px] font-black text-[#6b7280] uppercase tracking-wider mb-0.5">Weekly Goal</div>
              <div className="text-[12px] font-black text-white">{plan.weekly_goal}</div>
            </div>
          </div>

          {/* Focus Areas */}
          {plan.focus_areas?.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {plan.focus_areas.map((f, i) => (
                <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#4f46e5]/10 text-[#818cf8] border border-[#4f46e5]/25">
                  {focusIcons[f] || <Zap size={10} />} {f}
                </span>
              ))}
            </div>
          )}

          {/* 7-Day Schedule */}
          <div className="flex flex-col gap-1">
            <div className="text-[9px] font-black text-[#6b7280] uppercase tracking-widest mb-2 flex items-center gap-2">
              <div className="w-1 h-3 bg-[#4f46e5] rounded-full" />
              7-Day Schedule
            </div>
            <div className="flex flex-col gap-1.5">
              {plan.daily_plans.map((day, i) => (
                <div
                  key={i}
                  className="group grid gap-2 rounded-xl px-3 py-2.5 border border-white/[0.04] bg-white/[0.02] hover:bg-white/[0.04] hover:border-[#4f46e5]/30 transition-all duration-200 cursor-default"
                  style={{ gridTemplateColumns: '80px 1fr auto auto' }}
                  title={day.tip}
                >
                  <span className="text-[10px] font-black text-[#818cf8] self-center truncate">{day.day}</span>
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-[11px] font-black text-white truncate">{day.activity}</span>
                    <span className="text-[9px] text-[#4b5563] font-medium">{day.distance} · {day.duration}</span>
                  </div>
                  <span className="text-[9px] text-[#6b7280] self-center font-medium whitespace-nowrap">{day.target_zones}</span>
                  <div className="self-center">
                    <IntensityBadge intensity={day.intensity} />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[9px] text-[#374151] mt-1 pl-1">Hover any day to see the coaching tip</p>
          </div>

          {/* Divider */}
          <div className="h-px bg-white/[0.04]" />

          {/* Nutrition + Territory */}
          <div className="grid grid-cols-1 gap-3">
            {plan.nutrition_tip && (
              <div className="flex items-start gap-3 bg-[#064e3b]/20 rounded-xl px-4 py-3 border border-[#10b981]/20">
                <Droplets size={14} className="text-[#10b981] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[9px] font-black text-[#10b981] uppercase tracking-wider mb-1">Nutrition & Hydration</div>
                  <p className="text-[11px] text-[#6b7280] leading-relaxed">{plan.nutrition_tip}</p>
                </div>
              </div>
            )}
            {plan.territory_strategy && (
              <div className="flex items-start gap-3 bg-[#450a0a]/30 rounded-xl px-4 py-3 border border-[#EB0003]/15">
                <Map size={14} className="text-[#EB0003] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[9px] font-black text-[#EB0003] uppercase tracking-wider mb-1">Territory Strategy</div>
                  <p className="text-[11px] text-[#6b7280] leading-relaxed">{plan.territory_strategy}</p>
                </div>
              </div>
            )}
          </div>

          {/* Motivational Quote */}
          {plan.motivational_quote && (
            <div className="relative overflow-hidden rounded-2xl px-5 py-4 bg-gradient-to-br from-[#4f46e5]/15 to-[#7c3aed]/10 border border-[#4f46e5]/25">
              <div className="absolute top-2 left-3 text-[40px] text-[#4f46e5] opacity-20 leading-none font-serif select-none">"</div>
              <p className="text-[12px] font-black text-white leading-relaxed relative z-10 pl-4">
                {plan.motivational_quote}
              </p>
            </div>
          )}

          {/* Regenerate Plan */}
          <button
            onClick={onGenerate}
            className="w-full py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[2px] text-[#818cf8] border border-[#4f46e5]/30 bg-white/[0.02] hover:bg-[#4f46e5]/10 hover:border-[#4f46e5]/60 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
          >
            <RotateCcw size={11} /> Regenerate Plan
          </button>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   DEFAULT STATE
───────────────────────────────────────────────────────────────────────────── */
const DEFAULT_CENTER = [72.8427, 19.0760]; // Mumbai
const DEFAULT_ZOOM   = 11;

const FALLBACK = {
  narrative: 'Based on your recent performance, today is optimal for a high-intensity conquest run. Push into new territory before rivals regroup.',
  waypoints: [
    { name: 'Andheri',    note: 'Start — high density zone' },
    { name: 'Vile Parle', note: 'Rival territory' },
    { name: 'Santacruz',  note: 'Open capture opportunity' },
    { name: 'Khar',       note: 'Speed checkpoint' },
    { name: 'Bandra',     note: 'Finish — lock in territory' },
  ],
  estimated_distance: '8.2 km',
  estimated_points:   '+340 pts',
  zones_covered:      '5 zones',
  activity_type:      'Run',
};

/* ─────────────────────────────────────────────────────────────────────────────
   SMART ROUTE CARD
───────────────────────────────────────────────────────────────────────────── */
export default function SmartRoute() {
  const navigate = useNavigate();
  const [data,       setData]       = useState(FALLBACK);
  const [loading,    setLoading]    = useState(false);
  const [geocoding,  setGeocoding]  = useState(false);
  const [error,      setError]      = useState(null);
  const [generated,  setGenerated]  = useState(false);

  // Map state
  const [mapCenter,   setMapCenter]   = useState(DEFAULT_CENTER);
  const [mapZoom,     setMapZoom]     = useState(DEFAULT_ZOOM);
  const [routeCoords, setRouteCoords] = useState([]);

  // Personalized plan state
  const [planOpen,    setPlanOpen]    = useState(false);
  const [plan,        setPlan]        = useState(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError,   setPlanError]   = useState(null);

  const [location] = useState('Mumbai, India');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  /* ── Geocode waypoint names → real coords ── */
  const geocodeWaypoints = useCallback(async (waypoints) => {
    setGeocoding(true);
    const results = await Promise.all(
      waypoints.map(wp => geocodePlace(wp.name, location))
    );
    if (!mounted.current) return;

    const valid = results.filter(Boolean);
    if (valid.length >= 2) {
      const closed = [...valid, valid[0]];
      const ctr = centroid(valid);
      const zoom = boundsZoom(valid);
      setRouteCoords(closed);
      setMapCenter([ctr.lng, ctr.lat]);
      setMapZoom(zoom);
    } else if (valid.length === 1) {
      setRouteCoords(valid);
      setMapCenter([valid[0].lng, valid[0].lat]);
      setMapZoom(14);
    }
    setGeocoding(false);
  }, [location]);

  /* ── Fetch Smart Route from Groq backend ── */
  const fetchSuggestion = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = getToken();
      const res = await fetch(`${API_URL}/smart-route/suggest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ location }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || 'Route generation failed');
      }
      const json = await res.json();
      if (mounted.current) {
        setData(json);
        setGenerated(true);
        await geocodeWaypoints(json.waypoints);
      }
    } catch (err) {
      if (mounted.current) setError(err.message || 'Failed to generate route');
    } finally {
      if (mounted.current) setLoading(false);
    }
  };

  /* ── Fetch Personalized Plan from Groq backend ── */
  const fetchPersonalizedPlan = async () => {
    setPlanLoading(true);
    setPlanError(null);
    try {
      const token = getToken();
      const res = await fetch(`${API_URL}/smart-route/personalized-plan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ location }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || 'Plan generation failed');
      }
      const json = await res.json();
      if (mounted.current) setPlan(json);
    } catch (err) {
      if (mounted.current) setPlanError(err.message || 'Failed to generate plan');
    } finally {
      if (mounted.current) setPlanLoading(false);
    }
  };

  /* ── Toggle plan panel ── */
  const handlePlanToggle = () => {
    if (!planOpen) {
      setPlanOpen(true);
      // Auto-fetch if not yet loaded
      if (!plan && !planLoading) fetchPersonalizedPlan();
    } else {
      setPlanOpen(false);
    }
  };

  const statTiles = [
    { label: 'Potential Gain', value: data.estimated_points,   color: 'text-[#EB0003]' },
    { label: 'Zones Covered',  value: data.zones_covered,      color: 'text-white'     },
    { label: 'Est. Distance',  value: data.estimated_distance, color: 'text-[#EB0003]' },
  ];

  const isWorking = loading || geocoding;

  return (
    <div className="flex flex-col gap-3">
      {/* ── Smart Route Card ── */}
      <div className="relative flex flex-col gap-5 bg-gradient-to-br from-[#1c1212] to-[#120808] rounded-[28px] p-6 border border-[#EB0003]/15 hover:border-[#EB0003]/40 transition-colors shadow-xl group overflow-hidden">

        <div className="absolute top-[-15%] right-[-10%] w-48 h-48 bg-[#EB0003] rounded-full blur-[120px] opacity-[0.12] pointer-events-none group-hover:opacity-[0.22] transition-opacity duration-700" />

        {/* Activity type badge */}
        <div className="absolute top-5 right-5 z-10">
          <span className="text-[9px] font-black text-[#EB0003] border border-[#EB0003]/30 rounded-full px-2.5 py-1 uppercase tracking-widest">
            {data.activity_type}
          </span>
        </div>

        {/* Header */}
        <div className="relative z-10 flex items-start justify-between pr-16">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#EB0003]/25 to-[#EB0003]/10 flex items-center justify-center border border-[#EB0003]/30">
                <Crosshair size={17} className="text-[#EB0003]" />
              </div>
              <h3 className="text-[14px] font-black text-white uppercase tracking-widest">Smart Route</h3>
              {generated && (
                <span className="text-[9px] font-black text-[#22c55e] uppercase tracking-widest border border-[#22c55e]/40 bg-[#22c55e]/10 rounded-full px-2 py-0.5">
                  AI Live
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#78716c] font-medium pl-[46px]">
              {geocoding
                ? 'Pinning real locations on map…'
                : generated
                ? 'Groq LLaMA-3.3 · Personalised from your MongoDB run history'
                : 'AI-optimised conquest path · Click Generate to personalise'}
            </p>
          </div>
          {isWorking && (
            <div className="flex flex-col items-end gap-1 mt-1">
              <div className="w-4 h-4 border-2 border-[#EB0003] border-t-transparent rounded-full animate-spin shrink-0" />
              <span className="text-[9px] text-[#57534e]">
                {loading ? 'Groq…' : 'Geocoding…'}
              </span>
            </div>
          )}
        </div>

        {/* LLM Narrative */}
        <div className="relative z-10 bg-white/[0.03] rounded-2xl px-4 py-3 border border-white/[0.05]">
          <div className="flex items-start gap-2.5">
            <Sparkles size={14} className="text-[#EB0003] shrink-0 mt-0.5" />
            <p className={`text-[12px] text-[#a8a29e] leading-relaxed italic ${isWorking ? 'animate-pulse' : ''}`}>
              {loading ? 'Analysing your run history with Groq…' : data.narrative}
            </p>
          </div>
        </div>

        {/* Waypoints breadcrumb */}
        <div className="relative z-10 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider flex-wrap">
          {data.waypoints.map((wp, i, arr) => (
            <span key={i} className="flex items-center gap-1.5" title={wp.note}>
              <span className={i === 0 ? 'text-[#22c55e]' : i === arr.length - 1 ? 'text-[#EB0003]' : 'text-[#57534e]'}>
                {wp.name}
              </span>
              {i < arr.length - 1 && <span className="text-[#3a3a3a]">→</span>}
            </span>
          ))}
        </div>

        {/* MAP */}
        <div className="relative z-10">
          {geocoding && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-2xl bg-black/60 backdrop-blur-sm gap-2">
              <div className="w-6 h-6 border-2 border-[#EB0003] border-t-transparent rounded-full animate-spin" />
              <span className="text-[10px] text-[#a8a29e] font-semibold uppercase tracking-widest">
                Pinning waypoints…
              </span>
            </div>
          )}
          <MiniMap height="210px" center={mapCenter} zoom={mapZoom} width={600}>
            <RouteOverlay coords={routeCoords} />
          </MiniMap>

          {generated && !geocoding && routeCoords.length >= 2 && (
            <div className="absolute bottom-2 right-2 z-10 bg-black/70 backdrop-blur-sm rounded-full px-2.5 py-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse" />
              <span className="text-[9px] text-[#a8a29e] font-semibold uppercase tracking-wider">
                Live Route • {routeCoords.length - 1} points
              </span>
            </div>
          )}
        </div>

        {/* Stats */}
        <div className="relative z-10 flex gap-3">
          {statTiles.map(({ label, value, color }) => (
            <div key={label} className="flex-1 bg-white/[0.02] rounded-xl p-3 text-center border border-white/[0.03] hover:bg-white/[0.05] transition-colors">
              <div className="text-[9px] font-bold text-[#57534e] uppercase tracking-wider mb-1">{label}</div>
              <div className={`text-[13px] font-black ${color} ${isWorking ? 'animate-pulse' : ''}`}>
                {isWorking ? '···' : value}
              </div>
            </div>
          ))}
        </div>

        {/* Error */}
        {error && (
          <div className="relative z-10 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-2 text-[11px] text-red-400 font-medium">
            <AlertTriangle size={14} className="text-red-400 shrink-0" /> {error}
          </div>
        )}

        {/* CTAs */}
        <div className="relative z-10 flex gap-3">
          <button
            onClick={fetchSuggestion}
            disabled={isWorking}
            className={`flex-1 py-3 rounded-xl text-[12px] font-black uppercase tracking-[2px] transition-all duration-200 border
              ${isWorking
                ? 'bg-white/[0.03] text-[#57534e] border-white/10 cursor-not-allowed'
                : 'bg-white/[0.04] text-[#EB0003] border-[#EB0003]/30 hover:bg-[#EB0003]/10 hover:border-[#EB0003]/60 cursor-pointer'
              }`}
          >
            {loading ? 'Generating…' : geocoding ? 'Mapping route…' : generated ? 'Regenerate' : 'Generate AI Route'}
          </button>
          <button
            onClick={() => navigate('/live', {
              state: {
                smartRoute: {
                  waypoints: data.waypoints,
                  coords: routeCoords,
                  activity: data.activity_type,
                  distance: data.estimated_distance,
                  points: data.estimated_points,
                  narrative: data.narrative,
                },
              },
            })}
            className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#EB0003] to-[#b30002] text-white text-[12px] font-black uppercase tracking-[3px] hover:shadow-[0_0_20px_rgba(235,0,3,0.4)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
          >
            Start Route
          </button>
        </div>

        {/* ── Personalized Plan Toggle ── */}
        <div className="relative z-10">
          <button
            onClick={handlePlanToggle}
            className="w-full py-3 rounded-xl flex items-center justify-center gap-2 text-[11px] font-black uppercase tracking-[2px] border transition-all duration-200 cursor-pointer
              bg-gradient-to-r from-[#4f46e5]/10 to-[#7c3aed]/10
              text-[#818cf8]
              border-[#4f46e5]/25
              hover:bg-gradient-to-r hover:from-[#4f46e5]/20 hover:to-[#7c3aed]/20
              hover:border-[#4f46e5]/50
              hover:shadow-[0_0_20px_rgba(79,70,229,0.2)]"
          >
            <Brain size={13} />
            {planOpen ? 'Hide Personalized Plan' : 'View Personalized Plan'}
            {planOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            {planLoading && (
              <div className="w-3.5 h-3.5 border-2 border-[#818cf8] border-t-transparent rounded-full animate-spin ml-1" />
            )}
          </button>
        </div>
      </div>

      {/* ── Personalized Plan Panel (outside card, below) ── */}
      <div
        className="overflow-hidden transition-all duration-500 ease-in-out"
        style={{ maxHeight: planOpen ? '2000px' : '0px', opacity: planOpen ? 1 : 0 }}
      >
        <PersonalizedPlanPanel
          plan={plan}
          loading={planLoading}
          error={planError}
          onGenerate={fetchPersonalizedPlan}
        />
      </div>
    </div>
  );
}
