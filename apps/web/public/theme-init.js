// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

/* global localStorage, document */
// Applies the stored theme and style before first paint (blocking, same-origin so a script-src 'self' CSP allows it).
// Keep in step with src/lib/theme.ts.
try {
  var t = localStorage.getItem('tonic.theme');
  var forced = t === 'light' || t === 'dark';
  if (forced) {
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="color-scheme"]').setAttribute('content', t);
  }
  var grounds = { lime: ['#fafaf7', '#0b0b0d'], vinyl: ['#f6efe3', '#130d08'], midnight: ['#eceefb', '#080b1c'] };
  var style = localStorage.getItem('tonic.style');
  if (!Object.hasOwn(grounds, style)) style = 'lime';
  document.documentElement.dataset.style = style;
  document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) {
    m.setAttribute('content', grounds[style][(forced ? t === 'dark' : m.media.includes('dark')) ? 1 : 0]);
  });
} catch {
  // Storage blocked: the app falls back to the system theme.
}
