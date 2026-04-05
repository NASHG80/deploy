/**
 * Color palettes for normal and color-blind-safe modes.
 *
 * colorBlindTheme swaps red/green combos for blue/orange/purple
 * (safe for deuteranopia, protanopia, and tritanopia).
 */

export const normalTheme = {
  // Mapbox territory layers
  playerFillColor:    'rgba(235, 0, 3, 0.22)',
  playerLineColor:    '#EB0003',
  enemyFillColor:     'rgba(59, 130, 246, 0.22)',
  enemyLineColor:     '#3b82f6',
  npcFillColor:       'rgba(245, 158, 11, 0.18)',
  npcLineColor:       '#f59e0b',
  contestedFillColor: 'rgba(168, 85, 247, 0.18)',
  contestedLineColor: '#a855f7',

  // UI accent tokens
  primary:   '#EB0003',
  secondary: '#3b82f6',
  warning:   '#f59e0b',
  success:   '#22c55e',
  purple:    '#a855f7',
};

export const colorBlindTheme = {
  // Replace red with orange (player owns), keep blue (enemy), purple (contested)
  playerFillColor:    'rgba(245, 158, 11, 0.28)',   // orange = owned
  playerLineColor:    '#f5a623',
  enemyFillColor:     'rgba(59, 130, 246, 0.28)',   // blue = enemy
  enemyLineColor:     '#3b82f6',
  npcFillColor:       'rgba(100, 100, 255, 0.18)',  // indigo = NPC
  npcLineColor:       '#6464ff',
  contestedFillColor: 'rgba(139, 92, 246, 0.28)',  // purple = contested
  contestedLineColor: '#8b5cf6',

  // UI accent tokens
  primary:   '#f5a623',   // orange replaces red
  secondary: '#3b82f6',
  warning:   '#8b5cf6',   // purple
  success:   '#60a5fa',   // blue instead of green
  purple:    '#8b5cf6',
};

/** Returns the active theme object based on the colorBlindMode flag */
export function getTheme(colorBlindMode) {
  return colorBlindMode ? colorBlindTheme : normalTheme;
}
