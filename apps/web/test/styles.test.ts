// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { STYLES } from '../src/lib/theme';

// Every style must stay readable, light and dark: WCAG AA, 4.5 for text and 3 for the shapes you need to see.
const TEXT = {
  'fg': ['bg', 'surface', 'raised'],
  'muted': ['bg', 'surface', 'raised'],
  'accent': ['bg', 'surface'],
  'on-accent': ['accent'],
  'danger': ['bg', 'surface'],
}
const SHAPES = {
  'field-line': ['bg', 'surface'],
  'ring': ['bg', 'surface'],
  'key-accent': ['key-white'],
}

const css = readFileSync(import.meta.dirname + '/../src/styles/tokens.css', 'utf8');

/** The colours in the block that starts with `start`; `light-dark()` gives one per scheme. */
function colours(start: string, scheme: 0 | 1): Record<string, string> {
  const at = css.indexOf('\n' + start);
  if (at < 0) throw new Error(`No ${start} in the CSS`);
  const block = css.slice(at + 1 + start.length, css.indexOf('}', at));
  return Object.fromEntries(
    [...block.matchAll(/--color-([\w-]+):\s*(?:light-dark\((#\w{6}), (#\w{6})\)|(#\w{6}))/g)].map((m) => [m[1]!, m[4] ?? m[2 + scheme]!]),
  )
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light! + 0.05) / (dark! + 0.05);
}

const [standard] = STYLES
for (const style of STYLES) {
  for (const scheme of [0, 1] as const) {
    it(`${style.id} is readable in ${scheme ? 'dark' : 'light'}`, () => {
      const all = {
        ...colours('@theme {', 1),
        ...(scheme ? {} : colours(":root[data-theme='light'] {", 0)),
        ...(style === standard ? {} : colours(`:root[data-style='${style.id}'] {`, scheme)),
      }
      const low = [[TEXT, 4.5] as const, [SHAPES, 3] as const].flatMap(([pairs, least]) =>
        Object.entries(pairs).flatMap(([front, backs]) =>
          backs.map((back) => [`${front} on ${back}`, contrast(all[front]!, all[back]!), least] as const).filter(([, ratio]) => !(ratio >= least)),
        ),
      )
      expect(low).toEqual([])
      // The browser bar and the picker show the same colours.
      expect([all['bg'], all['accent']]).toEqual([style.ground[scheme], style.accent[scheme]])
    })
  }
}
