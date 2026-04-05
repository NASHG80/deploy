import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flame, Target, Disc, Shield, ExternalLink, Activity, Medal, Plus, User, Edit2, X, Upload, ArrowLeft, LogOut } from 'lucide-react';
import { getMe, updateProfile, clearToken } from '../../services/authApi';
import { useTranslation } from 'react-i18next';

function FadeIn({ children, delay = 0 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.opacity = '0';
    el.style.transform = 'translateY(12px)';
    el.style.transition = `opacity 0.4s ease ${delay}ms, transform 0.4s ease ${delay}ms`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.opacity = '1'; el.style.transform = 'translateY(0)';
    }));
  }, [delay]);
  return <div ref={ref}>{children}</div>;
}

/* ─── Animated Running Character (same as TopNavbar) ─── */
function RunningCharacter() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ overflow: 'visible' }}>
      <style>{`
        @keyframes profileBodyBob  { 0%,100%{transform:translateY(0)}  50%{transform:translateY(-2px)} }
        @keyframes profileArmFwd   { 0%,100%{transform:rotate(-30deg)} 50%{transform:rotate(30deg)}  }
        @keyframes profileArmBwd   { 0%,100%{transform:rotate(30deg)}  50%{transform:rotate(-30deg)} }
        @keyframes profileLegFwd   { 0%,100%{transform:rotate(-35deg)} 50%{transform:rotate(35deg)}  }
        @keyframes profileLegBwd   { 0%,100%{transform:rotate(35deg)}  50%{transform:rotate(-35deg)} }
        .pr-body { animation: profileBodyBob 0.5s ease-in-out infinite; }
        .pr-al   { transform-origin:28px 26px; animation: profileArmFwd 0.5s ease-in-out infinite; }
        .pr-ar   { transform-origin:36px 26px; animation: profileArmBwd 0.5s ease-in-out infinite; }
        .pr-ll   { transform-origin:30px 40px; animation: profileLegFwd 0.5s ease-in-out infinite; }
        .pr-lr   { transform-origin:34px 40px; animation: profileLegBwd 0.5s ease-in-out infinite; }
      `}</style>
      <g className="pr-body">
        <circle cx="32" cy="14" r="7" fill="#EB0003" />
        <circle cx="30" cy="13" r="1" fill="white" />
        <circle cx="34" cy="13" r="1" fill="white" />
        <path d="M30 16 Q32 18 34 16" stroke="white" strokeWidth="1" strokeLinecap="round" fill="none" />
        <rect x="26" y="22" width="12" height="14" rx="4" fill="#EB0003" />
        <line className="pr-al" x1="28" y1="26" x2="20" y2="34" stroke="#EB0003" strokeWidth="3.5" strokeLinecap="round" />
        <line className="pr-ar" x1="36" y1="26" x2="44" y2="34" stroke="#EB0003" strokeWidth="3.5" strokeLinecap="round" />
        <line className="pr-ll" x1="30" y1="36" x2="24" y2="50" stroke="#EB0003" strokeWidth="3.5" strokeLinecap="round" />
        <line className="pr-lr" x1="34" y1="36" x2="40" y2="50" stroke="#EB0003" strokeWidth="3.5" strokeLinecap="round" />
      </g>
    </svg>
  );
}

// 0 = none, 1 = low, 2 = medium, 3 = high output
const heatMapColors = {
  0: 'bg-[#1a1a1a]',
  1: 'bg-[#EB0003]/30',
  2: 'bg-[#EB0003]/60',
  3: 'bg-[#EB0003] shadow-[0_0_8px_rgba(235,0,3,0.5)]'
};

