/**
 * The Light token values that email uses, under their names in
 * `packages/ui/src/theme.css`, which wins for them. Mail clients read no CSS
 * variables, so email needs its own copy; `email-theme.spec.ts` fails when the
 * two differ (ADR-070).
 */
export const EMAIL_TOKENS = {
  bg: '#f5f6fb',
  surface: '#ffffff',
  border: '#e4e6f1',
  text: '#11132b',
  'text-2': '#2f3352',
  'text-muted': '#5f6483',
  primary: '#4f46e5',
  'on-primary': '#ffffff',
  'warning-soft': '#fff4ec',
  'warning-border': '#fcdcc6',
  'font-sans': '"Inter", system-ui, sans-serif',
  'radius-control': '9px',
  'radius-notice': '14px',
  'radius-card': '16px',
} as const;
