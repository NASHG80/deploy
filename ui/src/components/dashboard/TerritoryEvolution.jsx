import { useState, useEffect, useCallback } from 'react';
import { Clock, BarChart3 } from 'lucide-react';
import MiniMap, { useMapContext } from './MiniMap';

/* ─────────────────────────────────────────────────────────────────────────────
   GEO → PIXEL MATH (Web Mercator)
   Converts [lng, lat] → [x, y] within the static image tile.
───────────────────────────────────────────────────────────────────────────── */
function lngLatToPixel(lng, lat, centerLng, centerLat, zoom, imgW, imgH) {
  const scale = 256 * Math.pow(2, zoom);

  const xCenter = ((centerLng + 180) / 360) * scale;
  const latRad   = (centerLat * Math.PI) / 180;
  const yCenter  = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * scale;

  const xPoint  = ((lng + 180) / 360) * scale;
  const latRad2 = (lat * Math.PI) / 180;
  const yPoint  = ((1 - Math.log(Math.tan(latRad2) + 1 / Math.cos(latRad2)) / Math.PI) / 2) * scale;

  const dx = xPoint - xCenter;
  const dy = yPoint - yCenter;

  return [imgW / 2 + dx, imgH / 2 + dy];
}

/* ─────────────────────────────────────────────────────────────────────────────
   HARDCODED TERRITORY SNAPSHOTS
   Time-bucketed polygons around Mumbai that grow over 7 days.
───────────────────────────────────────────────────────────────────────────── */
const NOW = Date.now();
const DAY = 24 * 60 * 60 * 1000;

function makeBox(lng, lat, r = 0.008) {
  return [
    [lng - r, lat - r], [lng + r, lat - r],
    [lng + r, lat + r], [lng - r, lat + r],
  ];
}

const SNAPSHOTS = [
  {
    before: NOW - 6 * DAY,
    zones: [
      { coords: makeBox(72.8364, 19.1136, 0.007), color: '#EB0003', label: 'Andheri W' },
    ],
  },
  {
    before: NOW - 4 * DAY,
    zones: [
      { coords: makeBox(72.8364, 19.1136, 0.009), color: '#EB0003', label: 'Andheri W' },
      { coords: makeBox(72.8650, 19.0550, 0.006), color: '#FF5555', label: 'Bandra' },
    ],
  },
  {
    before: NOW - 2 * DAY,
    zones: [
      { coords: makeBox(72.8364, 19.1136, 0.011), color: '#EB0003', label: 'Andheri W' },
      { coords: makeBox(72.8650, 19.0550, 0.009), color: '#FF5555', label: 'Bandra' },
      { coords: makeBox(72.8200, 18.9960, 0.007), color: '#CC0000', label: 'Worli' },
    ],
  },
  {
    before: NOW + DAY,
    zones: [
      { coords: makeBox(72.8364, 19.1136, 0.013), color: '#EB0003', label: 'Andheri W' },
      { coords: makeBox(72.8650, 19.0550, 0.011), color: '#FF5555', label: 'Bandra' },
      { coords: makeBox(72.8200, 18.9960, 0.009), color: '#CC0000', label: 'Worli' },
      { coords: makeBox(72.8800, 19.0760, 0.006), color: '#FF7777', label: 'Kurla' },
    ],
  },
];

function getSnapshot(ms) {
  return SNAPSHOTS.find(s => s.before >= ms) ?? SNAPSHOTS[SNAPSHOTS.length - 1];
}

