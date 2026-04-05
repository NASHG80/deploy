import { useState, useRef, useEffect, useCallback } from 'react';
import { getGlobalPoints, setGlobalPoints, subscribePoints } from '../../services/pointsStore';
import {
  Heart, MessageCircle, Share2, Medal, Zap, Navigation,
  Check, Plus, X, MapPin, Timer, Gauge, Maximize2, Trophy,
  Target, Flame, Clock, Star, Crown, ChevronRight,
  Dumbbell, Video, CameraOff, Circle, User,
} from 'lucide-react';
import {
  fetchPosts, fetchUnpostedRuns, createPost,
  toggleLike as apiToggleLike, addComment as apiAddComment,
  fetchChallenges, startChallenge, claimChallenge, fetchRoyaltyPoints,
} from '../../services/communityApi';
import { useTranslation } from 'react-i18next';

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || '';

/**
 * Build a Mapbox Static Image URL with the actual GPS route drawn as a red path.
 * Uses the Mapbox GeoJSON overlay. Falls back to a plain tile if no coords.
 * @param {Array} coords - [[lng, lat], ...] simplified GPS path
 */
function buildRouteMapUrl(coords, w = 800, h = 300) {
  if (!MAPBOX_TOKEN) return null;
  const base = `https://api.mapbox.com/styles/v1/mapbox/dark-v11/static`;

  if (!coords || coords.length < 2) {
    return `${base}/77.6175,12.9352,13/${w}x${h}@2x?access_token=${MAPBOX_TOKEN}`;
  }

  try {
    // Downsample to ≤ 60 pts so URL stays under Mapbox's ~8 KB limit
    const step = Math.max(1, Math.floor(coords.length / 60));
    const simple = coords.filter((_, i) => i % step === 0);

    const geojson = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { stroke: '#EB0003', 'stroke-width': 4, 'stroke-opacity': 0.95 },
          geometry: { type: 'LineString', coordinates: simple },
        },
        { type: 'Feature', properties: { 'marker-color': '#22c55e', 'marker-size': 'small' },
          geometry: { type: 'Point', coordinates: simple[0] } },
        { type: 'Feature', properties: { 'marker-color': '#EB0003', 'marker-size': 'small' },
          geometry: { type: 'Point', coordinates: simple[simple.length - 1] } },
      ],
    });
    return `${base}/geojson(${encodeURIComponent(geojson)})/auto/${w}x${h}@2x?padding=40&access_token=${MAPBOX_TOKEN}`;
  } catch {
    return `${base}/77.6175,12.9352,13/${w}x${h}@2x?access_token=${MAPBOX_TOKEN}`;
  }
}

// ── Royalty points hook (reads from shared store) ───────────────
function useRoyaltyPoints() {
  const [pts, setPts] = useState(getGlobalPoints());
  useEffect(() => subscribePoints(setPts), []);
  return [pts, setGlobalPoints];
}

// ── Demo route coords (Bangalore loops) ──────────────────────────
const DEMO_ROUTE_1 = [
  [77.6175, 12.9352], [77.6210, 12.9370], [77.6255, 12.9395],
  [77.6290, 12.9420], [77.6315, 12.9460], [77.6300, 12.9500],
  [77.6260, 12.9530], [77.6210, 12.9520], [77.6170, 12.9495],
  [77.6140, 12.9460], [77.6130, 12.9415], [77.6150, 12.9375], [77.6175, 12.9352],
];
const DEMO_ROUTE_2 = [
  [77.6080, 12.9280], [77.6110, 12.9310], [77.6145, 12.9330],
  [77.6160, 12.9300], [77.6140, 12.9265], [77.6105, 12.9250], [77.6080, 12.9280],
];

// ── Demo seed runs (always shown in compose modal) ───────────────
const DEMO_RUNS = [
  {
    id: 'demo-run-01',
    activity_type: 'run',
    created_at: new Date(Date.now() - 3600_000).toISOString(),
    stats: { distance: '8.4 KM', pace: "5'12\"", time: '43:22', area: '1.2 KM²' },
    route_coords: DEMO_ROUTE_1,
    _demo: true,
  },
  {
    id: 'demo-run-02',
    activity_type: 'jog',
    created_at: new Date(Date.now() - 86400_000 * 2).toISOString(),
    stats: { distance: '5.1 KM', pace: "6'30\"", time: '33:10', area: '0.6 KM²' },
    route_coords: DEMO_ROUTE_2,
    _demo: true,
  },
];

// ── Feed starts empty — posts come from backend or user compose ──
const SEED_POSTS = [];

// ── 20 Hardcoded challenges (mirrors backend — no extra fetch needed) ──
function getChallengeIcon(category, size = 22) {
  const map = {
    Territory:   <Navigation size={size} />,
    Streak:      <Flame size={size} />,
    Time:        <Clock size={size} />,
    Speed:       <Zap size={size} />,
    Exploration: <MapPin size={size} />,
    Distance:    <Target size={size} />,
    Social:      <Star size={size} />,
    Weather:     <Gauge size={size} />,
    Rank:        <Crown size={size} />,
    Milestone:   <Trophy size={size} />,
  };
  return map[category] ?? <Medal size={size} />;
}

