import { describe, expect, it } from 'vitest';
import { analyzeFixes, classifyFix, replacedComponent, type Occurrence } from '../src/domain/fixes';
import { daysUntil, deferralLabel, deferralState, dueDateFor, localDay, localToday, parseCategory } from '../src/domain/mel';
import { PLANTED_PATTERNS, SAMPLE_SQUAWKS } from '../src/sample/fleet';

const TODAY = new Date('2026-12-15T12:00:00Z');
const ago = (d: number) => new Date(TODAY.getTime() - d * 86_400_000).toISOString();

describe('MEL rules', () => {
  it('parses categories written different ways', () => {
    expect(parseCategory('MEL C')).toBe('C');
    expect(parseCategory('c')).toBe('C');
    expect(parseCategory('Cat B')).toBe('B');
    expect(parseCategory('none')).toBeUndefined();
    expect(parseCategory('')).toBeUndefined();
  });

  it('derives due dates in calendar days from discovery', () => {
    expect(dueDateFor('B', '2026-12-01T22:00:00Z')).toBe('2026-12-04');
    expect(dueDateFor('C', '2026-12-01T08:00:00Z')).toBe('2026-12-11');
    expect(dueDateFor('D', '2026-12-01T08:00:00Z')).toBe('2027-03-31');
    expect(dueDateFor('A', '2026-12-01T08:00:00Z')).toBeUndefined();
  });

  it('labels overdue and near-due deferrals', () => {
    expect(daysUntil('2026-12-13', TODAY)).toBe(-2);
    expect(deferralState('2026-12-13', TODAY)).toBe('overdue');
    expect(deferralState('2026-12-15', TODAY)).toBe('due-today');
    expect(deferralState('2026-12-17', TODAY)).toBe('due-soon');
    expect(deferralState('2026-12-30', TODAY)).toBe('ok');
    expect(deferralLabel('2026-12-13', TODAY)).toBe('2 days overdue');
    expect(deferralLabel('2026-12-16', TODAY)).toBe('Due tomorrow');
  });
});

describe('fix classification', () => {
  it('classifies common corrective actions', () => {
    expect(classifyFix('Ops check on ground run normal. Could not duplicate.')).toBe('no-fault-found');
    expect(classifyFix('Reset R windshield heat circuit breaker. Ops check good.')).toBe('reset');
    expect(classifyFix('Replaced L hyd system pressure switch. Ops check good.')).toBe('replace');
    expect(classifyFix('Cleaned and secured pressure switch connector.')).toBe('adjust');
    expect(classifyFix('Serviced crew oxygen bottle.')).toBe('service');
  });

  it('extracts the replaced part without side or system qualifiers', () => {
    expect(replacedComponent('Replaced L hyd system pressure switch. Ops check good.')).toBe('pressure switch');
    expect(replacedComponent('Replaced L system pressure transducer. Ops check good.')).toBe('pressure transducer');
    expect(replacedComponent('Replaced #3 brake temperature sensor.')).toBe('brake temperature sensor');
    expect(replacedComponent('Replaced L precooler control valve.')).toBe('precooler control valve');
  });
});

