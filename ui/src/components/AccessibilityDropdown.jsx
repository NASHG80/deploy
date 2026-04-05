/**
 * AccessibilityDropdown
 *
 * A floating panel opened from an icon button in the TopNavbar.
 * Controls: language, text size, color-blind mode, reduce-motion, tunnel vision.
 * All state lives in Zustand (settingsStore) and is persisted to localStorage.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n/config';
import useSettingsStore from '../store/settingsStore';

// ── Toggle Switch ────────────────────────────────────────────────
function Toggle({ checked, onChange, labelId }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      onClick={onChange}
      className="relative flex-shrink-0 cursor-pointer border-none bg-transparent p-0"
      style={{ width: 40, height: 22 }}
    >
      <span
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          borderRadius: 999,
          background: checked ? '#EB0003' : 'rgba(255,255,255,0.1)',
          border: `1px solid ${checked ? '#EB0003' : 'rgba(255,255,255,0.15)'}`,
          transition: 'background 0.2s, border-color 0.2s',
        }}
      />
      <span
        style={{
          position: 'absolute',
          top: 3,
          left: checked ? 21 : 3,
          width: 16,
          height: 16,
          borderRadius: '50%',
          background: 'white',
          boxShadow: '0 1px 3px rgba(0,0,0,0.4)',
          transition: 'left 0.2s cubic-bezier(0.34,1.56,0.64,1)',
        }}
      />
    </button>
  );
}

// ── Row: label + control ─────────────────────────────────────────
function Row({ id, label, children }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-white/[0.04] last:border-none">
      <span id={id} className="text-[12px] font-semibold text-[#a8a29e]">
        {label}
      </span>
      {children}
    </div>
  );
}

// ── Section divider ──────────────────────────────────────────────
function Divider({ label }) {
  return (
    <div className="flex items-center gap-2 pt-1 pb-2">
      <div className="flex-1 h-px bg-white/[0.04]" />
      <span className="text-[8px] font-black text-[#3a3a3a] uppercase tracking-[2px]">{label}</span>
      <div className="flex-1 h-px bg-white/[0.04]" />
    </div>
  );
}

// ── Accessibility Icon ───────────────────────────────────────────
function A11yIcon({ active }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke={active ? '#EB0003' : 'currentColor'}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    >
      <circle cx="12" cy="5" r="2" />
      <path d="M12 22V12" />
      <path d="M5 12l7-2 7 2" />
      <path d="M5 7l3 5" />
      <path d="M19 7l-3 5" />
    </svg>
  );
}

// ── Tunnel Vision preview ────────────────────────────────────────
function TunnelVisionPreview() {
  return (
    <div className="mx-5 mb-4 rounded-xl overflow-hidden border border-white/[0.06]" style={{ height: 56 }}>
      {/* Mini simulation */}
      <div className="relative w-full h-full" style={{ background: '#111' }}>
        {/* Fake map grid */}
        <div className="absolute inset-0 opacity-30"
          style={{ backgroundImage: 'linear-gradient(#1a1a1a 1px,transparent 1px),linear-gradient(90deg,#1a1a1a 1px,transparent 1px)', backgroundSize: '12px 12px' }}
        />
        {/* Vignette */}
        <div className="absolute inset-0"
          style={{ background: 'radial-gradient(ellipse 55% 48% at 50% 50%, transparent 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0.55) 65%, rgba(0,0,0,0.88) 100%)' }}
        />
        {/* Center dot */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-2.5 h-2.5 rounded-full bg-[#EB0003] shadow-[0_0_8px_rgba(235,0,3,0.8)]" />
        </div>
        {/* Label */}
        <div className="absolute bottom-1.5 right-2">
          <span className="text-[7px] font-black text-[#444] uppercase tracking-wider">preview</span>
        </div>
      </div>
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────
export default function AccessibilityDropdown() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const panelRef = useRef(null);
  const btnRef   = useRef(null);

  const {
    language, setLanguage,
    textSize, setTextSize,
    colorBlindMode, toggleColorBlindMode,
    reduceMotion,   toggleReduceMotion,
    tunnelVision,   toggleTunnelVision,
  } = useSettingsStore();

  // ── i18n sync ─────────────────────────────────────────────────
  useEffect(() => { i18n.changeLanguage(language); }, [language]);

  // ── text-size: set CSS variable on :root ────────────────────────
  useEffect(() => {
    const pct = ((textSize - 12) / (22 - 12)) * 100;
    document.documentElement.style.setProperty('--font-size', `${textSize}px`);
    // Update slider fill gradient
    document.documentElement.style.setProperty('--slider-pct', `${pct}%`);
  }, [textSize]);

  // ── reduce-motion DOM attribute ────────────────────────────────
  useEffect(() => {
    document.body.setAttribute('data-reduce-motion', reduceMotion ? 'true' : 'false');
  }, [reduceMotion]);

  // ── tunnel-vision DOM attribute ────────────────────────────────
  useEffect(() => {
    document.body.setAttribute('data-tunnel-vision', tunnelVision ? 'true' : 'false');
  }, [tunnelVision]);

  // ── close on outside click ─────────────────────────────────────
  useEffect(() => {
    if (!open) return;
    function handler(e) {
      if (
        panelRef.current && !panelRef.current.contains(e.target) &&
        btnRef.current   && !btnRef.current.contains(e.target)
      ) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const anyActive = colorBlindMode || reduceMotion || tunnelVision || language !== 'en' || textSize !== 'medium';

  return (
    <div className="relative">
      {/* Trigger button */}
      <button
        ref={btnRef}
        onClick={() => setOpen(v => !v)}
        aria-label={t('accessibility.title')}
        aria-expanded={open}
        className="relative flex items-center justify-center w-9 h-9 rounded-full border cursor-pointer transition-all duration-200"
        style={{
          background:   open ? 'rgba(235,0,3,0.12)' : 'rgba(255,255,255,0.04)',
          borderColor:  open ? 'rgba(235,0,3,0.4)'  : 'rgba(255,255,255,0.08)',
          color:        open ? '#EB0003'             : '#a8a29e',
        }}
      >
        <A11yIcon active={open || anyActive} />
        {anyActive && !open && (
          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#EB0003] border border-black" />
        )}
      </button>

      {/* Panel */}
      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={t('accessibility.title')}
          className="absolute right-0 mt-2 z-[9998] rounded-2xl overflow-hidden"
          style={{
            width: 280,
            background:     'rgba(10,10,10,0.97)',
            backdropFilter: 'blur(24px)',
            border:         '1px solid rgba(255,255,255,0.08)',
            boxShadow:      '0 20px 60px rgba(0,0,0,0.7), 0 0 0 1px rgba(235,0,3,0.06)',
          }}
        >
          {/* Header */}
          <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-white/[0.05]">
            <div className="flex items-center gap-2">
              <span style={{ color: '#EB0003' }}><A11yIcon active /></span>
              <span className="text-[13px] font-black text-white uppercase tracking-[2px]">
                {t('accessibility.title')}
              </span>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="text-[#555] hover:text-white transition-colors cursor-pointer border-none bg-transparent text-lg leading-none"
              aria-label="Close"
            >×</button>
          </div>

          <div className="px-5 py-3">

            {/* ── Language ──────────────────────────── */}
            <Divider label={t('accessibility.language')} />
            <Row id="lang-label" label={t('accessibility.language')}>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-labelledby="lang-label"
                className="text-[12px] font-bold rounded-lg px-3 py-1.5 cursor-pointer border-none outline-none"
                style={{
                  background:   '#1a1a1a',
                  color:        '#e7e5e4',
                  border:       '1px solid rgba(255,255,255,0.12)',
                  colorScheme:  'dark',   /* tells browser to use dark OS picker */
                }}
              >
                <option value="en" style={{ background: '#1a1a1a', color: '#e7e5e4' }}>🇺🇸 English</option>
                <option value="hi" style={{ background: '#1a1a1a', color: '#e7e5e4' }}>🇮🇳 हिंदी</option>
                <option value="mr" style={{ background: '#1a1a1a', color: '#e7e5e4' }}>🇮🇳 मराठी</option>
              </select>
            </Row>

            {/* ── Text Size Slider ──────────────────── */}
            <Divider label={t('accessibility.textSize')} />
            <div className="py-2">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[12px] font-semibold text-[#a8a29e]">
                  {t('accessibility.textSize')}
                </span>
                <span className="text-[11px] font-black text-[#EB0003] tabular-nums">
                  {textSize}px
                </span>
              </div>
              <input
                type="range"
                className="a11y-slider"
                min={12}
                max={22}
                step={1}
                value={textSize}
                onChange={(e) => setTextSize(Number(e.target.value))}
                aria-label={t('accessibility.textSize')}
                aria-valuemin={12}
                aria-valuemax={22}
                aria-valuenow={textSize}
                style={{ '--slider-pct': `${((textSize - 12) / 10) * 100}%` }}
              />
              <div className="flex justify-between mt-1.5">
                <span className="text-[9px] text-[#3a3a3a] font-bold">A</span>
                <span className="text-[13px] text-[#3a3a3a] font-bold">A</span>
              </div>
            </div>

            {/* ── Visual Modes ──────────────────────── */}
            <Divider label="Visual" />

            <Row id="cb-label" label={t('accessibility.colorBlindMode')}>
              <Toggle checked={colorBlindMode} onChange={toggleColorBlindMode} labelId="cb-label" />
            </Row>

            <Row id="rm-label" label={t('accessibility.reduceMotion')}>
              <Toggle checked={reduceMotion} onChange={toggleReduceMotion} labelId="rm-label" />
            </Row>

            <Row id="tv-label" label={t('accessibility.tunnelVision')}>
              <Toggle checked={tunnelVision} onChange={toggleTunnelVision} labelId="tv-label" />
            </Row>

          </div>

          {/* ── Active mode previews ─────────────────── */}

          {/* Color-blind palette preview */}
          {colorBlindMode && (
            <div className="mx-5 mb-3 p-3 rounded-xl flex items-center gap-3"
              style={{ background: 'rgba(245,166,35,0.08)', border: '1px solid rgba(245,166,35,0.2)' }}
            >
              <div className="flex gap-1.5 items-center">
                <span className="w-3 h-3 rounded-sm" style={{ background: '#f5a623' }} title="Owned" />
                <span className="w-3 h-3 rounded-sm" style={{ background: '#3b82f6' }} title="Enemy" />
                <span className="w-3 h-3 rounded-sm" style={{ background: '#8b5cf6' }} title="Contested" />
              </div>
              <span className="text-[9px] font-bold text-[#f5a623] uppercase tracking-wider">
                Red-blind safe palette active
              </span>
            </div>
          )}

          {/* Tunnel vision preview */}
          {tunnelVision && <TunnelVisionPreview />}

        </div>
      )}
    </div>
  );
}
