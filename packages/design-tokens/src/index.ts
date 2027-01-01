/** The TypeScript mirror of `tokens.css`. Keep the two in sync when changing a value. */
export const tokens = {
  'font-display': "'Sora Variable', 'Sora', 'Segoe UI', sans-serif",
  'font-sans': "'Manrope Variable', 'Manrope', 'Segoe UI', sans-serif",
  'font-mono': "'JetBrains Mono Variable', 'JetBrains Mono', Consolas, monospace",
  'radius-sm': '5px',
  'radius-md': '9px',
  'radius-lg': '14px',
  'space-1': '4px',
  'space-2': '8px',
  'space-3': '12px',
  'space-4': '16px',
  'space-5': '24px',
  'space-6': '32px',
  'duration-fast': '120ms',
  'duration-base': '200ms',
} as const;

export type TokenName = keyof typeof tokens;

export function tokenStyle(): string {
  return `:root{${Object.entries(tokens)
    .map(([name, value]) => `--mm-${name}:${value}`)
    .join(';')}}`;
}