describe('fix effectiveness', () => {
  const hyd = PLANTED_PATTERNS.find((p) => p.group === 'hyd-left-press')!;
  const occurrences: Occurrence[] = hyd.squawks.map((s, i) => ({
    key: `TLOG-${i + 1}`,
    reportedAt: ago(s.daysAgo),
    summary: s.summary,
    correctiveAction: s.correctiveAction,
    statusCategory: s.status === 'closed' ? 'done' : 'new',
  }));

  it('spots the same part replaced twice with the fault returning', () => {
    const a = analyzeFixes(occurrences, '29', TODAY);
    const same = a.patterns.find((p) => p.kind === 'same-part-replaced');
    expect(same?.text).toMatch(/Pressure switch replaced 2×/);
    expect(same?.text).toMatch(/within 6 days each time/);
    expect(a.failedFixes).toBe(4);
    expect(a.headline).toBe('5 write-ups · 4 fixes failed');
    expect(a.escalate).toBe(true);
    expect(a.considerNext.join(' ')).toMatch(/upstream/i);
    expect(a.considerNext.join(' ')).toMatch(/engine-driven pump/);
    expect(a.considerNext.join(' ')).toMatch(/engineering/i);
  });

  it('spots repeated resets', () => {
    const ws = PLANTED_PATTERNS.find((p) => p.group === 'r-windshield-heat')!;
    const a = analyzeFixes(
      ws.squawks.map((s, i) => ({ key: `W-${i}`, reportedAt: ago(s.daysAgo), summary: s.summary, correctiveAction: s.correctiveAction, statusCategory: 'new' })),
      '30',
      TODAY,
    );
    expect(a.patterns.map((p) => p.kind)).toContain('repeated-resets');
    expect(a.considerNext.join(' ')).toMatch(/intermittent/);
  });

  it('spots different parts being swapped', () => {
    const bleed = PLANTED_PATTERNS.find((p) => p.group === 'bleed-left')!;
    const a = analyzeFixes(
      bleed.squawks.map((s, i) => ({ key: `B-${i}`, reportedAt: ago(s.daysAgo), summary: s.summary, correctiveAction: s.correctiveAction, statusCategory: 'new' })),
      '36',
      TODAY,
    );
    expect(a.patterns.map((p) => p.kind)).toContain('parts-swapping');
  });

  it('reports a fix that is holding', () => {
    const a = analyzeFixes(
      [
        { key: 'X-1', reportedAt: ago(19), summary: 'BRK 3 TEMP HI', correctiveAction: 'Replaced #3 brake temperature sensor.', statusCategory: 'done' },
        { key: 'X-2', reportedAt: ago(4), summary: 'BRK 3 TEMP HOT', correctiveAction: 'Replaced #3 brake assembly.', statusCategory: 'done' },
      ],
      '32',
      TODAY,
    );
    expect(a.patterns.find((p) => p.kind === 'holding')?.text).toMatch(/No repeat in the 4 days/);
    expect(a.headline).toBe('2 write-ups · 1 fix failed');
  });
});

describe('sample deferrals', () => {
  const deferred = SAMPLE_SQUAWKS.filter((s) => s.deferral);
  it('follow MEL intervals and include overdue and near-due items', () => {
    for (const s of deferred) expect(s.deferral!.dueInDays, s.key).toBeTypeOf('number');
    expect(deferred.some((s) => s.deferral!.dueInDays! < 0)).toBe(true);
    expect(deferred.some((s) => s.deferral!.dueInDays! >= 0 && s.deferral!.dueInDays! <= 3)).toBe(true);
    expect(deferred.some((s) => s.deferral!.category === 'D')).toBe(true);
  });
});

describe('engineering review flag', () => {
  it('is not raised for a three-write-up fault with two different fixes', () => {
    const a = analyzeFixes(
      [
        { key: 'P-1', reportedAt: ago(24), summary: '#2 PACK TRIP IN CLIMB', correctiveAction: 'Reset pack, ops check good.', statusCategory: 'done' },
        { key: 'P-2', reportedAt: ago(15), summary: 'R pack tripped', correctiveAction: 'Replaced pack outlet temp sensor.', statusCategory: 'done' },
        { key: 'P-3', reportedAt: ago(5), summary: 'R PACK FAULT', statusCategory: 'new' },
      ],
      '21',
      TODAY,
    );
    expect(a.escalate).toBe(false);
  });
});

describe('local dates', () => {
  it('uses the local calendar date, not UTC', () => {
    // 11pm on the 15th local time is still the 15th
    const late = new Date(2026, 11, 15, 23, 30);
    expect(localToday(late).toISOString().slice(0, 10)).toBe('2026-12-15');
    expect(localDay(0, late)).toBe('2026-12-15');
    expect(localDay(3, late)).toBe('2026-12-18');
  });
});
