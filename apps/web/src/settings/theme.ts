export const THEMES = ['System', 'Light', 'Dark'] as const;
export type Theme = (typeof THEMES)[number];

const KEY = 't2t.theme';

export const savedTheme = (): Theme =>
  THEMES.find((t) => t === localStorage.getItem(KEY)) ?? 'System';

/** "System" follows the phone; Light and Dark override it (styles.css). */
export function applyTheme(theme: Theme): void {
  localStorage.setItem(KEY, theme);
  if (theme === 'System') delete document.documentElement.dataset['theme'];
  else document.documentElement.dataset['theme'] = theme.toLowerCase();
}
