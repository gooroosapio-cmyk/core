import type { ColorMode, Settings, ThemeKey } from '../data/types';

/** Thèmes sombres ; tous les autres sont clairs ('auto' n'est plus qu'un ancien réglage, lu comme « Système »). */
export const DARK_THEMES: ThemeKey[] = ['nuit', 'graphite', 'midnight', 'forest'];
export const LIGHT_THEMES: ThemeKey[] = ['clair', 'ivory', 'beige', 'white', 'screen', 'sage', 'lavender'];
export const isDark = (t: ThemeKey) => DARK_THEMES.includes(t);

/** Mode et styles choisis, avec reprise des anciens réglages (un seul champ « theme »). */
export function themeChoice(s: Pick<Settings, 'theme' | 'colorMode' | 'lightTheme' | 'darkTheme'>): { mode: ColorMode; light: ThemeKey; dark: ThemeKey } {
  const old = s.theme;
  const mode: ColorMode = s.colorMode ?? (old === 'auto' ? 'system' : isDark(old) ? 'dark' : 'light');
  const light = s.lightTheme && !isDark(s.lightTheme) && s.lightTheme !== 'auto' ? s.lightTheme : old !== 'auto' && !isDark(old) ? old : 'ivory';
  const dark = s.darkTheme && isDark(s.darkTheme) ? s.darkTheme : isDark(old) ? old : 'graphite';
  return { mode, light, dark };
}

/** Thème réellement appliqué. */
export function effectiveTheme(s: Pick<Settings, 'theme' | 'colorMode' | 'lightTheme' | 'darkTheme'>, systemDark: boolean): ThemeKey {
  const c = themeChoice(s);
  return c.mode === 'dark' || (c.mode === 'system' && systemDark) ? c.dark : c.light;
}