const STATIC_CHALLENGES = [
  { id: 'c01', title: 'First Blood',       desc: 'Secure your very first zone.',                     target: 1,    points: 100,  category: 'Territory'  },
  { id: 'c02', title: 'Sector Dominator',  desc: 'Capture 3 distinct zones in a single day.',        target: 3,    points: 500,  category: 'Territory'  },
  { id: 'c03', title: 'Iron Lungs',        desc: 'Maintain a 5-day running streak (≥ 2 km).',        target: 5,    points: 1000, category: 'Streak'     },
  { id: 'c04', title: 'Night Stalker',     desc: 'Complete a run between 12 AM and 4 AM.',           target: 1,    points: 250,  category: 'Time'       },
  { id: 'c05', title: 'Speed Demon',       desc: 'Average pace under 5 min/km for a full run.',     target: 1,    points: 400,  category: 'Speed'      },
  { id: 'c06', title: 'City Mapper',       desc: 'Own zones in 3 different neighbourhoods.',         target: 3,    points: 600,  category: 'Exploration'},
  { id: 'c07', title: 'Marathon King',     desc: 'Run a total of 42 km in one week.',                target: 42,   points: 2000, category: 'Distance'   },
  { id: 'c08', title: 'Weekend Warrior',   desc: 'Run on both Saturday and Sunday.',                 target: 2,    points: 300,  category: 'Streak'     },
  { id: 'c09', title: 'Shadow Clone',      desc: 'Post 3 activities to the community feed.',         target: 3,    points: 150,  category: 'Social'     },
  { id: 'c10', title: 'Zone Flipper',      desc: 'Recapture a zone previously stolen from you.',    target: 1,    points: 350,  category: 'Territory'  },
  { id: 'c11', title: 'Dawn Patrol',       desc: 'Run before 6 AM.',                                target: 1,    points: 200,  category: 'Time'       },
  { id: 'c12', title: 'Endurance Beast',   desc: 'Complete a run longer than 90 minutes.',           target: 1,    points: 800,  category: 'Distance'   },
  { id: 'c13', title: 'Social Butterfly',  desc: 'Receive 10 likes on your posts.',                  target: 10,   points: 200,  category: 'Social'     },
  { id: 'c14', title: 'Heat Seeker',       desc: 'Run in the same zone 3 days in a row.',            target: 3,    points: 450,  category: 'Territory'  },
  { id: 'c15', title: 'Cold Blood',        desc: 'Run when outdoor temp is below 15°C.',             target: 1,    points: 300,  category: 'Weather'    },
  { id: 'c16', title: 'Phantom Runner',    desc: 'Complete a run without pausing once.',             target: 1,    points: 500,  category: 'Speed'      },
  { id: 'c17', title: 'Empire Builder',    desc: 'Own 10 or more zones simultaneously.',             target: 10,   points: 1500, category: 'Territory'  },
  { id: 'c18', title: 'Pack Leader',       desc: 'Finish in the top 3 of your sector leaderboard.',  target: 1,    points: 700,  category: 'Rank'       },
  { id: 'c19', title: 'Commuter Crusader', desc: 'Run 5 km between 7 AM and 9 AM.',                  target: 1,    points: 250,  category: 'Time'       },
  { id: 'c20', title: 'Legendary Status',  desc: 'Earn 5,000 royalty points total.',                  target: 5000, points: 2500, category: 'Milestone'  },
];

// ── Helpers ───────────────────────────────────────────────────────
function fmtDate(iso) {
  try {
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch { return ''; }
}


// ── Animation wrapper ─────────────────────────────────────────────
function FadeIn({ children, delay = 0 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.opacity = '0';
    el.style.transform = 'translateY(16px)';
    el.style.transition = `opacity 0.4s ease ${delay}ms, transform 0.4s ease ${delay}ms`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.opacity = '1'; el.style.transform = 'translateY(0)';
    }));
  }, [delay]);
  return <div ref={ref}>{children}</div>;
}

// ── Toast ─────────────────────────────────────────────────────────
function Toast({ msg, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2800);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="fixed bottom-[96px] left-1/2 -translate-x-1/2 z-[200] bg-[#1a1a1a] border border-white/10 text-white text-[12px] font-bold px-5 py-3 rounded-full shadow-2xl whitespace-nowrap"
      style={{ animation: 'slideUp 0.25s ease' }}>
      {msg}
    </div>
  );
}

/* ── Deterministic avatar color palette ─────────────────────────── */
const AVATAR_PALETTES = [
  { bg: '#EB0003', skin: '#FDBCB4', hair: '#3D2314', shirt: '#EB0003' },
  { bg: '#3b82f6', skin: '#F5D0A9', hair: '#1a1a1a', shirt: '#3b82f6' },
  { bg: '#22c55e', skin: '#D2956A', hair: '#2C1B0E', shirt: '#22c55e' },
  { bg: '#a855f7', skin: '#FDBCB4', hair: '#4A2511', shirt: '#a855f7' },
  { bg: '#f97316', skin: '#C68642', hair: '#1a1a1a', shirt: '#f97316' },
  { bg: '#06b6d4', skin: '#F5D0A9', hair: '#3D2314', shirt: '#06b6d4' },
  { bg: '#ec4899', skin: '#FDBCB4', hair: '#1a1a1a', shirt: '#ec4899' },
  { bg: '#eab308', skin: '#D2956A', hair: '#2C1B0E', shirt: '#eab308' },
];

