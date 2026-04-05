import { useState, useEffect } from 'react';
import logo from '../assets/fitnet_logo.png';

/**
 * SplashScreen — cinematic intro:
 *  Phase 1: "Fit" slides down from above to center
 *  Phase 2: Logo slides from left, "Net" slides from right — align around Fit
 *  Phase 3: Hold + tagline
 *  Phase 4: Zoom center + fade out → auth page
 */
export default function SplashScreen({ onFinish }) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setPhase(1), 150);     // Fit drops in
    const t2 = setTimeout(() => setPhase(2), 1600);    // Logo + Net join
    const t3 = setTimeout(() => setPhase(3), 3200);    // Hold + tagline
    const t4 = setTimeout(() => setPhase(4), 4200);    // Zoom + fade
    const t5 = setTimeout(() => onFinish(), 5200);     // Done
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); clearTimeout(t5); };
  }, [onFinish]);

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black flex items-center justify-center overflow-hidden"
      style={{
        opacity: phase === 4 ? 0 : 1,
        transition: phase === 4 ? 'opacity 0.9s ease-in' : 'none',
      }}
    >
      {/* Ambient red glow behind text */}
      <div
        className="absolute w-[350px] h-[350px] rounded-full pointer-events-none"
        style={{
          background: 'radial-gradient(circle, rgba(235,0,3,0.12) 0%, transparent 70%)',
          opacity: phase >= 2 ? 1 : 0,
          transition: 'opacity 1.2s ease',
        }}
      />

      {/* Main assembly container */}
      <div
        className="relative flex items-center"
        style={{
          transform: phase === 4 ? 'scale(2.8)' : 'scale(1)',
          transition: phase === 4 ? 'transform 1s cubic-bezier(0.4, 0, 0.2, 1)' : 'none',
        }}
      >
        {/* ── Logo — slides from LEFT, stays before Fit ── */}
        <div
          className="mr-4"
          style={{
            transform: phase >= 2 ? 'translateX(0)' : 'translateX(-200px)',
            opacity: phase >= 2 ? 1 : 0,
            transition: 'transform 1.1s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.8s ease',
          }}
        >
          <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-black border border-white/10 flex items-center justify-center shadow-[0_0_30px_rgba(235,0,3,0.3)]">
            <img
              src={logo}
              alt="FitNet Logo"
              className="w-10 h-10 md:w-12 md:h-12 object-contain"
            />
          </div>
        </div>

        {/* ── FIT — drops from ABOVE to center first ── */}
        <span
          className="text-[64px] md:text-[80px] font-black uppercase italic tracking-[-2px] leading-none"
          style={{
            color: '#EB0003',
            transform: phase >= 1 ? 'translateY(0)' : 'translateY(-160px)',
            opacity: phase >= 1 ? 1 : 0,
            transition: 'transform 1.2s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.7s ease',
            textShadow: '0 0 40px rgba(235,0,3,0.35), 0 4px 16px rgba(0,0,0,0.9)',
          }}
        >
          Fit
        </span>

        {/* ── NET — slides from RIGHT, stays after Fit ── */}
        <span
          className="text-[64px] md:text-[80px] font-black uppercase italic tracking-[-2px] leading-none"
          style={{
            color: '#EB0003',
            transform: phase >= 2 ? 'translateX(0)' : 'translateX(200px)',
            opacity: phase >= 2 ? 1 : 0,
            transition: 'transform 1.1s cubic-bezier(0.16, 1, 0.3, 1) 0.1s, opacity 0.8s ease 0.1s',
            textShadow: '0 0 40px rgba(235,0,3,0.35), 0 4px 16px rgba(0,0,0,0.9)',
          }}
        >
          Net
        </span>
      </div>

      {/* ── Tagline — fades in during phase 3 ── */}
      <div
        className="absolute"
        style={{
          top: '58%',
          opacity: phase >= 3 ? 1 : 0,
          transform: phase >= 3 ? 'translateY(0)' : 'translateY(10px)',
          transition: 'opacity 0.7s ease, transform 0.7s ease',
        }}
      >
        <span className="text-[10px] md:text-[12px] font-bold text-[#78716c] uppercase tracking-[6px]">
          Run · Conquer · Dominate
        </span>
      </div>

      {/* ── Subtle particle dots ── */}
      <div
        className="absolute top-[22%] left-[18%] w-1 h-1 rounded-full bg-[#EB0003]"
        style={{
          opacity: phase >= 2 ? 0.5 : 0,
          transition: 'opacity 1s ease 0.5s',
          boxShadow: '0 0 8px rgba(235,0,3,0.7)',
        }}
      />
      <div
        className="absolute bottom-[28%] right-[15%] w-1.5 h-1.5 rounded-full bg-[#EB0003]"
        style={{
          opacity: phase >= 2 ? 0.35 : 0,
          transition: 'opacity 1s ease 0.8s',
          boxShadow: '0 0 10px rgba(235,0,3,0.5)',
        }}
      />
      <div
        className="absolute top-[35%] right-[10%] w-0.5 h-0.5 rounded-full bg-white/30"
        style={{
          opacity: phase >= 2 ? 1 : 0,
          transition: 'opacity 1.2s ease 1s',
        }}
      />
    </div>
  );
}
