'use client';

import { useSyncExternalStore } from 'react';

/*
 * Light or dark, your choice, remembered in this browser (design/app.js has
 * the same switch). The root layout's script applies it before the first paint.
 */
const KEY = 'pb-theme';
const listeners = new Set<() => void>();
const isDark = () => document.documentElement.dataset.theme === 'dark';

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

function setDark(dark: boolean) {
  const root = document.documentElement;
  if (dark) root.dataset.theme = 'dark';
  else delete root.dataset.theme;
  try {
    if (dark) localStorage.setItem(KEY, 'dark');
    else localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((l) => l());
}

export function ThemeToggle() {
  // Light on the server; the real value once mounted.
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  return (
    <button className="mode" type="button" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} aria-pressed={dark} onClick={() => setDark(!dark)}>
      {dark ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}
