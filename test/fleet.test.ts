import { describe, expect, it } from 'vitest';
import { chronicDefects, fleetHealth, openDeferrals, possibleRepeats, squawksFor } from '../src/domain/fleet';
import type { TailCache } from '../src/shared/types';

const today = new Date('2026-12-15T12:00:00Z');

describe('fleet views with no data', () => {
  it('handles an empty fleet', () => {
    const h = fleetHealth([], today);
    expect(h.aircraft).toBe(0);
    expect(h.repeatRate30d).toBe(0);
    expect(h.heat.cells).toEqual([]);
    expect(h.heat.max).toBe(1);
    expect(chronicDefects([], {}, today)).toEqual([]);
    expect(openDeferrals([], 3, today)).toEqual([]);
    expect(possibleRepeats([])).toEqual([]);
    expect(squawksFor([], 'N401SB')).toEqual([]);
  });

  it('handles an aircraft with no write-ups', () => {
    const empty: TailCache = { version: 2, tail: 'N401SB', updatedAt: today.toISOString(), squawks: [], chronics: [] };
    const h = fleetHealth([empty], today);
    expect(h.aircraft).toBe(1);
    expect(h.writeUps).toBe(0);
    expect(h.tails[0].score).toBe(0);
  });

  it('skips write-ups without an ATA chapter in the heat map', () => {
    const t: TailCache = {
      version: 2,
      tail: 'N401SB',
      updatedAt: today.toISOString(),
      chronics: [],
      squawks: [{ key: 'T-1', summary: 'x', ata: '', reportedAt: today.toISOString(), status: 'Open', statusCategory: 'new' }],
    };
    expect(fleetHealth([t], today).heat.cells).toEqual([]);
  });
});
