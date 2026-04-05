import { useEffect, useRef, useState } from 'react';
import { MapPin, Swords, Trophy, Zap, Flame } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SmartRoute from '../../components/dashboard/SmartRoute';



function FadeIn({ children, delay = 0, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.opacity = '0';
    el.style.transform = 'translateY(20px)';
    el.style.transition = `opacity 0.6s cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms, transform 0.6s cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms`;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.style.opacity = '1';
          el.style.transform = 'translateY(0)';
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [delay]);
  return <div ref={ref} className={className}>{children}</div>;
}

function PulseRing({ color = "#EB0003", dayNum }) {
  const isPending = color === "#f59e0b";
  return (
    <div className={`w-8 h-8 md:w-10 md:h-10 rounded-full border-[3px] flex items-center justify-center shadow-lg bg-black/40 backdrop-blur ${isPending ? 'animate-[pulseRingPending_1.6s_ease-in-out_infinite]' : 'animate-[pulseRing_1.6s_ease-in-out_infinite]'}`}>
      <style>{`
        @keyframes pulseRing { 0%, 100% { border-color: rgba(235,0,3,0.3); box-shadow: 0 0 10px rgba(235,0,3,0.4); } 50% { border-color: rgba(235,0,3,1); box-shadow: 0 0 20px rgba(235,0,3,0.8); } }
        @keyframes pulseRingPending { 0%, 100% { border-color: rgba(245,158,11,0.3); box-shadow: 0 0 10px rgba(245,158,11,0.4); } 50% { border-color: rgba(245,158,11,1); box-shadow: 0 0 20px rgba(245,158,11,0.8); } }
      `}</style>
      <span className="text-[10px] md:text-[12px] font-black text-white">{dayNum}</span>
    </div>
  );
}

function Bar({ heightPct, highlight, dim }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0%';
    setTimeout(() => {
      el.style.transition = 'height 1.2s cubic-bezier(0.34, 1.56, 0.64, 1)';
      el.style.height = `${heightPct}%`;
    }, 300);
  }, [heightPct]);

  return (
    <div className="flex-1 h-full flex items-end group">
      <div
        ref={ref}
        className={`w-full rounded-t-md transition-all duration-300 relative ${dim
            ? 'bg-[#292524] opacity-30 group-hover:opacity-50 group-hover:bg-[#3f3936]'
            : highlight
              ? 'bg-gradient-to-t from-[#8B0000] to-[#EB0003] shadow-[0_0_15px_rgba(235,0,3,0.6)] group-hover:shadow-[0_0_20px_rgba(235,0,3,0.8)]'
              : 'bg-[#292524] group-hover:bg-white/20'
          }`}
      >
        {highlight && (
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-white rounded-full shadow-[0_0_10px_white] opacity-0 group-hover:opacity-100 transition-opacity" />
        )}
      </div>
    </div>
  );
}

