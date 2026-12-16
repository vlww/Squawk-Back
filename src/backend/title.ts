import { ABBREVIATIONS } from '../engine/vocabulary';

/**
 * A readable name for the fault: the write-up with the fewest shorthand
 * words ("Left hydraulic pressure low light" beats "L hyd caution
 * illuminated" and "HYD PRESS LO L SYS"); shorter wins a tie.
 */
export function chronicTitle(members: Array<{ summary: string }>): string {
  const plainness = (s: string) => {
    const words = s.toLowerCase().split(/[^a-z0-9#/]+/).filter(Boolean);
    if (!words.length) return 0;
    const shorthand = words.filter((w) => w in ABBREVIATIONS && ABBREVIATIONS[w] !== w).length;
    const caps = /[a-z]/.test(s) ? 0 : 0.5;
    return 1 - shorthand / words.length - caps;
  };
  const best = members
    .map((m) => m.summary.trim())
    .filter(Boolean)
    .sort((a, b) => plainness(b) - plainness(a) || a.length - b.length)[0] ?? 'Repeat defect';
  return best.charAt(0).toUpperCase() + best.slice(1);
}