function hashName(name) {
  let h = 0;
  for (let i = 0; i < (name?.length || 0); i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Cute 2D flat-design runner avatar — deterministic by username */
function RunnerAvatar({ name = 'User', size = 44, className = '' }) {
  const pal = AVATAR_PALETTES[hashName(name) % AVATAR_PALETTES.length];
  const _r = size / 2;
  return (
    <div
      className={`rounded-full flex items-center justify-center overflow-hidden shrink-0 ${className}`}
      style={{ width: size, height: size, background: `${pal.bg}25`, border: `2px solid ${pal.bg}50` }}
    >
      <svg viewBox="0 0 64 64" width={size * 0.75} height={size * 0.75} fill="none">
        {/* Body */}
        <rect x="22" y="34" width="20" height="18" rx="6" fill={pal.shirt} />
        {/* Head */}
        <circle cx="32" cy="22" r="12" fill={pal.skin} />
        {/* Hair */}
        <ellipse cx="32" cy="14" rx="12" ry="7" fill={pal.hair} />
        {/* Eyes */}
        <circle cx="27" cy="23" r="1.8" fill="#1a1a1a" />
        <circle cx="37" cy="23" r="1.8" fill="#1a1a1a" />
        {/* Smile */}
        <path d="M28 28 Q32 32 36 28" stroke="#1a1a1a" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        {/* Arms — running pose */}
        <line x1="22" y1="38" x2="14" y2="44" stroke={pal.skin} strokeWidth="3.5" strokeLinecap="round" />
        <line x1="42" y1="38" x2="50" y2="32" stroke={pal.skin} strokeWidth="3.5" strokeLinecap="round" />
        {/* Legs */}
        <line x1="28" y1="52" x2="22" y2="62" stroke={pal.shirt} strokeWidth="3.5" strokeLinecap="round" />
        <line x1="36" y1="52" x2="44" y2="58" stroke={pal.shirt} strokeWidth="3.5" strokeLinecap="round" />
        {/* Shoes */}
        <circle cx="21" cy="63" r="2.5" fill="#1a1a1a" />
        <circle cx="45" cy="59" r="2.5" fill="#1a1a1a" />
      </svg>
    </div>
  );
}

/** Fullscreen map overlay */
function FullscreenMapModal({ src, onClose }) {
  if (!src) return null;
  return (
    <div className="fixed inset-0 z-[300] bg-black/95 flex items-center justify-center" onClick={onClose}>
      <button onClick={onClose} className="absolute top-5 right-5 z-10 w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white border-none cursor-pointer hover:bg-white/20 transition-colors">
        <X size={20} />
      </button>
      <img src={src} alt="Route map fullscreen" className="w-full h-full object-contain" onClick={e => e.stopPropagation()} />
    </div>
  );
}


// ── Compose Modal ─────────────────────────────────────────────────
function ComposeModal({ open, onClose, onPosted }) {
  const { t } = useTranslation();
  const [runs,      setRuns]      = useState([]);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [selectedRun, setSelectedRun] = useState(null);
  const [title,     setTitle]     = useState('');
  const [content,   setContent]   = useState('');
  const [posting,   setPosting]   = useState(false);
  const overlayRef = useRef(null);

  useEffect(() => {
    if (!open) { setSelectedRun(null); setTitle(''); setContent(''); return; } // eslint-disable-line react-hooks/set-state-in-effect
    setLoadingRuns(true);
    fetchUnpostedRuns()
      .then(apiRuns => setRuns([...apiRuns, ...DEMO_RUNS]))
      .catch(() => setRuns([...DEMO_RUNS]))
      .finally(() => setLoadingRuns(false));
  }, [open]);

  const handlePost = async () => {
    if (!title.trim() || posting) return;
    setPosting(true);

    // Build the map image using the actual route coords so the trail is visible
    const coords = selectedRun?.route_coords ?? DEMO_ROUTE_1;
    const mapImg = buildRouteMapUrl(coords);

    let postId = null;
    let postError = null;

    try {
      const newPost = await createPost({
        run_session_id: selectedRun?._demo ? null : selectedRun?.id ?? null,
        title:   title.trim(),
        content: content.trim(),
        map_img: mapImg,   // ← persist so reload shows same image
      });
      postId = newPost?.id;
    } catch (err) {
      postError = err?.message || 'Post failed';
      if (postError.includes('401') || postError.includes('Not authenticated')) {
        postError = 'Saved locally (login to sync)';
      }
    }

    const optimistic = {
      id:           postId ?? `local-${Date.now()}`,
      user:         'Jeet (YOU)',
      avatar:       'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200',
      activityType: selectedRun
        ? selectedRun.activity_type.charAt(0).toUpperCase() + selectedRun.activity_type.slice(1) + ' Run'
        : 'Territory Run',
      title:   title.trim(),
      content: content.trim(),
      time:    'just now',
      mapImg,
      stats:        selectedRun?.stats ?? { distance: '—', pace: '—', time: '—', area: '—' },
      likes:        0, hasLiked: false, isPR: false, comments: [],
      _error:       postError,
    };
    // Close first so the modal unmounts before any further state updates
    onClose();
    onPosted(optimistic, postError);
  };

  if (!open) return null;

  return (
    <div
      ref={overlayRef}
      onClick={e => { if (e.target === overlayRef.current) onClose(); }}
      className="fixed inset-0 z-[100] flex items-end bg-black/75 backdrop-blur-sm"
      style={{ animation: 'fadeInBg 0.2s ease' }}
    >
      <div
        className="w-full bg-[#111] rounded-t-[28px] border-t border-white/[0.06] pb-10 max-h-[92vh] overflow-y-auto"
        style={{ animation: 'slideUp 0.3s cubic-bezier(0.32,0.72,0,1)' }}
      >
        {/* Handle */}
        <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mt-4 mb-4" />

        {/* Header */}
        <div className="flex items-center justify-between px-6 mb-5">
          <span className="text-[16px] font-black text-white uppercase tracking-tight">{t('community.shareActivity')}</span>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/[0.06] flex items-center justify-center text-[#a8a29e] hover:text-white cursor-pointer border-none">
            <X size={16} />
          </button>
        </div>

        {/* Run picker */}
        <div className="px-6 mb-5">
          <div className="text-[10px] font-black text-[#57534e] uppercase tracking-widest mb-3">{t('community.selectRun')}</div>
          {loadingRuns ? (
            <div className="flex gap-2 overflow-x-auto pb-2">
              {[1,2].map(i => <div key={i} className="flex-shrink-0 w-36 h-[88px] bg-white/[0.03] rounded-2xl animate-pulse" />)}
            </div>
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
              {runs.map(r => {
                const sel = selectedRun?.id === r.id;
                return (
                  <button
                    key={r.id}
                    onClick={() => setSelectedRun(sel ? null : r)}
                    className={`flex-shrink-0 w-36 rounded-2xl p-3 text-left cursor-pointer border transition-all duration-200 bg-transparent ${sel ? 'border-[#EB0003] bg-[#EB0003]/8' : 'border-white/[0.06] hover:border-white/20'}`}
                  >
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="text-sm">{r.activity_type === 'run' ? <Zap size={14} className="text-[#EB0003]" /> : r.activity_type === 'jog' ? <Navigation size={14} className="text-[#f97316]" /> : <User size={14} className="text-[#57534e]" />}</span>
                      <span className="text-[11px] font-black text-white uppercase">{r.activity_type}</span>
                      {r._demo && <span className="text-[8px] text-[#57534e] font-bold uppercase tracking-wide">demo</span>}
                    </div>
                    <div className="text-[10px] text-[#57534e] mb-1">{fmtDate(r.created_at)}</div>
                    <div className="text-[12px] font-black text-[#EB0003]">{r.stats?.distance ?? '—'}</div>
                    {sel && <Check size={12} className="text-[#EB0003] mt-1" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Stats preview from selected run */}
        {selectedRun && (
          <div className="mx-6 mb-5 bg-white/[0.03] rounded-2xl p-4 border border-white/[0.05]">
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: t('community.dist'),  value: selectedRun.stats?.distance },
                { label: t('community.pace'),  value: selectedRun.stats?.pace },
                { label: t('community.time'),  value: selectedRun.stats?.time },
                { label: t('community.area'),  value: selectedRun.stats?.area },
              ].map(s => (
                <div key={s.label} className="text-center">
                  <div className="text-[8px] font-bold text-[#57534e] uppercase tracking-wide mb-0.5">{s.label}</div>
                  <div className="text-[12px] font-black text-white">{s.value ?? '—'}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="px-6">
          {/* Avatar + inputs */}
          <div className="flex items-center gap-3 mb-4">
            <RunnerAvatar name="Jeet" size={40} />
            <div className="text-[13px] font-bold text-white">Jeet (YOU)</div>
          </div>
          <input
            type="text" value={title} onChange={e => setTitle(e.target.value)}
            placeholder={t('community.titlePlaceholder')}
            className="w-full bg-transparent border-none outline-none text-[18px] font-black text-white placeholder:text-[#44403c] placeholder:font-black mb-3"
          />
          <textarea
            value={content} onChange={e => setContent(e.target.value)}
            placeholder={t('community.captionPlaceholder')}
            rows={3}
            className="w-full bg-transparent border-none outline-none resize-none text-[14px] text-white/80 placeholder:text-[#44403c] leading-[1.6] mb-5"
          />
          <div className="w-full h-px bg-white/[0.06] mb-5" />
          <button
            onClick={handlePost}
            disabled={!title.trim() || posting}
            className="w-full bg-[#EB0003] text-white py-4 rounded-2xl text-[13px] font-black uppercase tracking-[2px] shadow-[0_6px_20px_rgba(235,0,3,0.35)] hover:opacity-90 transition-opacity disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer border-none"
          >
            {posting ? t('community.posting') : t('community.postActivity')}
          </button>
        </div>
      </div>
      <style>{`
        @keyframes fadeInBg { from { opacity: 0 } to { opacity: 1 } }
        @keyframes slideUp  { from { transform: translateY(100%) } to { transform: translateY(0) } }
      `}</style>
    </div>
  );
}

// ── Post Card ─────────────────────────────────────────────────────
function PostCard({ post, onToggleLike, onAddComment, onShare }) {
  const { t } = useTranslation();
  const [showComments, setShowComments] = useState(false);
  const [commentText,  setCommentText]  = useState('');
  const [comments,     setComments]     = useState(post.comments || []);
  const [submitting,   setSubmitting]   = useState(false);
  const [fullscreenMap, setFullscreenMap] = useState(null);

  const handleComment = async () => {
    const txt = commentText.trim();
    if (!txt || submitting) return;
    setSubmitting(true);
    try {
      const newC = await onAddComment(post.id, txt);
      setComments(prev => [...prev, newC]);
      setCommentText('');
    } catch {
      // local fallback
      setComments(prev => [...prev, { id: `local-${Date.now()}`, user: 'Jeet (YOU)',
        avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200',
        text: txt, time: 'just now' }]);
      setCommentText('');
    } finally {
      setSubmitting(false);
    }
  };

    return (
    <>
      {fullscreenMap && <FullscreenMapModal src={fullscreenMap} onClose={() => setFullscreenMap(null)} />}
      <div className="bg-[#111] rounded-none border-b border-white/[0.05] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="flex items-center gap-3">
          <div className="relative">
            <RunnerAvatar name={post.user} size={44} />
            {post.isPR && (
              <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-[#EB0003] rounded-full flex items-center justify-center">
                <Trophy size={8} className="text-white" />
              </div>
            )}
          </div>
          <div>
            <div className="text-[14px] font-bold text-white tracking-tight leading-none">{post.user}</div>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-[10px] text-[#57534e]">{post.time}</span>
              <span className="text-[#57534e]">·</span>
              <MapPin size={9} className="text-[#EB0003]" />
              <span className="text-[10px] font-bold text-[#EB0003] uppercase tracking-[0.5px]">{post.activityType}</span>
            </div>
          </div>
        </div>
        <button className="text-[#44403c] text-lg px-1 bg-transparent border-none cursor-pointer hover:text-white transition-colors">•••</button>
      </div>

      {/* Title */}
      <div className="px-4 pb-2">
        <h3 className="text-[18px] font-black text-white uppercase italic tracking-tight leading-tight">{post.title}</h3>
        {post.isPR && (
          <div className="inline-flex items-center gap-1 bg-[#EB0003] rounded-md px-2 py-0.5 mt-1.5">
            <Trophy size={10} className="text-white" />
            <span className="text-[9px] font-black text-white uppercase tracking-[1px]">{t('community.segmentPR')}</span>
          </div>
        )}
      </div>

      {/* Map thumbnail — Mapbox Static Image with route baked in */}
      <div className="relative mt-2 h-[200px] overflow-hidden bg-[#0d0d0d]">
        {post.mapImg ? (
          <img
            src={post.mapImg}
            alt="route map"
            className="w-full h-full object-cover"
            style={{ opacity: 0.95 }}
          />
        ) : (
          /* Fallback: dark placeholder with animated route SVG */
          <div className="w-full h-full relative bg-[#111]">
            <svg className="absolute inset-0 w-full h-full" viewBox="0 0 400 200" preserveAspectRatio="none">
              <defs>
                <filter id="glow"><feGaussianBlur stdDeviation="4" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
              </defs>
              <path d="M20,160 Q80,110 140,120 T220,80 T300,90 T380,40"
                stroke="#EB0003" strokeWidth="3" fill="none" strokeLinecap="round"
                filter="url(#glow)" />
              <circle cx="20" cy="160" r="6" fill="#22c55e" />
              <circle cx="380" cy="40" r="6" fill="#EB0003" />
            </svg>
          </div>
        )}
        {/* Bottom gradient always present */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />
        <button onClick={() => setFullscreenMap(post.mapImg)} className="absolute top-2 right-2 w-7 h-7 bg-black/50 rounded-full flex items-center justify-center text-white/70 hover:text-white border-none cursor-pointer backdrop-blur-sm hover:bg-black/70 transition-colors">
          <Maximize2 size={12} />
        </button>
        {/* Start / End labels */}
        <div className="absolute bottom-2 left-3 flex items-center gap-2">
          <span className="flex items-center gap-1 bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded-full">
            <span className="w-2 h-2 rounded-full bg-[#22c55e] flex-shrink-0" />
            <span className="text-[9px] font-bold text-white/80">{t('community.mapStart')}</span>
          </span>
          <span className="flex items-center gap-1 bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded-full">
            <span className="w-2 h-2 rounded-full bg-[#EB0003] flex-shrink-0" />
            <span className="text-[9px] font-bold text-white/80">{t('community.mapEnd')}</span>
          </span>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-0 px-4 py-4 border-b border-white/[0.04]">
        {[
          { label: 'Distance', value: post.stats.distance, icon: <Navigation size={11} className="text-[#EB0003]" /> },
          { label: 'Pace',     value: post.stats.pace,     icon: <Gauge size={11} className="text-[#EB0003]" /> },
          { label: 'Time',     value: post.stats.time,     icon: <Timer size={11} className="text-[#EB0003]" /> },
          { label: 'Area',     value: post.stats.area,     icon: <MapPin size={11} className="text-[#EB0003]" /> },
        ].map(s => (
          <div key={s.label} className="flex flex-col items-center gap-0.5">
            <div className="flex items-center gap-1 mb-0.5">{s.icon}<span className="text-[8px] font-bold text-[#57534e] uppercase tracking-[0.8px]">{s.label}</span></div>
            <div className="text-[15px] font-black text-white tracking-tight leading-none">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Caption */}
      {post.content && (
        <div className="px-4 py-3">
          <p className="text-[13px] text-[#a8a29e] leading-[1.6]">{post.content}</p>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center px-4 pb-4 pt-1">
        <button
          onClick={() => onToggleLike(post.id)}
          className={`flex items-center gap-1.5 py-2 pr-5 transition-all bg-transparent border-none cursor-pointer ${post.hasLiked ? 'text-[#EB0003]' : 'text-[#57534e] hover:text-white'}`}
        >
          <Heart size={20} className={post.hasLiked ? 'fill-[#EB0003]' : ''} />
          <span className="text-[12px] font-bold">{post.likes}</span>
        </button>
        <button
          onClick={() => setShowComments(v => !v)}
          className="flex items-center gap-1.5 py-2 pr-5 text-[#57534e] hover:text-white transition-colors bg-transparent border-none cursor-pointer"
        >
          <MessageCircle size={20} />
          <span className="text-[12px] font-bold">{comments.length}</span>
        </button>
        <button
          onClick={() => onShare(post)}
          className="flex items-center gap-1.5 py-2 ml-auto text-[#57534e] hover:text-white transition-colors bg-transparent border-none cursor-pointer"
        >
          <Share2 size={18} />
        </button>
      </div>

      {/* Comments */}
      {showComments && (
        <div className="px-4 pb-5 flex flex-col gap-3 border-t border-white/[0.04] pt-4">
          {comments.length === 0
            ? <div className="text-center text-[11px] text-[#44403c] italic py-2">{t('community.noComments')}</div>
            : comments.map(c => (
              <div key={c.id} className="flex items-start gap-2.5">
                <RunnerAvatar name={c.user} size={28} />
                <div className="flex-1">
                  <div className="bg-white/[0.04] rounded-2xl rounded-tl-sm px-3 py-2.5">
                    <div className="flex justify-between items-baseline mb-1">
                      <span className="text-[11px] font-bold text-white">{c.user}</span>
                      <span className="text-[9px] text-[#44403c]">{c.time}</span>
                    </div>
                    <p className="text-[12px] text-[#a8a29e] leading-[1.4]">{c.text}</p>
                  </div>
                </div>
              </div>
            ))
          }
          {/* Comment input */}
          <div className="flex items-center gap-2 mt-1">
            <RunnerAvatar name="Jeet" size={28} />
            <div className="flex-1 flex items-center bg-white/[0.04] rounded-full border border-white/[0.06] px-3 py-1.5 gap-2 focus-within:border-[#EB0003]/40 transition-colors">
              <input
                type="text" value={commentText} onChange={e => setCommentText(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleComment()}
                placeholder={t('community.kudosPlaceholder')}
                className="flex-1 bg-transparent border-none outline-none text-[12px] text-white placeholder:text-[#44403c]"
              />
              <button
                disabled={!commentText.trim() || submitting}
                onClick={handleComment}
                className="text-[11px] font-black text-[#EB0003] uppercase tracking-wide disabled:opacity-30 bg-transparent border-none cursor-pointer"
              >
                {submitting ? '…' : t('community.post')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
}

// ── Feed Tab ──────────────────────────────────────────────────────
function FeedTab({ newPosts }) {
  const [posts,   setPosts]   = useState(SEED_POSTS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPosts()
      .then(apiPosts => {
        if (apiPosts.length > 0) {
          setPosts(prev => {
            const existingIds = new Set(prev.map(p => p.id));
            const fresh = apiPosts.filter(p => !existingIds.has(p.id));
            return [...fresh, ...prev];
          });
        }
      })
      .finally(() => setLoading(false));
  }, []);

  // Inject newly composed posts at the top
  useEffect(() => {
    if (!newPosts?.length) return;
    setPosts(prev => { // eslint-disable-line react-hooks/set-state-in-effect
      const existingIds = new Set(prev.map(p => p.id));
      const fresh = newPosts.filter(p => !existingIds.has(p.id));
      return [...fresh, ...prev];
    });
  }, [newPosts]);

  const toggleLike = useCallback(async (id) => {
    // Optimistic update
    setPosts(prev => prev.map(p => {
      if (p.id !== id) return p;
      const liked = !p.hasLiked;
      return { ...p, hasLiked: liked, likes: p.likes + (liked ? 1 : -1) };
    }));
    if (!String(id).startsWith('seed-')) {
      await apiToggleLike(id).catch(() => {});
    }
  }, []);

  const handleAddComment = useCallback(async (postId, text) => {
    if (String(postId).startsWith('seed-')) {
      return { id: `local-${Date.now()}`, user: 'Jeet (YOU)',
        avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200',
        text, time: 'just now' };
    }
    return apiAddComment(postId, text);
  }, []);

  const handleShare = useCallback(async (post) => {
    const url = `${window.location.origin}/post/${post.id}`;
    if (navigator.share) {
      await navigator.share({ title: post.title, url }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(url).catch(() => {});
    }
  }, []);

  return (
    <div className="flex flex-col">
      {loading && (
        <div className="flex justify-center py-6">
          <div className="w-5 h-5 border-2 border-[#EB0003] border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {posts.map((post, i) => (
        <FadeIn key={post.id} delay={i * 60}>
          <PostCard
            post={post}
            onToggleLike={toggleLike}
            onAddComment={handleAddComment}
            onShare={handleShare}
          />
        </FadeIn>
      ))}
      <div className="h-6" />
    </div>
  );
}

// ── Physical Checkpoint Challenges ───────────────────────────────
const PHYSICAL_CHALLENGES = [
  { id: 'pc1', Icon: Dumbbell, color: '#EB0003', title: '20 Push-Ups',    desc: 'Drop and give 20 at your checkpoint.',    pts: 150, duration: 60 },
  { id: 'pc2', Icon: Flame,    color: '#f97316', title: '10 Burpees',      desc: 'Full burpees — chest to floor each rep.',  pts: 200, duration: 45 },
  { id: 'pc3', Icon: Timer,    color: '#38bdf8', title: '60s Plank Hold',  desc: 'Hold a solid plank for 60 seconds.',       pts: 120, duration: 70 },
  { id: 'pc4', Icon: Target,   color: '#22c55e', title: '30 Squats',       desc: 'Deep squats, full range of motion.',        pts: 130, duration: 75 },
  { id: 'pc5', Icon: Zap,      color: '#fbbf24', title: 'Spot Sprint 30s', desc: 'Sprint on the spot as fast as you can.',   pts: 100, duration: 35 },
  { id: 'pc6', Icon: Star,     color: '#a78bfa', title: '15 Jump Jacks',   desc: 'Jumping jacks, arms full extension.',       pts:  90, duration: 30 },
];

function CameraRecordModal({ challenge, onClaim, onClose }) {
  const videoRef      = useRef(null);
  const streamRef     = useRef(null);
  const timerRef      = useRef(null);
  const [phase,       setPhase]   = useState('preview');  // 'preview' | 'recording' | 'done' | 'denied'
  const [countdown,   setCounting] = useState(challenge.duration);

  // Start camera on mount
  useEffect(() => {
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then(stream => {
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      })
      .catch(() => setPhase('denied'));

    return () => {
      streamRef.current?.getTracks().forEach(t => t.stop());
      clearInterval(timerRef.current);
    };
  }, []);

  const handleStartRecording = () => {
    setPhase('recording');
    setCounting(challenge.duration);
    timerRef.current = setInterval(() => {
      setCounting(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          setPhase('done');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleClaim = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    onClaim(challenge.pts);
    onClose();
  };

  const ringPct = phase === 'recording' ? ((challenge.duration - countdown) / challenge.duration) * 100 : 0;
  const circumference = 2 * Math.PI * 44; // r=44

  return (
    <div className="fixed inset-0 z-[200] bg-black/95 flex flex-col" style={{ animation: 'fadeInBg 0.2s ease' }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-6 pb-4 shrink-0">
        <div>
          <div className="text-[11px] font-black text-[#EB0003] uppercase tracking-[2px] mb-0.5">Checkpoint Challenge</div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${challenge.color}22`, border: `1.5px solid ${challenge.color}55` }}>
              <challenge.Icon size={20} style={{ color: challenge.color }} />
            </div>
            <div className="text-[20px] font-black text-white italic">{challenge.title}</div>
          </div>
        </div>
        <button onClick={() => { streamRef.current?.getTracks().forEach(t => t.stop()); onClose(); }}
          className="w-9 h-9 rounded-full bg-white/[0.07] flex items-center justify-center text-[#a8a29e] hover:text-white border-none cursor-pointer">
          <X size={18} />
        </button>
      </div>

      {/* Camera / Status area */}
      <div className="flex-1 relative overflow-hidden mx-4 rounded-[24px] bg-[#111] border border-white/[0.06]">
        {phase === 'denied' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-white/[0.05] border border-white/10 flex items-center justify-center">
              <CameraOff size={32} className="text-[#57534e]" />
            </div>
            <div className="text-[16px] font-black text-white uppercase italic">Camera Access Denied</div>
            <p className="text-[12px] text-[#78716c]">Allow camera access in your browser settings, then reopen this challenge.</p>
          </div>
        ) : (
          <>
            <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover scale-x-[-1]" muted playsInline />
            {/* Dark gradient overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 pointer-events-none" />

            {/* Recording ring timer */}
            {(phase === 'recording' || phase === 'done') && (
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
                <svg width="100" height="100" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="5" />
                  <circle cx="50" cy="50" r="44" fill="none" stroke="#EB0003" strokeWidth="5"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference - (ringPct / 100) * circumference}
                    strokeLinecap="round"
                    transform="rotate(-90 50 50)"
                    style={{ transition: 'stroke-dashoffset 0.9s linear' }}
                  />
                  <text x="50" y="55" textAnchor="middle" fill="white" fontSize="22" fontWeight="900">
                    {phase === 'done' ? '✓' : countdown}
                  </text>
                </svg>
              </div>
            )}

            {/* REC badge */}
            {phase === 'recording' && (
              <div className="absolute top-4 left-4 flex items-center gap-1.5 bg-[#EB0003] px-3 py-1 rounded-full">
                <div className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span className="text-[10px] font-black text-white uppercase tracking-widest">REC</span>
              </div>
            )}

            {/* Done overlay */}
            {phase === 'done' && (
              <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-3 pointer-events-none">
                <div className="w-16 h-16 rounded-full bg-[#EB0003]/20 border-2 border-[#EB0003] flex items-center justify-center">
                  <Trophy size={32} className="text-[#EB0003]" />
                </div>
                <div className="text-[18px] font-black text-white uppercase italic">Challenge Complete!</div>
                <div className="text-[#EB0003] font-black text-[14px]">+{challenge.pts} pts</div>
              </div>
            )}
          </>
        )}
      </div>

      {/* CTA area */}
      <div className="px-4 pt-4 pb-8 flex flex-col gap-3 shrink-0">
        <p className="text-[11px] text-[#78716c] text-center leading-[1.5]">{challenge.desc}</p>
        {phase === 'preview' && phase !== 'denied' && (
          <button onClick={handleStartRecording}
            className="w-full py-4 rounded-2xl bg-[#EB0003] text-white text-[13px] font-black uppercase tracking-[3px] shadow-[0_4px_24px_rgba(235,0,3,0.45)] hover:opacity-90 transition-opacity cursor-pointer border-none flex items-center justify-center gap-2.5">
            <div className="w-2.5 h-2.5 rounded-full bg-white" /> Start Recording
          </button>
        )}
        {phase === 'recording' && (
          <div className="w-full py-4 rounded-2xl bg-white/[0.04] border border-white/10 text-[#a8a29e] text-[12px] font-black uppercase tracking-[2px] text-center">
            Recording in progress…
          </div>
        )}
        {phase === 'done' && (
          <button onClick={handleClaim}
            className="w-full py-4 rounded-2xl bg-[#EB0003] text-white text-[13px] font-black uppercase tracking-[3px] shadow-[0_4px_24px_rgba(235,0,3,0.45)] hover:opacity-90 transition-opacity cursor-pointer border-none flex items-center justify-center gap-2">
            <Trophy size={16} /> Claim {challenge.pts} Loyalty Points
          </button>
        )}
        {phase === 'denied' && (
          <button onClick={() => { streamRef.current?.getTracks().forEach(t => t.stop()); onClose(); }}
            className="w-full py-4 rounded-2xl bg-white/[0.06] border border-white/10 text-white text-[12px] font-black uppercase tracking-[2px] cursor-pointer border-">
            Close
          </button>
        )}
      </div>
    </div>
  );
}

// ── Challenges Tab ────────────────────────────────────────────────
function ChallengesTab({ royaltyPoints, onPointsChange }) {
  const { t } = useTranslation();
  const [challenges, setChallenges]   = useState(() =>
    STATIC_CHALLENGES.map(c => ({ ...c, status: 'available', progress: 0 }))
  );
  const [loading,    setLoading]      = useState(true);
  const [actionId,   setActionId]     = useState(null);
  const [toast,      setToast]        = useState(null);

  // Physical challenge state
  const [claimedPc,  setClaimedPc]   = useState(() => new Set());
  const [activeCamera, setActiveCamera] = useState(null); // the challenge being recorded

  useEffect(() => {
    fetchChallenges()
      .then(apiChallenges => {
        if (apiChallenges.length > 0) {
          setChallenges(
            STATIC_CHALLENGES.map(c => {
              const api = apiChallenges.find(a => a.id === c.id);
              return { ...c, status: api?.status ?? 'available', progress: api?.progress ?? 0 };
            })
          );
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleStart = async (id) => {
    setActionId(id);
    try {
      await startChallenge(id);
    } catch { /* ignore — maybe unauthenticated, still update locally */ }
    setChallenges(prev => prev.map(c => c.id === id ? { ...c, status: 'active' } : c));
    setActionId(null);
  };

  const handleClaim = async (c) => {
    setActionId(c.id);
    try {
      const res = await claimChallenge(c.id);
      const awarded = res?.points_awarded ?? c.points;
      onPointsChange(royaltyPoints + awarded);
      setToast(`+${awarded} pts added! 🏆`);
    } catch {
      // Optimistic local claim even on auth error
      onPointsChange(royaltyPoints + c.points);
      setToast(`+${c.points} pts added! 🏆`);
    }
    setChallenges(prev => prev.map(ch => ch.id === c.id ? { ...ch, status: 'claimed' } : ch));
    setActionId(null);
  };

  const handlePhysicalClaim = (challengeId, pts) => {
    setClaimedPc(prev => new Set([...prev, challengeId]));
    onPointsChange(royaltyPoints + pts);
    setToast(`+${pts} pts awarded!`);
  };

  return (
    <div className="flex flex-col gap-6 px-[18px] pt-6 pb-4">
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}

      {/* ── CHECKPOINT CHALLENGES ── */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-black text-white uppercase italic tracking-tight flex items-center gap-2"><Zap size={16} className="text-[#EB0003]" /> Checkpoint Challenges</h2>
          <span className="text-[9px] font-black text-[#EB0003] border border-[#EB0003]/30 rounded-full px-2.5 py-1 uppercase tracking-widest">Camera Required</span>
        </div>
        <p className="text-[11px] text-[#57534e] leading-[1.5] -mt-1">
          Complete a physical challenge at your checkpoint, record it and claim instant loyalty points.
        </p>

        <div className="flex flex-col gap-3">
          {PHYSICAL_CHALLENGES.map((pc, i) => {
            const claimed = claimedPc.has(pc.id);
            return (
              <FadeIn key={pc.id} delay={i * 40}>
                <div className={`flex items-center gap-4 p-4 rounded-[20px] border transition-all ${
                  claimed ? 'bg-[#1a1a1a] border-white/[0.04] opacity-60' : 'bg-gradient-to-r from-[#1a1a1a] to-[#111] border-white/[0.07] hover:border-[#EB0003]/25'
                }`}>
                  {/* Icon badge */}
                  <div className={`w-[52px] h-[52px] rounded-2xl flex items-center justify-center shrink-0 transition-all ${
                    claimed
                      ? 'bg-[#EB0003]/15 border border-[#EB0003]/30'
                      : 'bg-[#1f1f1f] border border-white/[0.06]'
                  }`} style={claimed ? {} : { borderColor: `${pc.color}33` }}>
                    {claimed
                      ? <Check size={22} className="text-[#EB0003]" />
                      : <pc.Icon size={22} style={{ color: pc.color }} />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-[13px] font-black text-white leading-tight">{pc.title}</span>
                      <span className="text-[9px] font-black text-[#EB0003] shrink-0">+{pc.pts} pts</span>
                    </div>
                    <p className="text-[10px] text-[#57534e] leading-[1.4] truncate">{pc.desc}</p>
                    <div className="flex items-center gap-1 mt-1">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#78716c]" />
                      <span className="text-[9px] font-bold text-[#57534e] uppercase tracking-wide">{pc.duration}s recording</span>
                    </div>
                  </div>

                  {/* CTA */}
                  {claimed ? (
                    <div className="shrink-0 flex items-center gap-1 text-[10px] font-black text-[#57534e] uppercase tracking-wide">
                      <Check size={12} /> Claimed
                    </div>
                  ) : (
                    <button
                      onClick={() => setActiveCamera(pc)}
                      className="shrink-0 flex items-center gap-1.5 bg-[#EB0003] text-white text-[10px] font-black uppercase tracking-[1px] px-3 py-2 rounded-xl shadow-[0_2px_12px_rgba(235,0,3,0.35)] hover:opacity-90 transition-opacity cursor-pointer border-none whitespace-nowrap"
                    >
                      <span>⏺</span> Record
                    </button>
                  )}
                </div>
              </FadeIn>
            );
          })}
        </div>
      </div>

      {/* Divider */}
      <div className="h-px bg-white/[0.06]" />

      {/* Royalty points banner */}
      <div className="bg-gradient-to-r from-[#EB0003]/15 to-[#EB0003]/5 border border-[#EB0003]/25 rounded-[24px] p-5 flex items-center justify-between relative overflow-hidden">
        <div className="absolute right-0 top-0 w-32 h-32 bg-[#EB0003] rounded-full blur-[80px] opacity-10 pointer-events-none" />
        <div>
          <div className="text-[10px] font-black text-[#EB0003] uppercase tracking-[2px]">{t('community.yourRoyalty')}</div>
          <div className="text-[32px] font-black text-white italic tracking-tight leading-none mt-1">
            {royaltyPoints.toLocaleString('en-IN')} <span className="text-[12px] text-[#a8a29e] font-bold not-italic">PTS</span>
          </div>
        </div>
        <div className="w-12 h-12 rounded-full bg-[#EB0003] flex items-center justify-center text-white shadow-[0_0_16px_rgba(235,0,3,0.4)]">
          <Medal size={24} />
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: t('community.active'),    val: challenges.filter(c => c.status === 'active').length },
          { label: t('community.completed'), val: challenges.filter(c => c.status === 'completed').length },
          { label: t('community.claimed'),   val: challenges.filter(c => c.status === 'claimed').length },
        ].map(s => (
          <div key={s.label} className="bg-[#1a1a1a] rounded-2xl p-3 text-center border border-white/[0.03]">
            <div className="text-[20px] font-black text-white">{s.val}</div>
            <div className="text-[9px] font-bold text-[#57534e] uppercase tracking-wider mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Challenge list */}
      <div className="flex flex-col gap-4">
        <h2 className="text-[18px] font-black text-white uppercase italic tracking-tight">{t('community.allObjectives')}</h2>

        {loading && (
          <div className="flex justify-center py-4">
            <div className="w-5 h-5 border-2 border-[#EB0003] border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {challenges.map((c, i) => {
          const pct         = Math.min(100, Math.round((c.progress / c.target) * 100));
          const _isAvailable = c.status === 'available';
          const isActive    = c.status === 'active';
          const isCompleted = c.status === 'completed';
          const isClaimed   = c.status === 'claimed';
          const busy        = actionId === c.id;

          return (
            <FadeIn key={c.id} delay={i * 40}>
              <div className={`p-5 rounded-[24px] border transition-all duration-300 ${
                isClaimed   ? 'bg-[#1a1a1a] border-white/[0.03] opacity-60' :
                isCompleted ? 'bg-[#EB0003]/5 border-[#EB0003]/30' :
                isActive    ? 'bg-[#1a1a1a] border-white/10' :
                              'bg-[#1a1a1a] border-white/[0.04]'
              }`}>
                <div className="flex gap-4">
                  {/* Icon */}
                  <div className={`w-[50px] h-[50px] rounded-2xl flex items-center justify-center flex-shrink-0 ${ 
                    isCompleted || isClaimed ? 'bg-[#EB0003] text-white shadow-[0_4px_12px_rgba(235,0,3,0.4)]' :
                    isActive ? 'bg-[#1f1f1f] text-[#EB0003] border border-[#EB0003]/30' :
                    'bg-[#292524] text-[#a8a29e]'
                  }`}>
                    {getChallengeIcon(c.category)}
                  </div>

                  <div className="flex-1">
                    <div className="flex justify-between items-start mb-1">
                      <div>
                        <div className="text-[14px] font-bold text-white leading-tight">{c.title}</div>
                        <div className="text-[9px] font-bold text-[#57534e] uppercase tracking-wide mt-0.5">{c.category}</div>
                      </div>
                      <div className="text-[11px] font-black text-[#EB0003] shrink-0 ml-2">+{c.points.toLocaleString()}</div>
                    </div>
                    <p className="text-[11px] text-[#78716c] leading-[1.4] mb-3 pr-2">{c.desc}</p>

                    {/* State-based footer */}
                    {isClaimed ? (
                      <div className="inline-flex items-center gap-1.5 text-[10px] font-black text-[#78716c] uppercase tracking-wide bg-black/40 px-3 py-1.5 rounded-xl border border-white/5">
                        <Check size={12} /> {t('community.rewardClaimed')}
                      </div>
                    ) : isCompleted ? (
                      <button
                        onClick={() => handleClaim(c)}
                        disabled={busy}
                        className="w-full bg-[#EB0003] text-white py-2.5 rounded-xl text-[11px] font-black uppercase tracking-[2px] shadow-[0_4px_12px_rgba(235,0,3,0.3)] hover:opacity-90 transition-opacity cursor-pointer border-none disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {busy ? <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" /> : null}
                        {t('community.claimReward')}
                      </button>
                    ) : isActive ? (
                      <div className="flex flex-col gap-2">
                        {/* Progress bar */}
                        <div className="flex flex-col gap-1.5">
                          <div className="flex justify-between text-[9px] font-bold text-[#a8a29e] uppercase">
                            <span>{t('community.progress')}</span><span>{c.progress} / {c.target}</span>
                          </div>
                          <div className="w-full h-[6px] bg-[#292524] rounded-full overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full bg-gradient-to-r from-[#8B0000] to-[#EB0003] rounded-full transition-all duration-700"
                            />
                          </div>
                        </div>
                        {/* Demo: mark complete button */}
                        <button
                          onClick={() => setChallenges(prev => prev.map(ch => ch.id === c.id ? { ...ch, status: 'completed', progress: ch.target } : ch))}
                          disabled={busy}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-[10px] font-black text-[#a8a29e] uppercase tracking-wide hover:text-[#EB0003] hover:border-[#EB0003]/30 transition-all cursor-pointer mt-0.5 self-start"
                        >
                          <Check size={10} /> {t('community.markComplete')}
                        </button>
                      </div>
                    ) : (
                      /* available */
                      <button
                        onClick={() => handleStart(c.id)}
                        disabled={busy}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-[11px] font-black text-white uppercase tracking-wide hover:border-[#EB0003]/40 hover:bg-[#EB0003]/5 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {busy ? <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" /> : null}
                        {t('community.startChallenge')} <ChevronRight size={12} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </FadeIn>
          );
        })}
      </div>

      <div className="h-6" />

      {/* Camera record modal */}
      {activeCamera && (
        <CameraRecordModal
          challenge={activeCamera}
          onClaim={(pts) => handlePhysicalClaim(activeCamera.id, pts)}
          onClose={() => setActiveCamera(null)}
        />
      )}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────
export default function Community() {
  const { t } = useTranslation();
  const [tab,           setTab]           = useState('feed');
  const [composeOpen,   setComposeOpen]   = useState(false);
  const [newFeedPosts,  setNewFeedPosts]  = useState([]);
  const [toast,         setToast]         = useState(null);
  const [royaltyPoints, setRoyaltyPoints] = useRoyaltyPoints();

  // Load royalty points from backend on mount — always sync, override default
  useEffect(() => {
    fetchRoyaltyPoints().then(pts => setRoyaltyPoints(pts));
  }, [setRoyaltyPoints]);

  const handlePosted = (post, err) => {
    setNewFeedPosts(prev => [post, ...prev]);
    setToast(err ? `⚠️ ${err}` : t('community.activityPosted') + ' 🏴');
  };

  return (
    <div className="bg-black min-h-screen relative">
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}

      {/* Tab bar */}
      <div className="px-5 pt-3 pb-4 bg-black backdrop-blur-sm sticky top-0 z-40 border-b border-white/[0.04]">
        <div className="flex bg-[#1a1a1a] p-1 rounded-xl">
          {[['feed', t('community.feed')], ['challenges', t('community.challenges')]].map(([val, label]) => (
            <button
              key={val}
              onClick={() => setTab(val)}
              className={`flex-1 py-2.5 rounded-[10px] text-[11px] font-black uppercase tracking-[1px] transition-all duration-200 cursor-pointer border-none ${
                tab === val ? 'bg-[#EB0003] text-white shadow-[0_4px_12px_rgba(235,0,3,0.3)]' : 'bg-transparent text-[#78716c]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="pb-[140px]">
        {tab === 'feed'
          ? <FeedTab onOpenCompose={() => setComposeOpen(true)} newPosts={newFeedPosts} />
          : <ChallengesTab royaltyPoints={royaltyPoints} onPointsChange={setRoyaltyPoints} />
        }
      </div>

      {/* FAB (feed only) */}
      {tab === 'feed' && (
        <button
          onClick={() => setComposeOpen(true)}
          className="fixed bottom-[88px] right-5 z-50 w-14 h-14 rounded-full bg-[#EB0003] flex items-center justify-center shadow-[0_4px_24px_rgba(235,0,3,0.5)] border-none cursor-pointer hover:scale-105 active:scale-95 transition-transform"
          aria-label="Create post"
        >
          <Plus size={26} className="text-white" strokeWidth={2.5} />
        </button>
      )}

      <ComposeModal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        onPosted={handlePosted}
      />
    </div>
  );
}
