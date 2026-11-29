// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

/* global localStorage, document */
// Applies the stored theme before first paint (blocking, same-origin so a script-src 'self' CSP allows it).
// Keep in step with src/lib/theme.ts.
try {
  var t = localStorage.getItem('tonic.theme');
  if (t === 'light' || t === 'dark') {
    document.documentElement.dataset.theme = t;
    var bg = t === 'dark' ? '#0b0b0d' : '#fafaf7';
    document.querySelector('meta[name="color-scheme"]').setAttribute('content', t);
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) {
      m.setAttribute('content', bg);
    });
  }
} catch {
  // Storage blocked: the app falls back to the system theme.
}
