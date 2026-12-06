// Themes: the look of the whole app. "Daily" is the usual one; others (like Christmas) change
// the colors and add decorations. The theme is set as data-theme on <html> (none for Daily),
// where the CSS (themes.css) picks it up, and kept on this device for next time.
import { remember, recall } from '../storage/db.js';

export const THEMES = [
  { value: 'daily', label: 'Daily', note: 'soft and everyday' },
  { value: 'christmas', label: 'Christmas', note: 'snow, trees and gifts' },
];

// The theme that's on now
export function currentTheme() {
  return document.documentElement.dataset.theme || 'daily';
}

// Switch to a theme (an unknown one is Daily). keep: remember it for next time.
export function applyTheme(name, { keep = true } = {}) {
  const theme = THEMES.some((t) => t.value === name) ? name : 'daily';
  if (theme === 'daily') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  if (keep) remember('theme', theme);
  // The phone's status bar matches the background
  const bar = document.querySelector('meta[name="theme-color"]');
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (bar && bg) bar.content = bg;
  return theme;
}

// On start: the theme you chose last time. (?theme=christmas tries one without keeping it.)
export function loadTheme() {
  const tryOut = new URLSearchParams(location.search).get('theme');
  return applyTheme(tryOut ?? recall('theme'), { keep: false });
}