const runHistory = [
  { id: 1, title: 'Sector 7 Sweep', date: 'Yesterday', dist: '5.2 KM', time: '42:10', speed: '7.4 km/h', territory: '+0.8 KM²', performance: 'Top 10% Pace', img: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&q=80&w=600' },
  { id: 2, title: 'Harbor Push', date: '2 Days Ago', dist: '12.1 KM', time: '1:15:20', speed: '9.6 km/h', territory: '+2.4 KM²', performance: 'Personal Best', img: 'https://images.unsplash.com/photo-1542282088-fe8426682b8f?auto=format&fit=crop&q=80&w=600' },
  { id: 3, title: 'Neon Sprint', date: '4 Days Ago', dist: '8.4 KM', time: '55:30', speed: '9.0 km/h', territory: 'Defended', performance: 'Solid Effort', img: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80&w=600' },
];

function RunHistoryCard({ item }) {
  return (
    <div className="w-[280px] md:w-[320px] bg-gradient-to-b from-[#1a1a1a] to-[#0a0a0a] rounded-[24px] overflow-hidden flex-shrink-0 border border-white/[0.04] hover:border-white/[0.1] hover:shadow-2xl hover:-translate-y-1.5 transition-all duration-300 group snap-center">
      <div className="relative h-[130px] overflow-hidden p-2">
        {/* Area occupied display instead of image */}
        <div className="w-full h-full rounded-2xl overflow-hidden border border-[#EB0003]/30 group-hover:border-[#EB0003]/60 transition-colors relative bg-gradient-to-br from-[#1a0505] to-[#0a0000] flex flex-col items-center justify-center">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(235,0,3,0.15)_0%,transparent_70%)] group-hover:bg-[radial-gradient(circle_at_center,rgba(235,0,3,0.25)_0%,transparent_70%)] transition-colors" />

          <span className="text-[9px] font-black text-[#EB0003] uppercase tracking-[3px] mb-1 z-10">Occupied Area</span>
          <span className="text-[24px] md:text-[28px] font-black text-white z-10 drop-shadow-[0_0_15px_rgba(235,0,3,0.5)] leading-none group-hover:scale-110 transition-transform duration-500">{item.territory}</span>

          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/20 to-transparent pointer-events-none" />
          <div className="absolute bottom-2.5 left-3 right-3 flex justify-between items-end z-10">
            <span className="text-[14px] md:text-[15px] font-black text-white truncate drop-shadow-md">{item.title}</span>
            <span className="text-[9px] md:text-[10px] font-bold text-[#d6d3d1] whitespace-nowrap bg-black/60 px-2.5 py-1 rounded-md backdrop-blur-sm border border-white/10">{item.date}</span>
          </div>
        </div>
      </div>
      <div className="px-4 pb-4 pt-2 flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          {[{ label: 'Dist', value: item.dist }, { label: 'Time', value: item.time }, { label: 'Speed', value: item.speed }].map((s) => (
            <div key={s.label} className="bg-white/[0.02] rounded-xl p-2 text-center border border-white/[0.02] group-hover:bg-white/[0.04] transition-colors">
              <div className="text-[8px] font-black text-[#78716c] uppercase tracking-wider">{s.label}</div>
              <div className="text-[11px] md:text-[12px] font-black mt-0.5 text-white">{s.value}</div>
            </div>
          ))}
        </div>
        <div className="bg-[#111] rounded-xl px-3 py-2 border border-white/[0.04] flex flex-col gap-1">
          <div className="flex justify-between items-center">
            <span className="text-[9px] font-black text-[#78716c] uppercase tracking-wider">Status</span>
            <span className={`text-[10px] font-black ${item.territory.includes('+') ? 'text-[#EB0003]' : 'text-[#3b82f6]'}`}>
              {item.territory.includes('+') ? 'Captured' : 'Defended'}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-[9px] font-black text-[#78716c] uppercase tracking-wider">Performance</span>
            <span className="text-[10px] font-black text-[#10b981]">{item.performance}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function SeeMoreCard({ onClick }) {
  return (
    <div onClick={onClick} className="w-[140px] md:w-[180px] bg-gradient-to-br from-[#1a1a1a] to-[#0a0a0a] rounded-[24px] flex flex-col items-center justify-center flex-shrink-0 border border-white/[0.04] hover:border-[#EB0003]/40 hover:shadow-[0_0_20px_rgba(235,0,3,0.2)] hover:-translate-y-1.5 transition-all duration-300 group snap-center cursor-pointer min-h-[240px]">
      <div className="w-12 h-12 rounded-full bg-[#EB0003]/10 border border-[#EB0003]/30 flex items-center justify-center group-hover:bg-[#EB0003] transition-colors mb-3 group-hover:scale-110 duration-300 shadow-[0_0_15px_rgba(235,0,3,0)] group-hover:shadow-[0_0_15px_rgba(235,0,3,0.5)]">
        <span className="text-[#EB0003] group-hover:text-white text-xl leading-none">→</span>
      </div>
      <span className="text-[11px] md:text-[12px] font-black text-white uppercase tracking-[2px]">See More</span>
      <span className="text-[8px] md:text-[9px] font-bold text-[#78716c] uppercase tracking-wider mt-1 text-center px-2">All past runs</span>
    </div>
  )
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const barData = [30, 45, 35, 60, 55, 95, 20, 25, 40, 50, 75, 85, 30, 65];
  const stats = [
    { label: t('dashboard.totalArea'), value: '48.2%', icon: MapPin, desc: t('dashboard.sectorClaimed'), color: '#EB0003' },
    { label: t('dashboard.territories'), value: '14', icon: Swords, desc: t('dashboard.activeZones'), color: '#3b82f6' },
    { label: t('dashboard.currentRank'),  value: '#04', icon: Trophy, desc: t('dashboard.topRegional'), color: '#f59e0b' },
    { label: t('dashboard.burned'), value: '1.2K', icon: Zap, desc: t('dashboard.energyUsed'), color: '#a855f7' },
  ];

  // ─── Real-Time Calendar Mock ───
  // We determine the current day index to fill the calendar up to today.
  const today = new Date();
  const daysOfWeek = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const currentDayIndex = today.getDay();

  // Create a realistic week view highlighting completion status
  const weekData = Array.from({ length: 7 }).map((_, i) => {
    let dateNum = new Date();
    dateNum.setDate(today.getDate() - (currentDayIndex - i));
    const d = dateNum.getDate();

    if (i < currentDayIndex) return { label: daysOfWeek[i], status: 'run', dayNum: d };
    if (i === currentDayIndex) return { label: daysOfWeek[i], status: 'today_pending', dayNum: d };
    return { label: daysOfWeek[i], status: 'future', dayNum: d };
  });

  const hasRunToday = false;

  return (
    <div className="bg-[#050505] min-h-screen text-white font-sans selection:bg-[#EB0003] selection:text-white">

      {/* Main Content Container */}
      <div className="max-w-[1440px] mx-auto px-5 lg:px-8 py-6 lg:py-10 pb-[120px]">
        <div className="flex flex-col lg:grid lg:grid-cols-12 gap-8 lg:gap-10">

          {/* Left Column (Primary Content) */}
          <div className="lg:col-span-8 flex flex-col gap-8 lg:gap-10">

            {/* Streak Calendar */}
            <FadeIn delay={0}>
              <div className="flex flex-col gap-4">
                <div className="flex justify-between items-end">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-gradient-to-br from-[#EB0003]/25 to-[#EB0003]/10 flex items-center justify-center border border-[#EB0003]/30">
                      <Flame size={18} className="text-[#EB0003]" />
                    </div>
                    <span className="text-[15px] md:text-[18px] font-black text-transparent bg-clip-text bg-gradient-to-r from-[#EB0003] to-[#ff4d4f] uppercase italic tracking-tight">{currentDayIndex} {t('dashboard.streakTitle')}</span>
                  </div>
                  <div className="flex flex-col items-end">
                    {!hasRunToday && (
                      <span className="text-[10px] md:text-[11px] font-black text-[#f59e0b] uppercase tracking-widest animate-pulse drop-shadow-[0_0_5px_rgba(245,158,11,0.5)]">
                        {t('dashboard.recordRun')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex justify-between items-center bg-gradient-to-r from-[#171413] via-[#110f0e] to-[#0a0909] rounded-[24px] py-4 md:py-6 px-4 md:px-10 border border-white/[0.05] shadow-xl relative overflow-hidden">
                  <div className="absolute left-0 top-0 w-1/3 h-full bg-gradient-to-r from-white/[0.02] to-transparent pointer-events-none"></div>

                  <div className="flex justify-between w-full relative z-10">
                    {weekData.map((d, i) => {
                      if (d.status === 'run') {
                        return (
                          <div key={i} className="flex flex-col items-center gap-2.5 md:gap-3 opacity-60 hover:opacity-100 transition-all hover:scale-110 cursor-default">
                            <span className="text-[11px] md:text-[14px] font-black text-[#a8a29e]">{d.label}</span>
                            <div className="w-8 h-8 flex items-center justify-center rounded-full bg-[#EB0003]/20 border border-[#EB0003]/40 shadow-[0_0_10px_rgba(235,0,3,0.4)]">
                              <span className="text-[10px] md:text-[12px] font-black text-[#EB0003]">{d.dayNum}</span>
                            </div>
                          </div>
                        );
                      } else if (d.status === 'today_pending') {
                        return (
                          <div key={i} className="flex flex-col items-center gap-2.5 md:gap-3 shrink-0 lg:mx-2 scale-[1.15]">
                            <span className="text-[12px] md:text-[15px] font-black text-[#f59e0b] drop-shadow-[0_0_5px_rgba(245,158,11,0.4)]">{d.label}</span>
                            <PulseRing color="#f59e0b" dayNum={d.dayNum} />
                          </div>
                        );
                      } else {
                        // future
                        return (
                          <div key={i} className="flex flex-col items-center gap-2.5 md:gap-3 opacity-20">
                            <span className="text-[11px] md:text-[14px] font-bold text-white">{d.label}</span>
                            <div className="w-8 h-8 flex items-center justify-center rounded-full border border-white/20">
                              <span className="text-[10px] md:text-[12px] font-bold text-white/50">{d.dayNum}</span>
                            </div>
                          </div>
                        );
                      }
                    })}
                  </div>
                </div>
              </div>
            </FadeIn>

            {/* Performance Card */}
            <FadeIn delay={100}>
              <div className="relative group bg-gradient-to-br from-[#1a1a1a] to-[#111] rounded-[32px] p-6 md:p-10 border border-white/[0.04] hover:border-white/[0.1] transition-colors shadow-xl">
                <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-[#EB0003] rounded-full blur-[150px] opacity-10 group-hover:opacity-20 transition-opacity duration-700 pointer-events-none" />

                <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-end mb-10 gap-5">
                  <div>
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-2 h-8 bg-gradient-to-b from-[#EB0003] to-[#8B0000] rounded-full shadow-[0_0_12px_rgba(235,0,3,0.6)]" />
                      <div className="text-[11px] md:text-[14px] font-black text-[#a8a29e] uppercase tracking-[4px]">Territory Expansion</div>
                    </div>
                    <div className="text-[44px] md:text-[64px] font-black text-white tracking-tighter leading-none mt-3 drop-shadow-md">
                      12.4 <span className="text-[16px] md:text-[24px] text-[#78716c] font-bold ml-1 tracking-normal">KM²</span>
                    </div>
                  </div>
                  <div className="bg-gradient-to-r from-[#EB0003]/20 to-[#EB0003]/5 border border-[#EB0003]/30 px-5 py-2.5 rounded-2xl backdrop-blur-md self-start md:self-auto shadow-[0_4px_15px_rgba(0,0,0,0.2)]">
                    <span className="text-[13px] md:text-[15px] font-black text-[#EB0003] flex items-center gap-1.5 drop-shadow-[0_0_8px_rgba(235,0,3,0.4)]">
                      <span className="text-xl leading-none">↑</span> +24% WK
                    </span>
                  </div>
                </div>

                <div className="h-[160px] md:h-[220px] flex items-end gap-1.5 md:gap-3 w-full relative z-10">
                  <div className="flex-1 h-full flex items-end gap-1.5 md:gap-3 lg:hidden">
                    {barData.slice(0, 7).map((h, i) => <Bar key={i} heightPct={h} highlight={i === 5} dim={i === 6} />)}
                  </div>
                  <div className="flex-1 h-full items-end gap-2 lg:gap-3 hidden lg:flex">
                    {barData.map((h, i) => <Bar key={i} heightPct={h} highlight={i === 11} dim={i >= 12} />)}
                  </div>
                </div>
              </div>
            </FadeIn>

            {/* Stats Grid */}
            <FadeIn delay={200}>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
                {stats.map((s, i) => (
                  <div key={i} className="bg-gradient-to-b from-[#1a1a1a] to-[#0f0f0f] rounded-[24px] py-5 px-5 md:py-6 md:px-6 border border-white/[0.03] hover:border-white/[0.1] hover:-translate-y-1.5 hover:shadow-2xl hover:shadow-white/5 transition-all duration-300 flex flex-col gap-3 group relative overflow-hidden">
                    <div className="absolute right-0 bottom-0 w-24 h-24 bg-white/[0.01] rounded-full blur-2xl group-hover:bg-white/[0.03] transition-colors pointer-events-none"></div>
                    <div className="flex justify-between items-start relative z-10">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform origin-top-left" style={{ backgroundColor: `${s.color}18`, border: `1px solid ${s.color}40` }}>
                        <s.icon size={20} style={{ color: s.color }} strokeWidth={2.5} />
                      </div>
                      <div className="w-8 h-8 rounded-full bg-white/[0.05] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity border border-white/10">
                        <span className="text-white text-xs">↗</span>
                      </div>
                    </div>
                    <div className="relative z-10">
                      <div className="text-[10px] md:text-[12px] font-black text-[#78716c] uppercase tracking-widest mb-1.5">{s.label}</div>
                      <div className="text-[28px] md:text-[36px] font-black text-white tracking-tight leading-none mb-1">{s.value}</div>
                      <div className="text-[9px] md:text-[11px] text-[#57534e] font-medium">{s.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </FadeIn>

          </div>

          {/* Right Column — Smart Route */}
          <div className="lg:col-span-4 flex flex-col gap-8 lg:gap-10 mt-2 lg:mt-0">

            <FadeIn delay={300} className="lg:order-1">
              <SmartRoute />
            </FadeIn>

          </div>
        </div>

        {/* ── Past Runs ────────────────────────────────────────────────── */}
        <FadeIn delay={400}>
          <div className="flex flex-col gap-4">
            <div className="flex justify-between items-end mb-2">
              <div className="text-[13px] md:text-[15px] font-black text-[#78716c] uppercase tracking-[3px]">{t('dashboard.pastRuns')}</div>
              <button onClick={() => navigate('/history')} className="text-[11px] md:text-[12px] font-black text-[#EB0003] hover:text-[#ff4d4f] transition-colors uppercase tracking-widest flex items-center gap-1 group">
                {t('dashboard.viewAll')} <span className="group-hover:translate-x-1 transition-transform">→</span>
              </button>
            </div>

            <div className="flex gap-4 lg:gap-5 overflow-x-auto pb-6 snap-x snap-mandatory -mx-5 px-5 lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden items-stretch">
              {runHistory.map((item, i) => (
                <RunHistoryCard key={i} item={item} />
              ))}
              <SeeMoreCard onClick={() => navigate('/history')} />

              {/* Empty state padder to allow overscroll on mobile */}
              <div className="shrink-0 w-1 lg:hidden"></div>
            </div>
          </div>
        </FadeIn>
      </div>
    </div>
  );
}