/* ─── SVG Overlay ─────────────────────────────────────────────────────────── */
function TerritoryOverlay({ timestamp }) {
  const ctx = useMapContext();
  if (!ctx) return null;

  const { center, zoom, width, height } = ctx;
  const [cLng, cLat] = center;

  const snap = getSnapshot(new Date(timestamp).getTime());

  return (
    <svg className="absolute inset-0 w-full h-full" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice">
      {snap.zones.map((zone, i) => {
        const pts = zone.coords
          .map(([lng, lat]) => lngLatToPixel(lng, lat, cLng, cLat, zoom, width, height).join(','))
          .join(' ');
        return (
          <g key={i}>
            <polygon
              points={pts}
              fill={zone.color}
              fillOpacity={0.35}
              stroke={zone.color}
              strokeWidth={2}
              strokeOpacity={0.9}
            />
          </g>
        );
      })}
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   TERRITORY EVOLUTION CARD
───────────────────────────────────────────────────────────────────────────── */
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export default function TerritoryEvolution() {
  const [now] = useState(() => Date.now());
  const [sliderVal, setSliderVal] = useState(() => Date.now());
  const [timestamp, setTimestamp] = useState(() => new Date().toISOString());

  /* 200 ms debounce */
  useEffect(() => {
    const id = setTimeout(() => setTimestamp(new Date(sliderVal).toISOString()), 200);
    return () => clearTimeout(id);
  }, [sliderVal]);

  const humanDate = useCallback((ms) => {
    return new Date(ms).toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    });
  }, []);

  const pct        = ((sliderVal - (now - SEVEN_DAYS_MS)) / SEVEN_DAYS_MS) * 100;
  const activeZones = getSnapshot(sliderVal).zones.length;

  return (
    <div className="relative flex flex-col gap-5 bg-gradient-to-br from-[#1a1a1a] to-[#111] rounded-[28px] p-6 border border-white/[0.05] hover:border-white/[0.1] transition-colors shadow-xl group overflow-hidden">

      {/* Ambient glow */}
      <div className="absolute top-0 right-0 w-40 h-40 bg-[#EB0003] rounded-full blur-[100px] opacity-[0.07] pointer-events-none group-hover:opacity-[0.13] transition-opacity duration-700" />

      {/* Header */}
      <div className="relative z-10">
        <div className="flex items-center gap-2.5 mb-1">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#EB0003]/25 to-[#EB0003]/10 flex items-center justify-center border border-[#EB0003]/30">
            <Clock size={17} className="text-[#EB0003]" />
          </div>
          <h3 className="text-[14px] font-black text-white uppercase tracking-widest">Territory Evolution</h3>
        </div>
        <p className="text-[11px] text-[#78716c] font-medium pl-[46px]">
          Replay your conquest history — last 7 days
        </p>
      </div>


      {/* Zone badge */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-[#57534e] uppercase tracking-wider">Zones held:</span>
          <span className="text-[13px] font-black text-[#EB0003]">{activeZones}</span>
          <div className="flex gap-1 ml-1">
            {Array.from({ length: activeZones }).map((_, i) => (
              <div key={i} className="w-2 h-2 rounded-full bg-[#EB0003]" style={{ opacity: 0.4 + i * 0.15 }} />
            ))}
          </div>
        </div>
      </div>

      {/* Analysis Block */}
      <div className="relative z-10 bg-[#EB0003]/5 border border-[#EB0003]/20 rounded-[16px] p-3 md:p-4 flex gap-3 md:gap-4 items-start shadow-inner">
         <div className="w-8 h-8 rounded-full bg-[#EB0003]/20 flex items-center justify-center shrink-0 border border-[#EB0003]/30">
           <BarChart3 size={14} className="text-[#EB0003]" />
         </div>
         <div className="flex flex-col gap-1.5">
           <span className="text-[10px] font-black uppercase text-[#EB0003] tracking-widest">Live Analysis</span>
           <p className="text-[11px] md:text-[12px] text-[#d6d3d1] line-clamp-2 md:line-clamp-none leading-relaxed font-medium">
             {activeZones === 1 && "You've got your first zone locked in. Try running nearby routes to expand your coverage."}
             {activeZones === 2 && "Nice growth - your territory doubled this week. Keep pushing outward to hold more ground."}
             {activeZones === 3 && "Three zones and counting. Regular runs will help you keep these from decaying."}
             {activeZones === 4 && "You're holding 4 zones - that's serious coverage. A few more runs and you'll hit Elite rank."}
           </p>
         </div>
      </div>

      {/* Mini map — static image + SVG overlay */}
      <div className="relative z-10">
        <MiniMap height="190px" center={[72.8555, 19.0760]} zoom={11} width={600}>
          <TerritoryOverlay timestamp={timestamp} />
        </MiniMap>
      </div>

      {/* Slider */}
      <div className="relative z-10 flex flex-col gap-2">
        <div className="relative h-1.5">
          <div className="absolute inset-0 rounded-full bg-[#292524]" />
          <div
            className="absolute left-0 top-0 h-full bg-gradient-to-r from-[#8B0000] to-[#EB0003] rounded-full pointer-events-none"
            style={{ width: `${pct}%` }}
          />
          <input
            type="range"
            min={now - SEVEN_DAYS_MS}
            max={now}
            value={sliderVal}
            onChange={e => setSliderVal(Number(e.target.value))}
            className="absolute inset-0 w-full opacity-0 cursor-pointer h-full"
          />
        </div>
        <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider">
          <span className="text-[#57534e]">7 days ago</span>
          <span className="text-[#EB0003]">{humanDate(sliderVal)}</span>
          <span className="text-[#57534e]">Today</span>
        </div>
      </div>

    </div>
  );
}
