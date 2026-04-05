/**
 * useMapTheme — apply color-blind-safe paint properties to a Mapbox map
 * without triggering a full map reload.
 *
 * Usage:
 *   const { theme } = useMapTheme(mapRef);
 *
 * The hook automatically calls setPaintProperty() whenever colorBlindMode
 * changes in the settings store.
 *
 * Pass the layerMap to tell the hook which Mapbox layer IDs to update:
 *   useMapTheme(mapRef, {
 *     'my-fill': ['fill-color', 'playerFillColor'],
 *     'my-outline': ['line-color', 'playerLineColor'],
 *   });
 */
import { useEffect } from 'react';
import useSettingsStore from '../store/settingsStore';
import { getTheme } from '../themes/colors';

export function useMapTheme(mapRef, layerMap = {}) {
  const { colorBlindMode } = useSettingsStore();
  const theme = getTheme(colorBlindMode);

  useEffect(() => {
    const map = mapRef?.current;
    if (!map || !map.isStyleLoaded()) return;

    Object.entries(layerMap).forEach(([layerId, [property, themeKey]]) => {
      if (!map.getLayer(layerId)) return;
      try {
        map.setPaintProperty(layerId, property, theme[themeKey]);
      } catch { /* layer not yet loaded — safe to ignore */ }
    });
  }, [colorBlindMode]);   // eslint-disable-line react-hooks/exhaustive-deps

  return { theme, colorBlindMode };
}
