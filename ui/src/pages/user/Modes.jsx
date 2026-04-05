import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { createGroup, joinGroup, leaveGroup, getMyGroup } from '../../services/groupsApi';
import { getCurrentUser } from '../../services/authApi';

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;

/* ─── Static Data ─── */
const TEAM_MEMBERS = [
  { rank: 1,  name: 'Sarah',   status: 'LEGENDARY STATUS', area: '84.2 KM²', areaVal: 84.2,  progress: 100, isTop: true,  color: '#EB0003', stats: { area: 95, speed: 75, defense: 90, activity: 85, stamina: 80 } },
  { rank: 2,  name: 'Mike',    status: 'VETERAN CAPTOR',   area: '62.8 KM²', areaVal: 62.8,  progress: 75,  isTop: false, color: '#3b82f6', stats: { area: 78, speed: 85, defense: 60, activity: 90, stamina: 70 } },
  { rank: 3,  name: 'Elena',   status: 'STREAKING',        area: '45.1 KM²', areaVal: 45.1,  progress: 50,  isTop: false, color: '#10b981', stats: { area: 65, speed: 90, defense: 50, activity: 95, stamina: 85 } },
  { rank: 4,  name: 'Jeet',    status: 'RISING STAR',      area: '38.4 KM²', areaVal: 38.4,  progress: 38,  isTop: false, color: '#f59e0b', stats: { area: 55, speed: 80, defense: 75, activity: 70, stamina: 90 } },
  { rank: 5,  name: 'Priya',   status: 'EXPLORER',         area: '28.7 KM²', areaVal: 28.7,  progress: 25,  isTop: false, color: '#a855f7', stats: { area: 45, speed: 60, defense: 80, activity: 50, stamina: 65 } },
];

const GLOBAL = [
  { rank: 1,  name: 'Valkyrie_99',    area: '1,402 KM²', speed: '6.2 km/h avg', isUser: false },
  { rank: 2,  name: 'Ghost_Pacer',    area: '942 KM²',   speed: '5.8 km/h avg', isUser: false },
  { rank: 3,  name: 'Red_Shift',      area: '881 KM²',   speed: '7.1 km/h avg', isUser: false },
  { rank: 4,  name: 'Apex_Predator',  area: '754 KM²',   speed: '5.4 km/h avg', isUser: false },
  { rank: 5,  name: 'Midnight_Miler', area: '612 KM²',   speed: '6.8 km/h avg', isUser: false },
  { rank: 6,  name: 'Iron_Stride',    area: '589 KM²',   speed: '4.9 km/h avg', isUser: false },
  { rank: 7,  name: 'Nova_Runner',    area: '521 KM²',   speed: '6.0 km/h avg', isUser: false },
  { rank: 8,  name: 'Shadow_Step',    area: '478 KM²',   speed: '5.2 km/h avg', isUser: false },
  { rank: 9,  name: 'Blitz_Walker',   area: '412 KM²',   speed: '4.7 km/h avg', isUser: false },
  { rank: 10, name: 'Pulse_Runner',   area: '387 KM²',   speed: '5.5 km/h avg', isUser: false },
  { rank: 47, name: 'Jeet (YOU)',      area: '245 KM²',   speed: '5.1 km/h avg', isUser: true  },
];

// Simulated territory polygons per member (offsets from a center point)
const TERRITORY_OFFSETS = {
  Sarah: [[-0.008,-0.006],[-0.003,-0.009],[0.002,-0.005],[0.000, 0.003],[-0.006, 0.002]],
  Mike:  [[ 0.004,-0.001],[ 0.010,-0.003],[0.012, 0.004],[0.007, 0.006],[ 0.003, 0.003]],
  Elena: [[-0.010, 0.004],[-0.005, 0.008],[0.000, 0.010],[-0.003, 0.014],[-0.009, 0.011]],
};

/* ─── Toggle Component ─── */
function Toggle({ value, onToggle }) {
  return (
    <div
      onClick={onToggle}
      className={`relative w-[52px] h-7 rounded-full cursor-pointer transition-colors duration-200 ${value ? 'bg-[#EB0003]' : 'bg-[#292524]'}`}
    >
      <div className={`absolute top-[3px] w-[22px] h-[22px] rounded-full bg-white shadow-md transition-all duration-200 ${value ? 'left-[26px]' : 'left-[2px]'}`} />
    </div>
  );
}

