/**
 * Global settings store — persisted to localStorage via zustand/persist.
 * Controls: language, textSize, colorBlindMode, reduceMotion, sound, haptics.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const useSettingsStore = create(
  persist(
    (set) => ({
      // ── State ────────────────────────────────────────────────────
      language:       'en',
      textSize:       16,         // px value — range 12..22, default 16
      colorBlindMode: false,
      reduceMotion:   false,
      tunnelVision:   false,    // darkens periphery for focus

      // ── Setters ──────────────────────────────────────────────────
      setLanguage:    (language)  => set({ language }),
      setTextSize:    (textSize)  => set({ textSize }),

      // ── Toggles ──────────────────────────────────────────────────
      toggleColorBlindMode: () => set((s) => ({ colorBlindMode: !s.colorBlindMode })),
      toggleReduceMotion:   () => set((s) => ({ reduceMotion:   !s.reduceMotion   })),
      toggleTunnelVision:   () => set((s) => ({ tunnelVision:   !s.tunnelVision   })),
    }),
    {
      name: 'fitnet-settings',   // localStorage key
    }
  )
);

export default useSettingsStore;
