/**
 * The Light token values that email uses, under their names in
 * `packages/ui/src/theme.css`, which wins for them. Mail clients read no CSS
 * variables, so email needs its own copy; `email-theme.spec.ts` fails when the
 * two differ (ADR-070).
 */
export const EMAIL_TOKENS = {
  bg: '#f5f6fb',
  surface: '#ffffff',
  'surface-2': '#f2f3f9',
  'surface-3': '#e9ebf5',
  border: '#e4e6f1',
  'border-strong': '#d6d9ea',
  text: '#11132b',
  'text-2': '#2f3352',
  'text-muted': '#5f6483',
  primary: '#4f46e5',
  'on-primary': '#ffffff',
  warning: '#c2410c',
  'warning-soft': '#fff4ec',
  danger: '#b91c1c',
  'danger-soft': '#fee2e2',
  'font-sans': '"Inter", system-ui, sans-serif',
  'radius-badge': '6px',
  'radius-control': '9px',
  'radius-notice': '14px',
  'radius-card': '16px',
} as const;