export default function Profile() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [hoverDay, setHoverDay] = useState(null);

  const [userStats, setUserStats] = useState({
    level: 12,
    coins: 1200,
    xp: 8400,
    xp_next_level: 10000,
    total_distance: 342,
    zones_secured: 48,
    win_rate: 78,
    global_rank: "#4k",
    phone_number: "",
    squad_name: null,
    heatmap: Array(35).fill(0),
    power_ups: []
  });

  // Profile Edit State
  const [isEditing, setIsEditing] = useState(false);
  const [profileName, setProfileName] = useState('...');
  const [profileEmail, setProfileEmail] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileImage, setProfileImage] = useState('https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200');

  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Temp state for the edit form
  const [tempName, setTempName] = useState(profileName);
  const [tempPhone, setTempPhone] = useState(profilePhone);
  const [tempImage, setTempImage] = useState(profileImage);
  const fileInputRef = useRef(null);

  useEffect(() => {
    async function fetchProfile() {
      try {
        const user = await getMe();
        const display = user.name || user.email.split('@')[0];
        setProfileName(display);
        setProfileEmail(user.email);
        setProfilePhone(user.phone_number || '');
        setTempName(display);
        setTempPhone(user.phone_number || '');

        // Populate stats if returned by backend (fallback to defaults defined in state)
        if (user.level !== undefined) {
          setUserStats(prev => ({
            ...prev,
            level: user.level,
            coins: user.coins,
            xp: user.xp,
            xp_next_level: user.xp_next_level,
            total_distance: user.total_distance,
            zones_secured: user.zones_secured,
            win_rate: user.win_rate,
            global_rank: user.global_rank,
            phone_number: user.phone_number,
            squad_name: user.squad_name,
            heatmap: user.heatmap || prev.heatmap,
            power_ups: user.power_ups || []
          }));
        }
      } catch (err) {
        console.error('Failed to load profile', err);
      } finally {
        setIsLoadingProfile(false);
      }
    }
    fetchProfile();
  }, []);

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      // Create a local object URL to display the image immediately
      const imageUrl = URL.createObjectURL(file);
      setTempImage(imageUrl);
    }
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    try {
      const res = await updateProfile(tempName, tempPhone);
      setProfileName(res.name);
      setProfilePhone(res.phone_number || '');
      setProfileImage(tempImage);
      setIsEditing(false);
    } catch (err) {
      console.error('Failed to update profile', err);
      alert(t('profile.failUpdateProfile') + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-[#0a0a0a] min-h-screen px-[18px] pt-4 pb-[120px] flex flex-col gap-6 overflow-hidden relative">

      {/* ── BACK HEADER ── */}
      <div className="flex items-center justify-between mb-2">
        <button
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-2 text-[#a8a29e] hover:text-white transition-colors group"
        >
          <div className="w-9 h-9 rounded-full bg-[#1a1a1a] border border-white/10 flex items-center justify-center group-hover:border-[#EB0003]/40 transition-colors">
            <ArrowLeft size={16} />
          </div>
          <span className="text-[11px] font-bold uppercase tracking-widest">{t('profile.title')}</span>
        </button>
        <button
          onClick={() => { clearToken(); navigate('/auth'); }}
          className="flex items-center gap-2 text-[#a8a29e] hover:text-[#EB0003] transition-colors group"
        >
          <span className="text-[11px] font-bold uppercase tracking-widest">Sign Out</span>
          <div className="w-9 h-9 rounded-full bg-[#1a1a1a] border border-white/10 flex items-center justify-center group-hover:border-[#EB0003]/40 group-hover:bg-[#EB0003]/10 transition-colors">
            <LogOut size={15} />
          </div>
        </button>
      </div>

      {/* ── EDIT PROFILE MODAL ── */}
      {isEditing && (
        <div className="fixed inset-0 z-50 bg-[#0a0a0a]/95 backdrop-blur-xl flex flex-col px-5 py-8 animate-[fadeIn_0.2s_ease-out]">
          <div className="flex justify-between items-center mb-10">
            <h2 className="text-[18px] font-black text-white uppercase italic tracking-wide">{t('profile.editProfile')}</h2>
            <button onClick={() => setIsEditing(false)} className="w-8 h-8 flex items-center justify-center rounded-full bg-[#111] text-[#a8a29e] border border-white/5 hover:text-white transition-colors">
              <X size={16} />
            </button>
          </div>

          <div className="flex flex-col gap-6">
            <div className="flex flex-col items-center gap-4 mb-2">
              <div className="relative group cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                <div className="w-[100px] h-[100px] rounded-full p-[3px] bg-gradient-to-tr from-[#1a1a1a] to-[#292524] transition-all group-hover:from-[#EB0003]/50 group-hover:to-[#1a1a1a]">
                  <img src={tempImage} alt="Preview" className="w-full h-full object-cover rounded-full border-[3px] border-[#0a0a0a]" onError={(e) => e.target.src = 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=200'} />
                  <div className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Upload size={20} className="text-white" />
                  </div>
                </div>
              </div>
              <input type="file" ref={fileInputRef} onChange={handleImageUpload} accept="image/*" className="hidden" />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="text-[10px] font-bold text-[#EB0003] uppercase tracking-wider bg-[#EB0003]/10 px-3 py-1.5 rounded-lg border border-[#EB0003]/20 hover:bg-[#EB0003]/20 transition-colors"
              >
                {t('profile.uploadPhoto')}
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-[#78716c] uppercase tracking-wide px-2">{t('profile.displayName')}</label>
              <input
                type="text"
                value={tempName}
                onChange={e => setTempName(e.target.value)}
                className="bg-[#111] border border-white/10 rounded-xl px-4 py-4 text-[13px] text-white font-bold placeholder:text-[#57534e] outline-none focus:border-[#EB0003]/50 transition-colors"
                placeholder="Enter display name"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-[#78716c] uppercase tracking-wide px-2">WhatsApp Number</label>
              <input
                type="tel"
                value={tempPhone}
                onChange={e => setTempPhone(e.target.value)}
                className="bg-[#111] border border-white/10 rounded-xl px-4 py-4 text-[13px] text-white font-bold placeholder:text-[#57534e] outline-none focus:border-[#EB0003]/50 transition-colors"
                placeholder="+91 00000 00000"
              />
            </div>

            <button
              onClick={handleSaveProfile}
              disabled={isSaving}
              className={`w-full py-[18px] rounded-full text-[12px] font-black uppercase tracking-[3px] shadow-[0_4px_16px_rgba(235,0,3,0.4)] ${isSaving ? 'bg-[#EB0003]/50 text-white/70 cursor-not-allowed' : 'bg-[#EB0003] text-white hover:bg-[#ff0a0d]'}`}
            >
              {isSaving ? t('profile.saving') : t('profile.saveChanges')}
            </button>
          </div>
        </div>
      )}

      {/* ── 1. USER IDENTITY & GAMIFIED LEVEL ── */}
      <FadeIn delay={0}>
        <div className="flex flex-col items-center relative">
          {/* Avatar & Level Ring */}
          <div className="relative mb-3">
            <button
              onClick={() => { setTempName(profileName); setTempPhone(profilePhone); setTempImage(profileImage); setIsEditing(true); }}
              className="absolute -top-1 -right-4 w-7 h-7 bg-[#1a1a1a] rounded-full border border-white/10 flex items-center justify-center text-[#a8a29e] hover:text-white z-10 hover:border-[#EB0003]/50 transition-colors"
              title="Edit Profile"
            >
              <Edit2 size={12} />
            </button>
            <div className="w-[100px] h-[100px] rounded-full p-[3px] bg-gradient-to-tr from-[#EB0003] via-[#ff4d4d] to-black shadow-[0_0_24px_rgba(235,0,3,0.3)]">
              <div className="w-full h-full rounded-full bg-black flex items-center justify-center">
                <RunningCharacter />
              </div>
            </div>
            <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 bg-[#EB0003] px-3 py-1 rounded-full border-2 border-[#0a0a0a] flex items-center justify-center">
              <span className="text-[11px] font-black italic uppercase tracking-wider text-white">LVL {userStats.level}</span>
            </div>
          </div>

          <h2 className={`text-[22px] font-black text-white uppercase tracking-tight mt-2 pb-0.5 ${isLoadingProfile ? 'animate-pulse text-white/50' : ''}`}>
            {isLoadingProfile ? t('profile.loading') : profileName}
          </h2>


          {/* Personal Info Box */}
          <div className="w-full bg-[#111] border border-white/5 rounded-[16px] p-4 flex flex-col gap-2">
            <div className="flex justify-between items-center bg-[#1a1a1a] rounded-[10px] px-3 py-2 border border-white/[0.04]">
              <span className="text-[10px] font-bold text-[#78716c] uppercase tracking-wide">WhatsApp</span>
              <span className="text-[12px] font-semibold text-white">{profilePhone || '—'}</span>
            </div>
            <div className="flex justify-between items-center bg-[#1a1a1a] rounded-[10px] px-3 py-2 border border-white/[0.04]">
              <span className="text-[10px] font-bold text-[#78716c] uppercase tracking-wide">Contact</span>
              <span className="text-[12px] font-semibold text-white">{profileEmail || '—'}</span>
            </div>
            <div className="flex justify-between items-center bg-[#1a1a1a] rounded-[10px] px-3 py-2 border border-white/[0.04]">
              <span className="text-[10px] font-bold text-[#78716c] uppercase tracking-wide">{t('profile.base')}</span>
              <span className="text-[12px] font-semibold text-white">Mumbai, Maharashtra</span>
            </div>
          </div>
        </div>
      </FadeIn>

      {/* ── 2. REDEEM CTA & XP BAR ── */}
      <FadeIn delay={100}>
        <div className="flex flex-col gap-5 px-1">
          {/* XP Progress */}
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between items-center text-[10px] uppercase font-bold text-[#78716c]">
              <span>XP to LVL {userStats.level + 1}</span>
              <span className="text-white">{userStats.xp.toLocaleString()} / {userStats.xp_next_level.toLocaleString()}</span>
            </div>
            <div className="h-1.5 w-full bg-[#1a1a1a] rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#ff4b4b] to-[#EB0003] rounded-full transition-all duration-1000"
                style={{ width: `${Math.min(100, (userStats.xp / Math.max(1, userStats.xp_next_level)) * 100)}%` }}
              />
            </div>
          </div>

          <button
            onClick={() => navigate('/redeem')}
            className="w-full bg-gradient-to-r from-[#1a1a1a] to-[#0f0f0f] border border-[#EB0003]/40 rounded-[20px] p-4 flex items-center justify-between text-left hover:border-[#EB0003]/80 transition-colors shadow-[0_4px_24px_rgba(235,0,3,0.1)] group relative overflow-hidden"
          >
            {/* Glow sweep layer */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-[100%] group-hover:animate-[sweep_1.5s_ease-in-out_infinite]" />
            <div>
              <div className="text-[10px] font-black text-[#EB0003] uppercase tracking-[3px] mb-1">{t('profile.rewards')}</div>
              <div className="text-[15px] font-black text-white uppercase italic tracking-tight">{t('profile.redeemPoints')}</div>
            </div>
            <div className="w-[42px] h-[42px] rounded-full bg-[#EB0003]/20 flex items-center justify-center border border-[#EB0003]/30">
              <ExternalLink size={18} className="text-[#EB0003]" />
            </div>
          </button>
        </div>
      </FadeIn>

      {/* ── 3. ACTIVITY HEATMAP (LeetCode Style) ── */}
      <FadeIn delay={200}>
        <div className="bg-[#111] border border-white/5 p-5 rounded-[24px]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[13px] font-black text-white uppercase italic tracking-wide">{t('profile.activityHeatmap')}</h3>
            <div className="flex items-center gap-1">
              <Flame size={14} className="text-[#EB0003]" />
              <span className="text-[11px] font-black text-[#EB0003] uppercase tracking-wider">7 {t('profile.dayStreak')}</span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 relative">
            {userStats.heatmap.map((intensity, i) => (
              <div
                key={i}
                onMouseEnter={() => setHoverDay(i)}
                onMouseLeave={() => setHoverDay(null)}
                className={`aspect-square rounded-[4px] cursor-pointer transition-all duration-300 hover:scale-[1.2] ${heatMapColors[intensity]}`}
              />
            ))}

            {hoverDay !== null && userStats.heatmap[hoverDay] !== 0 && (
              <div className="absolute top-[-36px] bg-black/90 backdrop-blur-sm border border-white/10 px-3 py-1.5 rounded-lg shadow-xl animate-[fadeIn_0.2s_ease-out] whitespace-nowrap z-10" style={{ left: `max(0px, calc(${(hoverDay % 7) * 14}% - 40px))` }}>
                <p className="text-[10px] font-bold text-white uppercase tracking-wider">{(userStats.heatmap[hoverDay] * 2.5).toFixed(1)} KM + {userStats.heatmap[hoverDay]} Zones Capt.</p>
              </div>
            )}
          </div>
          <div className="flex justify-between items-center mt-3 px-1 text-[9px] font-bold text-[#57534e] uppercase tracking-wider">
            <span>{t('profile.last35Days')}</span>
            <div className="flex items-center gap-1">
              <span>{t('profile.less')}</span>
              <div className="w-2 h-2 rounded-[2px] bg-[#1a1a1a]" />
              <div className="w-2 h-2 rounded-[2px] bg-[#EB0003]/30" />
              <div className="w-2 h-2 rounded-[2px] bg-[#EB0003]/60" />
              <div className="w-2 h-2 rounded-[2px] bg-[#EB0003]" />
              <span>{t('profile.more')}</span>
            </div>
          </div>
        </div>
      </FadeIn>

      {/* ── 4. SQUAD HOOK ── */}
      <FadeIn delay={300}>
        {userStats.squad_name ? (
          <div className="bg-gradient-to-b from-[#1a1a1a] to-[#111] border border-white/10 p-5 rounded-[24px]">
            <div className="flex justify-between items-start mb-3">
              <div>
                <div className="text-[10px] font-black text-[#a8a29e] uppercase tracking-[2px] mb-0.5">{t('profile.yourSquad')}</div>
                <div className="text-[16px] font-black text-white italic tracking-tight">{userStats.squad_name}</div>
              </div>
              <div className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded flex items-center gap-1">
                <Shield size={12} />
                <span className="text-[10px] font-black uppercase tracking-wider">Rank #4</span>
              </div>
            </div>
            <div className="flex -space-x-3 mb-4">
              {[1, 2, 3, 4].map((i) => (
                <img key={i} src={`https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=64&h=64`} alt={`avatar ${i}`} className="w-8 h-8 rounded-full border-2 border-[#111] object-cover" />
              ))}
            </div>
            <div className="flex justify-between items-end border-t border-white/5 pt-3">
              <div>
                <div className="text-[9px] text-[#78716c] uppercase font-bold tracking-wider">{t('profile.totalOutput')}</div>
                <div className="text-[14px] text-white font-black">450 <span className="text-[10px] text-[#78716c] font-semibold">KM²</span></div>
              </div>
            </div>
          </div>
        ) : (
          <button
            onClick={() => navigate('/modes')}
            className="w-full bg-[#111] border border-dashed border-[#57534e] hover:border-[#EB0003]/50 p-6 rounded-[24px] flex flex-col items-center justify-center text-center transition-colors group"
          >
            <div className="w-12 h-12 rounded-full bg-[#1a1a1a] flex items-center justify-center border border-white/5 text-[#a8a29e] group-hover:text-[#EB0003] group-hover:bg-[#EB0003]/10 transition-colors mb-3">
              <Plus size={24} />
            </div>
            <h3 className="text-[14px] font-black text-white uppercase italic tracking-tight mb-1">{t('profile.createJoinSquad')}</h3>
            <p className="text-[11px] text-[#78716c] font-medium leading-[1.4] max-w-[200px]">{t('profile.squadDesc')}</p>
          </button>
        )}
      </FadeIn>

      <FadeIn delay={400}>
        <div className="bg-[#111] border border-white/5 p-5 rounded-[24px]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[13px] font-black text-white uppercase italic tracking-wide">{t('profile.inventory')}</h3>
            <span className="text-[11px] font-bold text-[#EB0003] uppercase tracking-wider">{userStats.power_ups?.length || 0} {t('profile.items')}</span>
          </div>
          {userStats.power_ups?.length > 0 ? (
            <div className="flex flex-col gap-3">
              {userStats.power_ups.map((pName, idx) => (
                <div key={idx} className="flex justify-between items-center bg-[#1a1a1a] p-3 rounded-xl border border-white/5">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#EB0003]/20 flex items-center justify-center border border-[#EB0003]/30 text-[#EB0003]">⚡</div>
                    <span className="text-[12px] font-bold text-white tracking-wide">{pName}</span>
                  </div>
                  <button
                    onClick={() => alert(`Logic to activate ${pName} coming soon!`)}
                    className="bg-[#EB0003] text-white text-[10px] font-black uppercase px-4 py-2 rounded-lg hover:bg-[#ff1a1a] transition-colors"
                  >
                    {t('profile.use')}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 border border-dashed border-white/10 rounded-xl bg-black/20">
              <span className="text-[11px] font-bold text-[#78716c] uppercase tracking-wider">{t('profile.noPowerUps')}</span>
              <p className="text-[10px] text-[#57534e] mt-1">{t('profile.visitArmory')}</p>
            </div>
          )}
        </div>
      </FadeIn>

      {/* ── 6. LIFETIME STATS BENTO GRID ── */}
      <FadeIn delay={500}>
        <div className="grid grid-cols-2 gap-3">
          <StatBox icon={Activity} label={t('profile.totalDistance')} value={userStats.total_distance.toString()} unit="KM" />
          <StatBox icon={Target}   label={t('profile.areasSecured')}  value={userStats.zones_secured.toString()}   unit="ZONES" />
          <StatBox icon={Medal}    label={t('profile.winRate')}        value={userStats.win_rate.toString()}         unit="%" />
          <StatBox icon={User}     label={t('profile.globalRank')}     value={userStats.global_rank}                 unit="" />
        </div>
      </FadeIn>

      {/* ── 7. TROPHY CASE ── */}
      <FadeIn delay={600}>
        <div className="bg-[#111] border border-white/5 p-5 rounded-[24px]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[13px] font-black text-white uppercase italic tracking-wide">{t('profile.trophyCase')}</h3>
            <span className="text-[11px] font-bold text-[#78716c] uppercase tracking-wider">3 {t('profile.unlocked')}</span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[
              { id: 1, name: 'Night Runner', icon: '🦇', active: true },
              { id: 2, name: '10K Club', icon: '🏃‍♂️', active: true },
              { id: 3, name: 'Sector Boss', icon: '👑', active: true },
              { id: 4, name: 'Streak God', icon: '🔥', active: false },
              { id: 5, name: 'Marathon', icon: '🏅', active: false },
              { id: 6, name: 'Early Bird', icon: '🌅', active: false },
            ].map(t => (
              <div
                key={t.id}
                className={`flex flex-col items-center gap-2 p-3 rounded-[16px] border ${t.active ? 'bg-[#1a1a1a] border-[#EB0003]/30 shadow-[inset_0_0_12px_rgba(235,0,3,0.1)]' : 'bg-black/40 border-white/5 opacity-50 grayscale'}`}
              >
                <div className="text-2xl">{t.icon}</div>
                <div className="text-[8px] font-bold text-center uppercase tracking-wider text-[#a8a29e] leading-tight h-6 flex items-center justify-center">
                  {t.name}
                </div>
              </div>
            ))}
          </div>
        </div>
      </FadeIn>

    </div>
  );
}

function StatBox({ icon: Icon, label, value, unit }) { // eslint-disable-line no-unused-vars
  return (
    <div className="bg-[#111] border border-white/5 p-4 rounded-[20px] flex flex-col justify-between hover:bg-[#1a1a1a] transition-colors">
      <div className="flex items-center gap-1.5 mb-2.5">
        <Icon size={14} className="text-[#EB0003]" />
        <span className="text-[9px] font-bold text-[#78716c] uppercase tracking-[1.5px]">{label}</span>
      </div>
      <div>
        <span className="text-[22px] font-black text-white italic tracking-tight leading-none">{value}</span>
        {unit && <span className="text-[11px] text-[#57534e] font-bold ml-1">{unit}</span>}
      </div>
    </div>
  );
}