/* ─── Territory Map Modal ─── */
function TerritoryMapModal({ onClose }) {
  const [contributionMode, setContributionMode] = useState('individual'); // 'individual' | 'team'
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const { longitude: lng, latitude: lat } = coords;

        if (mapRef.current) return;

        mapRef.current = new mapboxgl.Map({
          container: mapContainerRef.current,
          style: 'mapbox://styles/mapbox/navigation-night-v1',
          center: [lng, lat],
          zoom: 13.5,
          pitch: 30,
        });

        mapRef.current.on('load', () => {
          // Build GeoJSON features for each member
          const features = TEAM_MEMBERS.slice(0, 3).map((member) => {
            const offsets = TERRITORY_OFFSETS[member.name] || TERRITORY_OFFSETS.Sarah;
            const coords = offsets.map(([dx, dy]) => [lng + dx, lat + dy]);
            coords.push(coords[0]); // close ring
            return {
              type: 'Feature',
              properties: { name: member.name, color: member.color },
              geometry: { type: 'Polygon', coordinates: [coords] },
            };
          });

          const geojson = { type: 'FeatureCollection', features };

          mapRef.current.addSource('territories', { type: 'geojson', data: geojson });

          // Individual coloured fills
          mapRef.current.addLayer({
            id: 'territory-individual-fill',
            type: 'fill',
            source: 'territories',
            paint: {
              'fill-color': ['get', 'color'],
              'fill-opacity': 0.35,
            },
          });
          mapRef.current.addLayer({
            id: 'territory-individual-outline',
            type: 'line',
            source: 'territories',
            paint: {
              'line-color': ['get', 'color'],
              'line-width': 2,
              'line-opacity': 0.8,
            },
          });

          // Team single-colour fills
          mapRef.current.addLayer({
            id: 'territory-team-fill',
            type: 'fill',
            source: 'territories',
            paint: { 'fill-color': '#EB0003', 'fill-opacity': 0.35 },
            layout: { visibility: 'none' },
          });
          mapRef.current.addLayer({
            id: 'territory-team-outline',
            type: 'line',
            source: 'territories',
            paint: { 'line-color': '#EB0003', 'line-width': 2, 'line-opacity': 0.8 },
            layout: { visibility: 'none' },
          });

          // Markers per member
          TEAM_MEMBERS.slice(0, 3).forEach((member) => {
            const offsets = TERRITORY_OFFSETS[member.name] || TERRITORY_OFFSETS.Sarah;
            const midIdx = Math.floor(offsets.length / 2);
            const [dx, dy] = offsets[midIdx];
            const el = document.createElement('div');
            el.style.cssText = `width:28px;height:28px;border-radius:50%;background:${member.color};border:2px solid white;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;color:white;box-shadow:0 2px 8px rgba(0,0,0,0.5)`;
            el.textContent = member.name[0];
            new mapboxgl.Marker({ element: el })
              .setLngLat([lng + dx, lat + dy])
              .addTo(mapRef.current);
          });
        });
      },
      () => {
        // fallback: use Mumbai coords
        const lng = 72.8777, lat = 19.0760;
        if (mapRef.current) return;
        mapRef.current = new mapboxgl.Map({
          container: mapContainerRef.current,
          style: 'mapbox://styles/mapbox/navigation-night-v1',
          center: [lng, lat],
          zoom: 13,
        });
      },
      { enableHighAccuracy: true }
    );

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Switch layer visibility on toggle
  useEffect(() => {
    if (!mapRef.current) return;
    const isLoaded = mapRef.current.isStyleLoaded();
    if (!isLoaded) return;

    const show = (id) => mapRef.current.setLayoutProperty(id, 'visibility', 'visible');
    const hide = (id) => mapRef.current.setLayoutProperty(id, 'visibility', 'none');

    if (contributionMode === 'individual') {
      show('territory-individual-fill');
      show('territory-individual-outline');
      hide('territory-team-fill');
      hide('territory-team-outline');
    } else {
      hide('territory-individual-fill');
      hide('territory-individual-outline');
      show('territory-team-fill');
      show('territory-team-outline');
    }
  }, [contributionMode]);

  const handleToggle = () => {
    setContributionMode(m => {
      const next = m === 'individual' ? 'team' : 'individual';
      // Also handle if map not fully loaded yet
      if (mapRef.current && mapRef.current.isStyleLoaded()) {
        const show = (id) => mapRef.current.setLayoutProperty(id, 'visibility', 'visible');
        const hide = (id) => mapRef.current.setLayoutProperty(id, 'visibility', 'none');
        if (next === 'individual') {
          show('territory-individual-fill'); show('territory-individual-outline');
          hide('territory-team-fill');        hide('territory-team-outline');
        } else {
          hide('territory-individual-fill'); hide('territory-individual-outline');
          show('territory-team-fill');        show('territory-team-outline');
        }
      }
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col bg-black"
      style={{ animation: 'slideUp 0.3s ease' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-3 bg-black/90 backdrop-blur-md border-b border-white/[0.06] z-10">
        <div>
          <div className="text-[18px] font-black text-white uppercase italic tracking-tight">10 Pointers</div>
          <div className="text-[9px] font-bold text-[#78716c] uppercase tracking-[1.5px] mt-0.5">Territory Map</div>
        </div>
        <button
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-[#1a1a1a] border border-white/10 flex items-center justify-center text-[#a8a29e] hover:text-white hover:border-white/30 transition-all text-lg font-bold"
        >
          ×
        </button>
      </div>

      {/* Map */}
      <div ref={mapContainerRef} className="flex-1 w-full" />

      {/* Legend + Toggle */}
      <div className="px-4 py-4 bg-black/90 backdrop-blur-md border-t border-white/[0.06] z-10">
        {/* Contribution Mode Toggle */}
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-[12px] font-black text-white uppercase tracking-wide">
              {contributionMode === 'individual' ? 'Individual' : 'Team'} Contribution
            </div>
            <div className="text-[9px] text-[#78716c] font-semibold uppercase tracking-wide mt-0.5">
              {contributionMode === 'individual' ? 'Each member shown in unique colour' : 'Combined territory in team colour'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-[9px] font-bold uppercase tracking-wide ${contributionMode === 'individual' ? 'text-[#EB0003]' : 'text-[#78716c]'}`}>IND</span>
            <Toggle value={contributionMode === 'team'} onToggle={handleToggle} />
            <span className={`text-[9px] font-bold uppercase tracking-wide ${contributionMode === 'team' ? 'text-[#EB0003]' : 'text-[#78716c]'}`}>TEAM</span>
          </div>
        </div>

        {/* Legend (individual only) */}
        {contributionMode === 'individual' && (
          <div className="flex gap-3 flex-wrap">
            {TEAM_MEMBERS.slice(0, 3).map((m) => (
              <div key={m.name} className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full border border-white/30" style={{ backgroundColor: m.color }} />
                <span className="text-[9px] font-bold text-[#a8a29e] uppercase">{m.name}</span>
              </div>
            ))}
          </div>
        )}
        {contributionMode === 'team' && (
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-[#EB0003] border border-white/30" />
            <span className="text-[9px] font-bold text-[#a8a29e] uppercase">10 Pointers — Combined Territory</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Leaderboard Modal ─── */
function LeaderboardModal({ onClose, onMapClick, group }) {
  const members = group?.members || [];
  const top3 = members.slice(0, 3);

  const _podiumColors = ['#EB0003', '#3b82f6', '#10b981'];

  return (
    <div className="fixed inset-0 z-[100] flex flex-col justify-end" style={{ animation: 'fadeIn 0.2s ease' }}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-[#111] rounded-t-[28px] border-t border-white/[0.08] px-5 pt-4 pb-8 flex flex-col gap-4 z-10" style={{ animation: 'slideUp 0.3s ease' }}>
        <div className="w-10 h-1 bg-[#333] rounded-full mx-auto mb-1" />
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[20px] font-black text-white uppercase italic tracking-tight">{group?.name || 'Your Group'}</div>
            <div className="text-[9px] font-bold text-[#78716c] uppercase tracking-[1.5px] mt-0.5">Top Captors This Week</div>
          </div>
          <button onClick={onMapClick} className="flex items-center gap-1.5 bg-[#EB0003] px-4 py-2.5 rounded-xl text-[11px] font-black text-white uppercase tracking-wide shadow-[0_4px_12px_rgba(235,0,3,0.4)] hover:opacity-90 transition-opacity">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>
            Map
          </button>
        </div>

        {members.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-8">
            <div className="text-4xl">👥</div>
            <div className="text-[13px] font-black text-[#57534e] uppercase tracking-wide">No members yet</div>
            <div className="text-[10px] text-[#44403c] text-center">Share your group code so members can join!</div>
          </div>
        ) : (
          <>
            {/* Top 3 Podium */}
            {top3.length >= 3 && (
              <div className="flex items-end justify-center gap-3 py-2">
                {/* 2nd */}
                <div className="flex flex-col items-center gap-2 flex-1">
                  <div className="w-14 h-14 rounded-full border-2 bg-[#292524] flex items-center justify-center" style={{ borderColor: top3[1].color }}>
                    <span className="text-[20px] font-black" style={{ color: top3[1].color }}>{(top3[1].username || '?')[0].toUpperCase()}</span>
                  </div>
                  <div className="text-[11px] font-black text-white uppercase">{top3[1].username}</div>
                  <div className="rounded-lg py-1 px-2 w-full text-center" style={{ background: top3[1].color + '18', border: `1px solid ${top3[1].color}50` }}>
                    <div className="text-[14px] font-black italic" style={{ color: top3[1].color }}>—</div>
                  </div>
                  <div className="text-white text-[10px] font-black px-3 py-1 rounded-full" style={{ background: top3[1].color }}>#2</div>
                </div>
                {/* 1st */}
                <div className="flex flex-col items-center gap-2 flex-1 -translate-y-2">
                  <div className="relative">
                    <div className="w-[68px] h-[68px] rounded-full border-[3px] bg-[#292524] flex items-center justify-center" style={{ borderColor: top3[0].color, boxShadow: `0 0 20px ${top3[0].color}60` }}>
                      <span className="text-[24px] font-black" style={{ color: top3[0].color }}>{(top3[0].username || '?')[0].toUpperCase()}</span>
                    </div>
                    <div className="absolute -top-2 left-1/2 -translate-x-1/2 text-lg">👑</div>
                  </div>
                  <div className="text-[12px] font-black text-white uppercase">{top3[0].username}</div>
                  <div className="rounded-lg py-1 px-2 w-full text-center" style={{ background: top3[0].color + '18', border: `1px solid ${top3[0].color}50` }}>
                    <div className="text-[16px] font-black italic" style={{ color: top3[0].color }}>—</div>
                  </div>
                  <div className="text-white text-[10px] font-black px-3 py-1 rounded-full" style={{ background: top3[0].color }}>#1</div>
                </div>
                {/* 3rd */}
                <div className="flex flex-col items-center gap-2 flex-1">
                  <div className="w-14 h-14 rounded-full border-2 bg-[#292524] flex items-center justify-center" style={{ borderColor: top3[2].color }}>
                    <span className="text-[20px] font-black" style={{ color: top3[2].color }}>{(top3[2].username || '?')[0].toUpperCase()}</span>
                  </div>
                  <div className="text-[11px] font-black text-white uppercase">{top3[2].username}</div>
                  <div className="rounded-lg py-1 px-2 w-full text-center" style={{ background: top3[2].color + '18', border: `1px solid ${top3[2].color}50` }}>
                    <div className="text-[14px] font-black italic" style={{ color: top3[2].color }}>—</div>
                  </div>
                  <div className="text-white text-[10px] font-black px-3 py-1 rounded-full" style={{ background: top3[2].color }}>#3</div>
                </div>
              </div>
            )}

            {/* Full list */}
            <div className="flex flex-col gap-2">
              {members.map((m, i) => (
                <div key={m.user_id} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border ${i === 0 ? 'border-[#EB0003]/30 bg-[#EB0003]/5' : 'border-white/[0.05] bg-[#1a1a1a]'}`}>
                  <span className="text-[15px] font-black italic w-5" style={{ color: m.color }}>#{i + 1}</span>
                  <div className="w-9 h-9 rounded-full bg-[#292524] border flex items-center justify-center" style={{ borderColor: m.color }}>
                    <span className="text-[13px] font-black" style={{ color: m.color }}>{(m.username || '?')[0].toUpperCase()}</span>
                  </div>
                  <div className="flex-1">
                    <div className="text-[12px] font-bold text-white">{m.username}</div>
                    <div className="text-[8px] font-black text-[#78716c] uppercase tracking-wide">MEMBER</div>
                  </div>
                  <div className="text-[10px] font-bold text-[#57534e]">{new Date(m.joined_at).toLocaleDateString()}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}


/* ─── No Group: Inline Create / Join ─── */
function NoGroupInline({ onCreated, onJoined }) {
  const [tab, setTab] = useState('create'); // 'create' | 'join'

  // Create state
  const [teamName, setTeamName]       = useState('');
  const [creating, setCreating]       = useState(false);
  const [createdGroup, setCreatedGroup] = useState(null);
  const [copied, setCopied]           = useState(false);
  const [createErr, setCreateErr]     = useState('');

  // Join state
  const [joinCode, setJoinCode]       = useState('');
  const [joining, setJoining]         = useState(false);
  const [joinErr, setJoinErr]         = useState('');

  const handleGenerate = async () => {
    if (!teamName.trim() || creating) return;
    setCreating(true);
    setCreateErr('');
    try {
      const group = await createGroup(teamName.trim());
      setCreatedGroup(group);
      // NOTE: do NOT call onCreated here — we must show the code first!
    } catch (e) {
      setCreateErr(e.message || 'Failed to create group.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = () => {
    if (!createdGroup?.code) return;
    navigator.clipboard.writeText(createdGroup.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleJoin = async () => {
    if (!joinCode.trim() || joining) return;
    setJoining(true);
    setJoinErr('');
    try {
      const group = await joinGroup(joinCode.trim().toUpperCase());
      onJoined(group);
    } catch (e) {
      setJoinErr(e.message || 'Invalid code or already in a group.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Tab switcher */}
      <div className="flex bg-[#1a1a1a] p-1 rounded-xl">
        {[['create', 'Create Team'], ['join', 'Join Team']].map(([t, label]) => (
          <button
            key={t}
            onClick={() => { setTab(t); setCreateErr(''); setJoinErr(''); }}
            className={`flex-1 py-2.5 rounded-[10px] text-[11px] font-black uppercase tracking-[1px] transition-all cursor-pointer border-none ${
              tab === t ? 'bg-[#EB0003] text-white shadow-[0_4px_8px_rgba(235,0,3,0.3)]' : 'bg-transparent text-[#78716c]'
            }`}
          >{label}</button>
        ))}
      </div>

      {tab === 'create' ? (
        <div className="bg-[#111] border border-white/[0.06] rounded-2xl p-5 flex flex-col gap-4">
          {!createdGroup ? (
            <>
              <div>
                <div className="text-[10px] font-black text-[#78716c] uppercase tracking-widest mb-2">Team Name</div>
                <input
                  type="text"
                  placeholder="e.g. Alpha Runners"
                  value={teamName}
                  onChange={e => setTeamName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleGenerate()}
                  className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-3 text-white text-[14px] font-bold outline-none focus:border-[#EB0003]/60 placeholder:text-[#44403c] transition-colors"
                />
              </div>
              {createErr && (
                <div className="bg-[#EB0003]/10 border border-[#EB0003]/30 rounded-xl px-4 py-2.5 text-[11px] text-[#EB0003] font-bold">{createErr}</div>
              )}
              <button
                onClick={handleGenerate}
                disabled={!teamName.trim() || creating}
                className="bg-[#EB0003] py-4 rounded-2xl border-none cursor-pointer text-[13px] font-black text-white uppercase tracking-[2px] shadow-[0_6px_12px_rgba(235,0,3,0.35)] hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {creating ? (
                  <><div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" /> Generating...</>
                ) : 'Generate Code'}
              </button>
            </>
          ) : (
            /* Success: show join code */
            <div className="flex flex-col items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-[#10b981]/10 border-2 border-[#10b981]/40 flex items-center justify-center">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </div>
              <div className="text-center">
                <div className="text-[18px] font-black text-white uppercase italic">{createdGroup.name}</div>
                <div className="text-[9px] font-bold text-[#10b981] uppercase tracking-wide mt-1">Team Created!</div>
              </div>
              <div className="bg-[#1a1a1a] border border-[#EB0003]/20 rounded-2xl px-6 py-5 flex flex-col items-center gap-2 w-full">
                <div className="text-[9px] font-bold text-[#78716c] uppercase tracking-widest">Your Join Code</div>
                <div className="text-[32px] font-black text-[#EB0003] italic tracking-widest">{createdGroup.code}</div>
                <button
                  onClick={handleCopy}
                  className={`flex items-center gap-1.5 px-5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wide border transition-all mt-1 ${
                    copied ? 'bg-[#10b981]/10 border-[#10b981]/40 text-[#10b981]' : 'bg-[#292524] border-white/10 text-[#a8a29e] hover:border-white/30'
                  }`}
                >
                  {copied ? '✓ Copied!' : 'Copy Code'}
                </button>
                <div className="text-[9px] text-[#57534e] mt-1">Share this code so teammates can join</div>
              </div>
              {/* Go to team — this is what triggers the parent transition */}
              <button
                onClick={() => onCreated(createdGroup)}
                className="w-full bg-[#1a1a1a] border border-white/10 py-3.5 rounded-2xl text-[12px] font-black text-white uppercase tracking-[1.5px] hover:border-white/30 transition-colors flex items-center justify-center gap-2"
              >
                Go to My Team
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Join tab */
        <div className="bg-[#111] border border-white/[0.06] rounded-2xl p-5 flex flex-col gap-4">
          <div>
            <div className="text-[10px] font-black text-[#78716c] uppercase tracking-widest mb-2">Enter Join Code</div>
            <input
              type="text"
              placeholder="e.g. ALPH-R9KM"
              value={joinCode}
              onChange={e => setJoinCode(e.target.value.toUpperCase())}
              onKeyDown={e => e.key === 'Enter' && handleJoin()}
              className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-3 text-white text-[14px] font-bold font-mono uppercase outline-none focus:border-[#EB0003]/60 placeholder:text-[#44403c] placeholder:normal-case transition-colors tracking-widest"
            />
          </div>
          {joinErr && (
            <div className="bg-[#EB0003]/10 border border-[#EB0003]/30 rounded-xl px-4 py-2.5 text-[11px] text-[#EB0003] font-bold">{joinErr}</div>
          )}
          <button
            onClick={handleJoin}
            disabled={!joinCode.trim() || joining}
            className="bg-[#EB0003] py-4 rounded-2xl border-none cursor-pointer text-[13px] font-black text-white uppercase tracking-[2px] shadow-[0_6px_12px_rgba(235,0,3,0.35)] hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {joining ? (
              <><div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" /> Joining...</>
            ) : 'Join Team'}
          </button>
        </div>
      )}
    </div>
  );
}


/* ─── Group Action Menu (FAB sheet) ─── */
function GroupActionMenu({ onClose, onCreateGroup, onJoinGroup }) {
  return (
    <div className="fixed inset-0 z-[150] flex flex-col justify-end" style={{ animation: 'fadeIn 0.2s ease' }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-[#111] rounded-t-[28px] border-t border-white/[0.08] px-5 pt-4 pb-10 z-10" style={{ animation: 'slideUp 0.28s ease' }}>
        <div className="w-10 h-1 bg-[#333] rounded-full mx-auto mb-5" />
        <div className="text-[11px] font-black text-[#57534e] uppercase tracking-[2px] mb-4">Groups</div>
        <div className="flex flex-col gap-3">
          <button
            onClick={onCreateGroup}
            className="flex items-center gap-4 bg-[#1a1a1a] border border-white/[0.07] rounded-2xl px-5 py-4 w-full text-left hover:border-[#EB0003]/40 transition-colors active:scale-[0.98]"
          >
            <div className="w-11 h-11 rounded-full bg-[#EB0003]/10 border border-[#EB0003]/30 flex items-center justify-center flex-shrink-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#EB0003" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/>
              </svg>
            </div>
            <div>
              <div className="text-[14px] font-black text-white">Create Group</div>
              <div className="text-[10px] font-semibold text-[#78716c] mt-0.5">Start a new team & invite members</div>
            </div>
            <svg className="ml-auto" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#44403c" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </button>

          <button
            onClick={onJoinGroup}
            className="flex items-center gap-4 bg-[#1a1a1a] border border-white/[0.07] rounded-2xl px-5 py-4 w-full text-left hover:border-[#3b82f6]/40 transition-colors active:scale-[0.98]"
          >
            <div className="w-11 h-11 rounded-full bg-[#3b82f6]/10 border border-[#3b82f6]/30 flex items-center justify-center flex-shrink-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/>
              </svg>
            </div>
            <div>
              <div className="text-[14px] font-black text-white">Join Group</div>
              <div className="text-[10px] font-semibold text-[#78716c] mt-0.5">Enter invite code from a friend</div>
            </div>
            <svg className="ml-auto" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#44403c" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Create Group Modal ─── */
function CreateGroupModal({ onClose, onCreated }) {
  const [teamName, setTeamName] = useState('');
  const [step, setStep] = useState('form'); // 'form' | 'loading' | 'success' | 'error'
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdGroup, setCreatedGroup] = useState(null);

  const handleCreate = async () => {
    if (!teamName.trim()) return;
    setStep('loading');
    setErrorMsg('');
    try {
      const group = await createGroup(teamName.trim());
      setCreatedGroup(group);
      setStep('success');
      onCreated?.(group);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to create group.');
      setStep('error');
    }
  };

  const handleCopy = () => {
    if (!createdGroup) return;
    navigator.clipboard.writeText(createdGroup.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-[160] flex flex-col justify-end" style={{ animation: 'fadeIn 0.2s ease' }}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-[#111] rounded-t-[28px] border-t border-white/[0.08] px-5 pt-4 pb-10 z-10 flex flex-col gap-4" style={{ animation: 'slideUp 0.3s ease' }}>
        <div className="w-10 h-1 bg-[#333] rounded-full mx-auto" />
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[19px] font-black text-white uppercase italic">Create Squad</div>
            <div className="text-[9px] font-bold text-[#78716c] uppercase tracking-[1.5px] mt-0.5">Build your team</div>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full bg-[#1a1a1a] border border-white/10 flex items-center justify-center text-[#a8a29e] hover:text-white text-lg font-bold transition-all">×</button>
        </div>

        {step === 'form' || step === 'error' ? (
          <>
            <div>
              <div className="text-[10px] font-black text-[#78716c] uppercase tracking-wide mb-2">Squad Name</div>
              <input
                type="text"
                placeholder="e.g. Alpha Runners"
                value={teamName}
                onChange={e => setTeamName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleCreate()}
                className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-3 text-white text-[14px] font-bold outline-none focus:border-[#EB0003]/60 placeholder:text-[#44403c] transition-colors"
              />
            </div>

            {step === 'error' && (
              <div className="bg-[#EB0003]/10 border border-[#EB0003]/30 rounded-xl px-4 py-3 text-[11px] text-[#EB0003] font-bold">{errorMsg}</div>
            )}

            <button
              disabled={!teamName.trim() || step === 'loading'}
              onClick={handleCreate}
              className="bg-[#EB0003] py-4 rounded-2xl border-none cursor-pointer text-[13px] font-black text-white uppercase tracking-[2px] shadow-[0_6px_12px_rgba(235,0,3,0.35)] hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Create Squad
            </button>
          </>
        ) : step === 'loading' ? (
          <div className="flex flex-col items-center gap-4 py-8">
            <div className="w-10 h-10 rounded-full border-[3px] border-[#EB0003] border-t-transparent animate-spin" />
            <span className="text-[12px] font-bold text-[#a8a29e] uppercase tracking-widest">Creating squad...</span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-5 py-4">
            <div className="w-16 h-16 rounded-full bg-[#10b981]/10 border-2 border-[#10b981]/40 flex items-center justify-center">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            </div>
            <div className="text-center">
              <div className="text-[20px] font-black text-white uppercase italic">{createdGroup?.name}</div>
              <div className="text-[10px] font-bold text-[#10b981] uppercase tracking-wide mt-1">Squad Created!</div>
            </div>
            <div className="bg-[#1a1a1a] border border-[#EB0003]/20 rounded-2xl px-6 py-5 flex flex-col items-center gap-2 w-full">
              <div className="text-[9px] font-bold text-[#78716c] uppercase tracking-wide">Share this join code with your teammates</div>
              <div className="text-[32px] font-black text-[#EB0003] italic tracking-widest">{createdGroup?.code}</div>
              <button onClick={handleCopy} className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wide border transition-all mt-1 ${copied ? 'bg-[#10b981]/10 border-[#10b981]/40 text-[#10b981]' : 'bg-[#292524] border-white/10 text-[#a8a29e] hover:border-white/30'}`}>
                {copied ? '✓ Copied!' : 'Copy Code'}
              </button>
            </div>
            <button onClick={onClose} className="bg-white/[0.06] border border-white/10 py-3 px-8 rounded-2xl text-[12px] font-black text-[#a8a29e] uppercase tracking-[2px] hover:bg-white/10 transition-colors">Done</button>
          </div>
        )}
      </div>
    </div>
  );
}


/* ─── Join Group Modal ─── */
function JoinGroupModal({ onClose, onJoined }) {
  const [code, setCode] = useState('');
  const [joinStatus, setJoinStatus] = useState('idle'); // 'idle'|'loading'|'success'|'error'|'confirm_leave'
  const [errorMsg, setErrorMsg] = useState('');
  const [joinedGroup, setJoinedGroup] = useState(null);
  const [leavingLoading, setLeavingLoading] = useState(false);

  const attemptJoin = async (codeVal) => {
    setJoinStatus('loading');
    setErrorMsg('');
    try {
      const group = await joinGroup(codeVal.trim().toUpperCase());
      setJoinedGroup(group);
      setJoinStatus('success');
      onJoined?.(group);
    } catch (err) {
      if (err.code === 'ALREADY_IN_A_GROUP') {
        setJoinStatus('confirm_leave');
      } else if (err.code === 'ALREADY_IN_THIS_GROUP') {
        setErrorMsg("You're already a member of this group!");
        setJoinStatus('error');
      } else {
        setErrorMsg(err.message || 'Invalid code. Check with your group admin.');
        setJoinStatus('error');
      }
    }
  };

  const handleLeaveAndJoin = async () => {
    setLeavingLoading(true);
    try {
      await leaveGroup();
      await attemptJoin(code);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to leave current group.');
      setJoinStatus('error');
    } finally {
      setLeavingLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[160] flex flex-col justify-end" style={{ animation: 'fadeIn 0.2s ease' }}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-[#111] rounded-t-[28px] border-t border-white/[0.08] px-5 pt-4 pb-10 z-10 flex flex-col gap-4" style={{ animation: 'slideUp 0.3s ease' }}>
        <div className="w-10 h-1 bg-[#333] rounded-full mx-auto" />
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[19px] font-black text-white uppercase italic">Join Group</div>
            <div className="text-[9px] font-bold text-[#78716c] uppercase tracking-[1.5px] mt-0.5">Enter your invite code</div>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full bg-[#1a1a1a] border border-white/10 flex items-center justify-center text-[#a8a29e] hover:text-white text-lg font-bold transition-all">×</button>
        </div>

        {joinStatus === 'confirm_leave' ? (
          <div className="flex flex-col gap-4">
            <div className="bg-[#f59e0b]/10 border border-[#f59e0b]/30 rounded-2xl p-4 flex items-start gap-3">
              <span className="text-xl">⚠️</span>
              <div>
                <div className="text-[13px] font-black text-white mb-1">Already in a Group</div>
                <div className="text-[11px] text-[#a8a29e] leading-relaxed">You're currently in another group. Do you want to leave it and join this one?</div>
              </div>
            </div>
            <button
              onClick={handleLeaveAndJoin}
              disabled={leavingLoading}
              className="bg-[#f59e0b] py-4 rounded-2xl text-[13px] font-black text-white uppercase tracking-[2px] shadow-[0_6px_12px_rgba(245,158,11,0.35)] hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {leavingLoading ? <><div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />Leaving...</> : 'Leave & Join New Group'}
            </button>
            <button onClick={() => setJoinStatus('idle')} className="py-3 rounded-2xl text-[12px] font-black text-[#a8a29e] border border-white/10 hover:border-white/30 transition-colors">Cancel</button>
          </div>
        ) : joinStatus === 'success' ? (
          <div className="flex flex-col items-center gap-5 py-4">
            <div className="w-16 h-16 rounded-full bg-[#3b82f6]/10 border-2 border-[#3b82f6]/40 flex items-center justify-center">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            </div>
            <div className="text-center">
              <div className="text-[20px] font-black text-white uppercase italic">You're In!</div>
              <div className="text-[13px] font-black text-[#3b82f6] mt-1">{joinedGroup?.name}</div>
              <div className="text-[10px] font-bold text-[#3b82f6] uppercase tracking-wide mt-0.5">Successfully joined the group</div>
            </div>
            <div className="bg-[#1a1a1a] border border-[#3b82f6]/20 rounded-2xl px-6 py-4 flex flex-col items-center gap-1 w-full">
              <div className="text-[9px] font-bold text-[#78716c] uppercase tracking-wide">Group Code Used</div>
              <div className="text-[22px] font-black text-[#3b82f6] italic tracking-widest">{code}</div>
            </div>
            <button onClick={onClose} className="bg-[#3b82f6] py-3 px-8 rounded-2xl text-[12px] font-black text-white uppercase tracking-[2px] hover:opacity-90 transition-opacity">Done</button>
          </div>
        ) : (
          <>
            <div className="bg-[#1a1a1a] border border-[#3b82f6]/20 rounded-2xl p-4 flex items-center gap-3">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
              <span className="text-[11px] font-semibold text-[#78716c]">Ask your group admin to share the group code with you</span>
            </div>
            <div>
              <div className="text-[10px] font-black text-[#78716c] uppercase tracking-wide mb-2">Group Code</div>
              <input
                type="text"
                placeholder="e.g. TEAM-X9KA"
                value={code}
                onChange={e => setCode(e.target.value.toUpperCase())}
                onKeyDown={e => e.key === 'Enter' && attemptJoin(code)}
                className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-3.5 text-white text-[18px] font-black italic tracking-widest outline-none focus:border-[#3b82f6]/60 placeholder:text-[#292524] placeholder:text-[14px] placeholder:not-italic placeholder:tracking-normal transition-colors text-center"
              />
              {joinStatus === 'error' && (
                <div className="flex items-center gap-1.5 mt-2">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#EB0003" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                  <span className="text-[10px] font-bold text-[#EB0003]">{errorMsg}</span>
                </div>
              )}
            </div>
            <button
              onClick={() => attemptJoin(code)}
              disabled={!code.trim() || joinStatus === 'loading'}
              className="bg-[#3b82f6] py-4 rounded-2xl border-none cursor-pointer text-[13px] font-black text-white uppercase tracking-[2px] shadow-[0_6px_12px_rgba(59,130,246,0.35)] hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {joinStatus === 'loading' ? <><div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />Joining...</> : 'Join Group'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}



// Fixed radar palette — visually distinct so comparison is instant
const RADAR_COLOR_1 = '#38bdf8'; // sky-blue  (Member 1)
const RADAR_COLOR_2 = '#fbbf24'; // warm amber (Member 2)

function RadarChart({ user1, user2 }) {
  const size = 200;
  const center = size / 2;
  const radius = (size - 40) / 2;

  const labels = ['Area', 'Speed', 'Defense', 'Activity', 'Stamina'];
  const keys   = ['area', 'speed', 'defense', 'activity', 'stamina'];

  const getPoints = (stats) =>
    keys.map((key, i) => {
      const angle = (Math.PI / 2) + (2 * Math.PI * i / keys.length);
      const val   = (stats[key] || 10) / 100;
      return `${center - Math.cos(angle) * radius * val},${center - Math.sin(angle) * radius * val}`;
    }).join(' ');

  const poly1 = getPoints(user1?.stats || {});
  const poly2 = getPoints(user2?.stats || {});

  return (
    <div className="relative flex justify-center items-center w-full my-2">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible filter drop-shadow-lg">

        {/* Web grid */}
        {[0.2, 0.4, 0.6, 0.8, 1].map((scale) => (
          <polygon
            key={scale}
            points={keys.map((_, i) => {
              const angle = (Math.PI / 2) + (2 * Math.PI * i / keys.length);
              return `${center - Math.cos(angle) * radius * scale},${center - Math.sin(angle) * radius * scale}`;
            }).join(' ')}
            fill="none"
            stroke="rgba(125,211,252,0.12)"
            strokeWidth="1"
          />
        ))}

        {/* Axes */}
        {keys.map((_, i) => {
          const angle = (Math.PI / 2) + (2 * Math.PI * i / keys.length);
          return (
            <line key={i}
              x1={center} y1={center}
              x2={center - Math.cos(angle) * radius}
              y2={center - Math.sin(angle) * radius}
              stroke="rgba(110,231,183,0.15)" strokeWidth="1"
            />
          );
        })}

        {/* User 2 — light green (drawn below so user1 is on top) */}
        {user2 && (
          <polygon
            points={poly2}
            fill={RADAR_COLOR_2}
            fillOpacity={0.40}
            stroke={RADAR_COLOR_2}
            strokeWidth="2"
            strokeLinejoin="round"
            className="transition-all duration-700 ease-out"
          />
        )}

        {/* User 1 — light blue */}
        {user1 && (
          <polygon
            points={poly1}
            fill={RADAR_COLOR_1}
            fillOpacity={0.45}
            stroke={RADAR_COLOR_1}
            strokeWidth="2.5"
            strokeLinejoin="round"
            className="transition-all duration-700 ease-out"
          />
        )}

        {/* Labels */}
        {keys.map((_, i) => {
          const angle = (Math.PI / 2) + (2 * Math.PI * i / keys.length);
          const lr = radius + 15;
          return (
            <text key={i}
              x={center - Math.cos(angle) * lr}
              y={center - Math.sin(angle) * lr}
              fill="#94a3b8" fontSize="9" fontWeight="800"
              textAnchor="middle" alignmentBaseline="middle"
              className="uppercase tracking-widest"
            >
              {labels[i]}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

/* ─── Main Modes Page ─── */
export default function Modes() {
  const navigate = useNavigate();
  const [mode, setMode] = useState('global');
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showGroupMenu, setShowGroupMenu] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showJoinGroup, setShowJoinGroup] = useState(false);
  const [fabRotated, setFabRotated] = useState(false);

  // Live group state from backend
  const [myGroup, setMyGroup] = useState(null);
  const [groupLoading, setGroupLoading] = useState(true);

  // Comparison selectors — derived from live group members or fallback to static
  const memberList = myGroup?.members?.length > 0 ? myGroup.members : TEAM_MEMBERS.map(m => ({ ...m, username: m.name }));
  const [compare1, setCompare1] = useState(null);
  const [compare2, setCompare2] = useState(null);

  // Fetch the user's group on mount
  useEffect(() => {
    getMyGroup()
      .then(group => {
        setMyGroup(group);
        if (group?.members?.length > 0) {
          setCompare1({ ...group.members[0], stats: TEAM_MEMBERS[0]?.stats || {area:50,speed:50,defense:50,activity:50,stamina:50} });
          setCompare2({ ...group.members[Math.min(1, group.members.length - 1)], stats: TEAM_MEMBERS[1]?.stats || {area:40,speed:60,defense:40,activity:70,stamina:45} });
        } else {
          setCompare1(TEAM_MEMBERS[0]);
          setCompare2(TEAM_MEMBERS[3]);
        }
      })
      .catch(() => {
        setCompare1(TEAM_MEMBERS[0]);
        setCompare2(TEAM_MEMBERS[3]);
      })
      .finally(() => setGroupLoading(false));
  }, []);

  const handleGroupCreated = (group) => {
    setMyGroup(group);
    if (group.members?.length > 0) {
      setCompare1({ ...group.members[0], stats: TEAM_MEMBERS[0]?.stats });
      setCompare2({ ...group.members[Math.min(1, group.members.length-1)], stats: TEAM_MEMBERS[1]?.stats });
    }
  };

  const handleGroupJoined = (group) => {
    setMyGroup(group);
    if (group.members?.length > 0) {
      setCompare1({ ...group.members[0], stats: TEAM_MEMBERS[0]?.stats });
      setCompare2({ ...group.members[Math.min(1, group.members.length-1)], stats: TEAM_MEMBERS[1]?.stats });
    }
  };


  return (
    <div className="bg-black min-h-screen">
      <style>{`
        @keyframes fadeIn { from { opacity:0 } to { opacity:1 } }
        @keyframes slideUp { from { transform:translateY(30px); opacity:0 } to { transform:translateY(0); opacity:1 } }
      `}</style>

      <div className="px-[18px] pt-4 pb-[120px] flex flex-col gap-4">

        {/* Mode Toggle */}
        <div className="flex bg-[#1a1a1a] rounded-xl p-1 gap-1">
          {[['global','Global Mode'],['group','Group Mode']].map(([m,label]) => (
            <button key={m} onClick={() => setMode(m)}
              className={`flex-1 py-3 rounded-[10px] border-none cursor-pointer text-[11px] font-black uppercase tracking-wide transition-all ${
                mode === m ? 'bg-[#EB0003] text-white shadow-[0_4px_8px_rgba(235,0,3,0.3)]' : 'bg-transparent text-[#78716c]'
              }`}>
              {label}
            </button>
          ))}
        </div>


        {/* ─── GROUP MODE ─── */}
        {mode === 'group' && (
          <div className="flex flex-col gap-3">
            <h2 className="text-[22px] font-black text-white uppercase italic tracking-tight">Your Group</h2>

            {groupLoading ? (
              <div className="flex flex-col items-center gap-4 py-12">
                <div className="w-10 h-10 rounded-full border-[3px] border-[#EB0003] border-t-transparent animate-spin" />
                <span className="text-[11px] font-bold text-[#57534e] uppercase tracking-widest">Loading group...</span>
              </div>
            ) : !myGroup ? (
              /* ── No Group: Inline Create / Join ── */
              <NoGroupInline
                onCreated={group => { handleGroupCreated(group); }}
                onJoined={group => { handleGroupJoined(group); }}
              />
            ) : (
              <>
            {/* Clickable Group Frame */}
            <div
              onClick={() => setShowLeaderboard(true)}
              className="bg-[#222] p-[18px] rounded-[18px] border-l-4 border-[#EB0003] flex flex-col gap-4 cursor-pointer active:scale-[0.98] transition-transform select-none"
              style={{ WebkitTapHighlightColor: 'transparent' }}
            >
              <div className="flex justify-between">
                <div>
                  <div className="text-[22px] font-black text-white uppercase italic mb-2">
                    {groupLoading ? '...' : myGroup?.name || '10 POINTERS'}
                  </div>
                  <div className="flex items-center">
                    {(myGroup?.members || []).slice(0, 3).map((m, i) => (
                      <div key={m.user_id} style={{ backgroundColor: m.color, marginLeft: i === 0 ? 0 : -8 }} className="w-7 h-7 rounded-full border-2 border-black" />
                    ))}
                    {(myGroup?.members?.length || 0) > 3 && (
                      <div className="w-7 h-7 rounded-full bg-[#1a1a1a] border-2 border-black -ml-2 flex items-center justify-center">
                        <span className="text-[9px] font-bold text-[#a8a29e]">+{(myGroup.members.length - 3)}</span>
                      </div>
                    )}
                    {!myGroup && (
                      <div className="text-[10px] text-[#57534e] italic">No group yet</div>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[32px] font-black text-[#EB0003] italic">#12</div>
                  <div className="text-[8px] font-bold text-[#78716c] uppercase tracking-[1.5px]">REGIONAL RANK</div>
                </div>
              </div>

              <div className="flex items-center gap-3 bg-black/40 p-3 rounded-xl border border-white/[0.06]">
                <div className="flex-1">
                  <div className="text-[8px] font-bold text-[#78716c] uppercase tracking-wide">Captured Territory</div>
                  <div className="text-[18px] font-black text-white italic">142.5 KM²</div>
                </div>
                <div className="w-px h-8 bg-white/[0.08]" />
                <div className="flex-1 text-right">
                  <div className="text-[8px] font-bold text-[#78716c] uppercase tracking-wide">Avg Speed</div>
                  <div className="text-[18px] font-black text-[#EB0003] italic">5.4 km/h</div>
                </div>
              </div>

              {/* Tap hint */}
              <div className="flex items-center gap-1.5 justify-center">
                <span className="text-[9px] font-bold text-[#57534e] uppercase tracking-wide">Tap to view leaderboard</span>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#57534e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
              </div>
            </div>

            {/* ─── MEMBER COMPARISON RADAR ─── */}
            <div className="bg-gradient-to-b from-[#1a1a1a] to-[#111] p-[20px] rounded-[22px] border border-white/[0.05] flex flex-col gap-5 mt-1 shadow-lg">
              <div className="flex justify-between items-center">
                <div className="text-[14px] md:text-[16px] font-black text-white uppercase italic tracking-tight">Compare Stats</div>
                <div className="text-[9px] md:text-[10px] font-bold text-[#78716c] bg-white/5 py-1 px-2.5 rounded-full uppercase tracking-widest border border-white/5">Radar View</div>
              </div>
              
              <RadarChart user1={compare1} user2={compare2} />
              
              <div className="flex items-center gap-2">
                <div className="flex-1 flex flex-col gap-2 relative">
                  <div className="flex items-center gap-1.5">
                     <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: RADAR_COLOR_1 }} />
                     <div className="text-[9px] font-bold text-[#a8a29e] uppercase tracking-wide">Member 1</div>
                  </div>
                  <div className="relative">
                    <select 
                      className="w-full appearance-none bg-[#292524] hover:bg-[#332f2e] transition-colors border border-white/10 rounded-xl py-2.5 px-3 pr-8 text-[12px] font-black text-white outline-none focus:border-white/30"
                      style={{ color: RADAR_COLOR_1 }}
                      value={compare1?.username || compare1?.name || ''}
                      onChange={(e) => {
                        const found = memberList.find(m => (m.username || m.name) === e.target.value);
                        if (found) setCompare1({ ...found, stats: found.stats || TEAM_MEMBERS[0]?.stats });
                      }}
                    >
                      {memberList.map(m => <option key={m.user_id || m.name} value={m.username || m.name}>{m.username || m.name}</option>)}
                    </select>
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#78716c] text-[10px]">▼</div>
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center pt-5 px-1">
                  <span className="text-[11px] font-black text-[#57534e] italic">VS</span>
                </div>

                <div className="flex-1 flex flex-col gap-2 relative">
                   <div className="flex items-center gap-1.5">
                     <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: RADAR_COLOR_2 }} />
                     <div className="text-[9px] font-bold text-[#a8a29e] uppercase tracking-wide">Member 2</div>
                  </div>
                  <div className="relative">
                    <select 
                      className="w-full appearance-none bg-[#292524] hover:bg-[#332f2e] transition-colors border border-white/10 rounded-xl py-2.5 px-3 pr-8 text-[12px] font-black text-white outline-none focus:border-white/30"
                      style={{ color: compare2?.color }}
                      value={compare2?.username || compare2?.name || ''}
                      onChange={(e) => {
                        const found = memberList.find(m => (m.username || m.name) === e.target.value);
                        if (found) setCompare2({ ...found, stats: found.stats || TEAM_MEMBERS[1]?.stats });
                      }}
                    >
                      {memberList.map(m => <option key={m.user_id || m.name} value={m.username || m.name}>{m.username || m.name}</option>)}
                    </select>
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#78716c] text-[10px]">▼</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating + FAB */}
            <div className="fixed bottom-[90px] right-5 z-50">
              <button
                onClick={() => { setShowGroupMenu(v => !v); setFabRotated(v => !v); }}
                className="w-14 h-14 rounded-full bg-[#EB0003] border-none flex items-center justify-center shadow-[0_6px_20px_rgba(235,0,3,0.5)] cursor-pointer hover:opacity-90 active:scale-95 transition-all duration-200"
                style={{ transform: fabRotated ? 'rotate(45deg)' : 'rotate(0deg)', transition: 'transform 0.25s ease, opacity 0.2s' }}
                aria-label="Create or Join Group"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
              </button>
            </div>
            </>
            )}
          </div>
        )}


        {/* ─── GLOBAL MODE ─── */}
        {mode === 'global' && (
          <div className="flex flex-col gap-3">
            <h1 className="text-[40px] font-black text-white uppercase italic leading-[1.1] tracking-[-1px]">
              Global Dominance
            </h1>

            {/* ── Your Rank Banner ── */}
            {(() => {
              const authUser = getCurrentUser();
              const displayName = authUser?.name || 'You';
              const user = GLOBAL.find(g => g.isUser);
              return (
                <div className="flex items-center gap-4 border-2 border-[#EB0003] rounded-2xl px-5 py-4" style={{ background: 'linear-gradient(to right, rgba(235,0,3,0.10), transparent)' }}>
                  <div className="flex flex-col items-center justify-center bg-[#EB0003] rounded-xl w-14 h-14 flex-shrink-0">
                    <span className="text-[8px] font-black text-white/70 uppercase tracking-wide">Rank</span>
                    <span className="text-[22px] font-black text-white italic leading-none">#{user.rank}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-black text-[#78716c] uppercase tracking-[1.5px]">Your Standing</div>
                    <div className="text-[17px] font-black text-white italic truncate">{displayName} <span className="text-[13px] font-bold text-[#a8a29e] not-italic">(You)</span></div>
                    <div className="flex items-center gap-3 mt-0.5">
                      <span className="text-[11px] font-bold text-[#EB0003]">{user.area}</span>
                      <span className="text-[10px] font-semibold text-[#57534e]">{user.speed}</span>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="text-[9px] font-bold text-[#57534e] uppercase tracking-wide">To Top 10</div>
                    <div className="text-[15px] font-black text-[#f59e0b] italic">+{user.rank - 10} spots</div>
                  </div>
                </div>
              );
            })()}

            {/* ── Top 10 List ── */}
            <div className="text-[11px] font-black text-[#57534e] uppercase tracking-[2px] mt-1">Top 10 Global</div>
            <div className="flex flex-col gap-2">
              {GLOBAL.filter(g => !g.isUser).map((item) => {
                const medals = { 1: '🥇', 2: '🥈', 3: '🥉' };
                const isTop3 = item.rank <= 3;
                return (
                  <div
                    key={item.rank}
                    className={`flex items-center gap-3 px-4 py-3 rounded-2xl border transition-colors ${
                      isTop3
                        ? 'bg-[#1e1a1a] border-[#EB0003]/20'
                        : 'bg-[#1a1a1a] border-white/[0.04]'
                    }`}
                  >
                    {/* Rank */}
                    <div className="w-8 flex items-center justify-center flex-shrink-0">
                      {medals[item.rank] ? (
                        <span className="text-[18px]">{medals[item.rank]}</span>
                      ) : (
                        <span className="text-[14px] font-black text-[#44403c] italic">#{item.rank}</span>
                      )}
                    </div>

                    {/* Avatar */}
                    <div className={`w-10 h-10 rounded-full bg-[#292524] flex items-center justify-center flex-shrink-0 border ${
                      isTop3 ? 'border-[#EB0003]/40' : 'border-white/[0.06]'
                    }`}>
                      <span className={`text-[13px] font-black ${isTop3 ? 'text-[#EB0003]' : 'text-[#57534e]'}`}>
                        {item.name[0]}
                      </span>
                    </div>

                    {/* Name + Speed */}
                    <div className="flex-1 min-w-0">
                      <div className={`text-[13px] font-bold uppercase truncate ${isTop3 ? 'text-white' : 'text-[#a8a29e]'}`}>
                        {item.name}
                      </div>
                      <div className="text-[9px] font-semibold text-[#57534e] mt-0.5 tracking-wide">{item.speed}</div>
                    </div>

                    {/* Territory */}
                    <span className={`text-[14px] font-black italic flex-shrink-0 ${
                      isTop3 ? 'text-[#EB0003]' : 'text-[#78716c]'
                    }`}>{item.area}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ─── Leaderboard Modal ─── */}
      {showLeaderboard && (
        <LeaderboardModal
          onClose={() => setShowLeaderboard(false)}
          onMapClick={() => { setShowLeaderboard(false); navigate('/map?filter=group'); }}
          group={myGroup}
        />
      )}

      {/* ─── Group Action Menu ─── */}
      {showGroupMenu && (
        <GroupActionMenu
          onClose={() => { setShowGroupMenu(false); setFabRotated(false); }}
          onCreateGroup={() => { setShowGroupMenu(false); setFabRotated(false); setShowCreateGroup(true); }}
          onJoinGroup={() => { setShowGroupMenu(false); setFabRotated(false); setShowJoinGroup(true); }}
        />
      )}

      {/* ─── Create Group Modal ─── */}
      {showCreateGroup && (
        <CreateGroupModal
          onClose={() => setShowCreateGroup(false)}
          onCreated={(group) => { handleGroupCreated(group); setShowCreateGroup(false); }}
        />
      )}

      {/* ─── Join Group Modal ─── */}
      {showJoinGroup && (
        <JoinGroupModal
          onClose={() => setShowJoinGroup(false)}
          onJoined={(group) => { handleGroupJoined(group); setShowJoinGroup(false); }}
        />
      )}
    </div>
  );
}