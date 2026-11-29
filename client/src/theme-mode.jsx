// Light / Dark / System theme. The choice is remembered on this device; "System" follows the
// phone or computer setting and updates live when it changes. index.html applies the saved
// theme before the page draws so there is no white flash.
import { useSyncExternalStore } from 'react';
import { tr, useLanguage } from './language.jsx';
import Icon from './icons';
import './theme-mode.css';

const KEY = 'ras-theme';
const CHOICES = [['light', 'sun', 'Light'], ['dark', 'moon', 'Dark'], ['system', 'monitor', 'System']];
const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const listeners = new Set();
let choice = (() => { try { const saved = localStorage.getItem(KEY); return ['light', 'dark', 'system'].includes(saved) ? saved : 'system'; } catch { return 'system'; } })();

function apply() {
  const dark = choice === 'dark' || (choice === 'system' && Boolean(media?.matches));
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.style.colorScheme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#141a15' : '#173C28');
}
apply();
// Bills and invoices always print on white paper, whatever the screen theme.
window.addEventListener('beforeprint', () => { document.documentElement.dataset.theme = 'light'; });
window.addEventListener('afterprint', apply);
media?.addEventListener?.('change', () => { if (choice === 'system') { apply(); listeners.forEach(listener => listener()); } });

export function setTheme(next) {
  choice = next;
  try { localStorage.setItem(KEY, next); } catch { /* The theme still applies for this visit. */ }
  apply();
  listeners.forEach(listener => listener());
}
export const useTheme = () => useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener); }, () => choice, () => choice);

/** One small button: each tap moves Light → Dark → System (the icon shows the current choice). */
export function ThemeSelector() {
  const current = useTheme();
  useLanguage();
  const index = Math.max(0, CHOICES.findIndex(([value]) => value === current));
  const [, icon, label] = CHOICES[index];
  const [next, , nextLabel] = CHOICES[(index + 1) % CHOICES.length];
  return <div className="theme-selector is-single">
    <button type="button" className="theme-option" aria-pressed="true" title={`${tr('Theme')}: ${tr(label)} → ${tr(nextLabel)}`} aria-label={`${tr('Theme')}: ${tr(label)}. ${tr('Tap to change')}`} onClick={() => setTheme(next)}><Icon name={icon} size={15} /></button>
  </div>;
}
