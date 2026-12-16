/**
 * Deferral labels depend on "today", so they are worked out in the browser,
 * in the viewer's own timezone, instead of on the server (UTC).
 */
import { deferralLabel, deferralState, localToday } from '../domain/mel';
import type { TrailItem, TrailReady } from './types';

function item<T extends TrailItem>(i: T, today: Date): T {
  if (!i.deferralDue) return i;
  return { ...i, deferralState: deferralState(i.deferralDue, today), deferralLabel: deferralLabel(i.deferralDue, today) };
}

export function localizeTrail(t: TrailReady, now: Date = new Date()): TrailReady {
  const today = localToday(now);
  return {
    ...t,
    group: t.group.map((g) => item(g, today)),
    self: t.self ? item(t.self, today) : t.self,
    tailHistory: t.tailHistory.map((g) => item(g, today)),
    openDeferrals: t.openDeferrals.map((g) => item(g, today)),
  };
}
