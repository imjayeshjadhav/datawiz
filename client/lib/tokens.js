// Shared design tokens — color palettes that the whole app should reach
// for instead of inlining raw hex values. Keeps charts, column types,
// severity indicators, and tab colors in lock-step.

// Matches the `wiz` scale in tailwind.config.js.
export const COLORS = {
  accent: '#818CF8',
  accentDeep: '#6366F1',
  accentLight: '#C7D2FE',
  emerald: '#34D399',
  emeraldDeep: '#10B981',
  amber: '#FBBF24',
  amberDeep: '#F59E0B',
  rose: '#FB7185',
  roseDeep: '#F43F5E',
  sky: '#38BDF8',
  skyDeep: '#0EA5E9',
  violet: '#A78BFA',
  text: '#F1F5F9',
  textSecondary: '#CBD5E1',
  muted: '#94A3B8',
  dim: '#7A8BA0',
  faint: '#405570',
  border: '#2E3D55',
  surface: '#141D2E',
  card: '#1C2638',
  bg: '#0C1221',
};

// Ordered chart palette used by recharts via ChartRenderer.
export const CHART_PALETTE = [
  COLORS.accent,
  COLORS.emerald,
  COLORS.amber,
  COLORS.sky,
  COLORS.violet,
  COLORS.rose,
  COLORS.accentLight,
  COLORS.emeraldDeep,
];

// Column-type → visual treatment. Used by the analysis page and anywhere
// else that labels a column's inferred dtype.
export const COLUMN_TYPE = {
  numeric:     { color: COLORS.accent,  label: 'NUM' },
  categorical: { color: COLORS.emerald, label: 'CAT' },
  temporal:    { color: COLORS.amber,   label: 'TIME' },
  text:        { color: COLORS.dim,     label: 'TXT' },
  unknown:     { color: COLORS.dim,     label: '?' },
};

// Severity levels used by the cleaning page + any future issue list.
export const SEVERITY = {
  high:   { color: COLORS.rose,    label: 'HIGH', bg: 'bg-rose-500/10',    text: 'text-rose-400' },
  medium: { color: COLORS.amber,   label: 'MED',  bg: 'bg-amber-500/10',   text: 'text-amber-400' },
  low:    { color: COLORS.sky,     label: 'LOW',  bg: 'bg-sky-500/10',     text: 'text-sky-400' },
};

// Header tab accent colors. Keep this the one source that Header.jsx reads.
export const TAB_ACCENTS = {
  analysis:  COLORS.accent,
  dashboard: COLORS.emerald,
  cleaning:  COLORS.amber,
};
