#!/usr/bin/env node
/**
 * WCAG 2.1 AA contrast check over the Custom UI's CSS variables.
 * Reads the real values from ui/shared/base.css, ui/home/home.css and ui/panel/panel.css,
 * resolves var() chains, composites translucent colors over what they sit on, and checks
 * every text/background pair the UI uses: 4.5:1 for text, 3:1 for large text and UI parts.
 *
 * The panel follows Jira's theme, so --ds-* tokens use Atlassian's values for each mode
 * (dark values read from a live Jira page; light values from the Atlassian Design System).
 *
 * usage: node scripts/contrast.mjs   (exits 1 on any failure)
 */
import { readFileSync } from 'node:fs';

const css = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

function vars(text, selector) {
  const out = {};
  const re = new RegExp(`${selector.replace(/[[\]()'.*+?^$|]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'g');
  for (const m of text.matchAll(re)) {
    for (const d of m[1].replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[d[1]] = d[2].trim();
  }
  return out;
}

const DS = {
  light: {
    '--ds-text': '#292A2E', '--ds-text-subtle': '#505258', '--ds-text-subtlest': '#6B6E76',
    '--ds-surface': '#FFFFFF', '--ds-surface-raised': '#FFFFFF', '--ds-link': '#1868DB',
    '--ds-background-neutral': '#0515240F', '--ds-border': '#0B120E24', '--ds-border-bold': '#7D818A',
  },
  dark: {
    '--ds-text': '#CECFD2', '--ds-text-subtle': '#A9ABAF', '--ds-text-subtlest': '#96999E',
    '--ds-surface': '#1F1F21', '--ds-surface-raised': '#242528', '--ds-link': '#669DF1',
    '--ds-background-neutral': '#CECED912', '--ds-border': '#E3E4F21F', '--ds-border-bold': '#7E8188',
  },
};

const base = vars(css('ui/shared/base.css'), ':root');
const home = vars(css('ui/home/home.css'), ':root');
const panelCss = css('ui/panel/panel.css');
const THEMES = {
  home: { ...base, ...home },
  'panel light': { ...base, ...DS.light, ...vars(panelCss, ':root') },
  'panel dark': { ...base, ...DS.dark, ...vars(panelCss, ':root'), ...vars(panelCss, "html[data-color-mode='dark']") },
};

/* ---------- color math ---------- */
function parse(c) {
  c = c.trim();
  let m = c.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((x) => x + x).join('');
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  m = c.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(',').map((x) => parseFloat(x));
    return [p[0], p[1], p[2], p[3] ?? 1];
  }
  if (c === 'transparent') return [0, 0, 0, 0];
  throw new Error(`cannot parse color ${c}`);
}
const over = (top, under) => {
  const a = top[3];
  return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1);
};
const lum = ([r, g, b]) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

function resolve(theme, v, depth = 0) {
  if (depth > 20) throw new Error(`var loop at ${v}`);
  v = v.trim();
  const m = v.match(/^var\((--[\w-]+)\s*(?:,\s*(.+))?\)$/);
  if (m) return resolve(theme, theme[m[1]] ?? m[2], depth + 1);
  if (v.startsWith('--')) return resolve(theme, theme[v], depth + 1);
  const mix = v.match(/^color-mix\(in srgb,\s*(.+?)\s+(\d+)%,\s*(.+)\)$/);
  if (mix) {
    const a = parse(resolve(theme, mix[1], depth + 1));
    const b = parse(resolve(theme, mix[3], depth + 1));
    const p = Number(mix[2]) / 100;
    if (b[3] === 0) return `rgba(${a[0]},${a[1]},${a[2]},${a[3] * p})`;
    return `rgba(${[0, 1, 2].map((i) => a[i] * p + b[i] * (1 - p)).join(',')},1)`;
  }
  return v;
}

/** Background layers listed top first; the last one must be opaque. */
function layers(theme, stack) {
  const cs = stack.map((s) => parse(resolve(theme, s)));
  let acc = cs[cs.length - 1];
  for (let i = cs.length - 2; i >= 0; i--) acc = over(cs[i], acc);
  return acc;
}

/* ---------- pairs: [what, foreground, background layers (top first), min ratio] ---------- */
const TEXT = 4.5;
const LARGE = 3; // ≥ 24px, or ≥ 18.66px bold; also non-text UI parts

const PAIRS = {
  home: [
    ['Body text on page', '--text', ['--bg'], TEXT],
    ['Body text on card', '--text', ['--card'], TEXT],
    ['Body text on hovered card / tour card', '--text', ['--card-hi'], TEXT],
    ['Muted text on card (labels, keys)', '--muted', ['--card'], TEXT],
    ['Muted text on page (tabs, disclaimer)', '--muted', ['--bg'], TEXT],
    ['Muted text on tour card (Skip)', '--muted', ['--card-hi'], TEXT],
    ['Secondary text on card', '--grey-100', ['--card'], TEXT],
    ['Wordmark / Tech Log link on masthead (lightest)', '--grey-50', ['--purple-500'], TEXT],
    ['Tagline on masthead (lightest)', '--gold-300', ['--purple-500'], TEXT],
    ['Gold label on card (Next, tour step)', '--gold-300', ['--card'], TEXT],
    ['Gold label on tour card', '--gold-300', ['--card-hi'], TEXT],
    ['"?" tour button on masthead', '--grey-50', ['rgba(238, 235, 245, 0.1)', '--purple-500'], TEXT],
    ['Crimson numbers on card', '--crimson-soft', ['--card'], TEXT],
    ['Closed chronic cell', '--crimson-soft', ['--card'], TEXT],
    ['Chronic pill / open cell', '#ffffff', ['--crimson'], TEXT],
    ['Gold buttons and pills', '--deep', ['--gold-400'], TEXT],
    ['Gold button hover', '--deep', ['--gold-300'], TEXT],
    ['Heat cell s1', '--grey-100', ['rgba(176, 169, 196, 0.16)', '--card'], TEXT],
    ['Heat cell s2', '--grey-100', ['rgba(176, 169, 196, 0.3)', '--card'], TEXT],
    ['Heat cell s3', '#ffffff', ['rgba(176, 169, 196, 0.46)', '--card'], TEXT],
    ['Heat cell s4', '--deep', ['rgba(214, 209, 227, 0.7)', '--card'], TEXT],
    ['Next-step text on gold tint', '--grey-100', ['rgba(255, 183, 3, 0.08)', '--card'], TEXT],
    ['Quiet button text', '--text', ['rgba(238, 235, 245, 0.08)', '--card'], TEXT],
    ['Ask (quiet) text', '--grey-50', ['rgba(238, 235, 245, 0.08)', '--card'], TEXT],
    ['Tooltip text', '--text', ['#120c22'], TEXT],
    ['Tooltip meta', '--muted', ['#120c22'], TEXT],
    ['Recurrence gap labels', '--grey-100', ['--card'], TEXT],
    ['Recurrence end dates', '--grey-300', ['--card'], TEXT],
    ['Waiting check dot', '--text', ['rgba(238, 235, 245, 0.14)', '--card'], TEXT],
    ['Focus ring / tab bar on page (UI)', '--gold-400', ['--bg'], LARGE],
    ['Tour spotlight ring vs dimmed page (UI)', '--gold-400', ['rgba(12, 4, 26, 0.74)', '--bg'], LARGE],
    ['Recurrence dot (UI)', '--strip-dot', ['--card'], LARGE],
    ['Recurrence "now" dot (UI)', '--strip-now', ['--card'], LARGE],
    ['Open chronic cell edge (UI)', '--chronic-edge', ['--card'], LARGE],
  ],
  panel: [
    ['Text on surface', '--text', ['--surface'], TEXT],
    ['Text on raised entry', '--text', ['--raised', '--surface'], TEXT],
    ['Subtle text', '--muted', ['--surface'], TEXT],
    ['Subtle text on raised entry', '--muted', ['--raised', '--surface'], TEXT],
    ['Subtlest text (dates, stations)', '--faint', ['--surface'], TEXT],
    ['Accent (score %, home link, waypoints)', '--accent', ['--surface'], TEXT],
    ['Accent on raised entry', '--accent', ['--raised', '--surface'], TEXT],
    ['Links (work item keys)', '--link', ['--raised', '--surface'], TEXT],
    ['"Consider next" label', '--gold-text', ['--gold-bg', '--surface'], TEXT],
    ['"Consider next" body', '--text', ['--gold-bg', '--surface'], TEXT],
    ['Fix chip text', '--muted', ['--ds-background-neutral', '--surface'], TEXT],
    ['"back in Nd" tag', '--crimson-text', ['--fail-bg', '--ds-background-neutral', '--surface'], TEXT],
    ['"holding" tag', '--ok-text', ['--ds-background-neutral', '--surface'], TEXT],
    ['Done status', '--ok-text', ['--raised', '--surface'], TEXT],
    ['Overdue label', '--crimson-text', ['--surface'], TEXT],
    ['Due soon label', '--gold-text', ['--surface'], TEXT],
    ['Quiet pill (Viewing, No repeats)', '--pill-quiet-fg', ['--pill-quiet-bg', '--raised', '--surface'], TEXT],
    ['Ask Squawk Box (quiet)', '--ask-quiet-fg', ['--ask-quiet-bg', '--surface'], TEXT],
    ['Plate', '--text', ['--plate-bg', '--surface'], TEXT],
    ['Recurrence gap labels', '--strip-text', ['--surface'], TEXT],
    ['Recurrence end dates', '--strip-faint', ['--surface'], TEXT],
    ['Chronic pill', '#ffffff', ['--crimson'], TEXT],
    ['Gold pill / current waypoint', '--deep', ['--gold-400'], TEXT],
    ['Empty state text', '--empty-text', ['--surface'], TEXT],
    ['Waypoint ring (UI)', '--accent', ['--surface'], LARGE],
    ['Recurrence dot (UI)', '--strip-dot', ['--surface'], LARGE],
    ['Recurrence "now" dot (UI)', '--strip-now', ['--surface'], LARGE],
  ],
};

let fails = 0;
for (const [name, theme] of Object.entries(THEMES)) {
  const pairs = PAIRS[name.startsWith('panel') ? 'panel' : 'home'];
  console.log(`\n${name}`);
  for (const [what, fg, bg, min] of pairs) {
    const b = layers(theme, bg);
    const f = over(parse(resolve(theme, fg)), b);
    const r = ratio(f, b);
    const ok = r >= min;
    if (!ok) fails++;
    console.log(`  ${ok ? 'pass' : 'FAIL'}  ${r.toFixed(2).padStart(5)}:1  (needs ${min})  ${what}`);
  }
}
console.log(fails ? `\n${fails} failing pair(s)` : '\nAll pairs meet WCAG 2.1 AA.');
process.exit(fails ? 1 : 0);
