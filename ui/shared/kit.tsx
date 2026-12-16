/** Shared Squawk Back UI pieces: logo, plates, pills, countdown ring, recurrence strip, count-up. */
import React, { useEffect, useState } from 'react';
import eagleUrl from '../../assets/brand/squawk_eagle_transparent.svg';
import eagleTileUrl from '../../assets/brand/squawk_eagle.svg';
import { fmtShort } from './api';

export const EAGLE_URL = eagleUrl;
const DAY = 86_400_000;

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The logo: transparent on the always-purple home page, on its purple tile in the theme-following panel. */
export function Eagle({ size = 32, className, tile }: { size?: number; className?: string; tile?: boolean }) {
  return <img src={tile ? eagleTileUrl : eagleUrl} width={size} height={size} className={className} alt="" aria-hidden />;
}

/** Tail number styled as a registration plate. */
export function Plate({ tail }: { tail: string }) {
  return <span className="plate">{tail || '—'}</span>;
}

/** Counts a number up from 0 on first render (instant when reduced motion is on). */
export function useCountUp(target: number, ms = 400): number {
  const [v, setV] = useState(() => (reducedMotion() ? target : 0));
  useEffect(() => {
    if (reducedMotion()) return setV(target);
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** MEL category time limits (days) used to fill the countdown ring. Category A is as entered. */
const MEL_DAYS: Record<string, number> = { A: 10, B: 3, C: 10, D: 120 };
export const melWindow = (category?: string) => MEL_DAYS[(category ?? '').trim().slice(-1).toUpperCase()] ?? 10;

/** Countdown ring: gold with time left, shifting to crimson as the due date approaches; full crimson when overdue. */
export function Ring({ days, total, size = 34, i = 0 }: { days: number; total: number; size?: number; i?: number }) {
  const stroke = 3;
  const r = (size - stroke) / 2;
  const full = 2 * Math.PI * r;
  const overdue = days < 0;
  const used = overdue ? 1 : Math.min(1, Math.max(0.06, 1 - days / Math.max(total, 1)));
  const heat = overdue ? 100 : Math.round(Math.min(1, Math.max(0, (used - 0.35) / 0.6)) * 100);
  const color = `color-mix(in oklab, var(--crimson) ${heat}%, var(--gold-400))`;
  return (
    <span className="ring" style={{ width: size, height: size }} title={overdue ? `${-days} days overdue` : `${days} days left`}>
      <svg width={size} height={size} aria-hidden>
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
        <circle
          className="ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={full}
          strokeDashoffset={full * (1 - used)}
          style={{ ['--full' as string]: full, ['--i' as string]: i }}
        />
      </svg>
      <span className="ring-val" style={{ color: overdue ? 'var(--crimson-soft-text, var(--crimson-soft))' : undefined }}>
        {Math.abs(days)}
      </span>
    </span>
  );
}

export function Wrench() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden>
      <path
        fill="currentColor"
        d="M8.4.6a3.1 3.1 0 0 0-3.2 4.1L.9 9a1.2 1.2 0 0 0 1.7 1.7l4.3-4.3A3.1 3.1 0 0 0 11 3.2L9.3 4.9 7.6 4.5 7.2 2.8 8.9 1.1A3 3 0 0 0 8.4.6z"
      />
    </svg>
  );
}

export interface StripEvent {
  at: string;
  fix?: string;
  key?: string;
  now?: boolean;
}

/**
 * Recurrence strip: the last 30 days as a line, each write-up as a dot,
 * the gaps between them labelled ("6d"), and a wrench where a fix was made.
 * Reads as "fixed → came back, fixed → came back".
 */
export function RecurrenceStrip({ events, windowDays = 30, today = new Date() }: { events: StripEvent[]; windowDays?: number; today?: Date }) {
  if (!events.length) return null;
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
  const end = Math.max(today.getTime(), Date.parse(sorted[sorted.length - 1].at));
  const start = Math.min(end - windowDays * DAY, Date.parse(sorted[0].at) - DAY);
  const x = (iso: string) => Math.min(98.5, Math.max(1.5, ((Date.parse(iso) - start) / (end - start)) * 100));
  const xs = sorted.map((e) => x(e.at));
  const label = sorted.map((e) => `${fmtShort(e.at)}${e.fix ? ` · fix: ${e.fix}` : ''}`).join('\n');
  return (
    <div className="strip" role="img" aria-label={`${sorted.length} write-ups in ${Math.round((end - start) / DAY)} days`} title={label}>
      <span className="strip-line" />
      <span className="strip-end strip-end--l">{fmtShort(new Date(start).toISOString())}</span>
      <span className="strip-end strip-end--r">Today</span>
      {sorted.map((e, i) => {
        const next = xs[i + 1];
        const gapDays = i < sorted.length - 1 ? Math.round((Date.parse(sorted[i + 1].at) - Date.parse(e.at)) / DAY) : 0;
        return (
          <React.Fragment key={e.key ?? e.at}>
            <span className={`strip-dot ${e.now ? 'is-now' : ''}`} style={{ left: `${xs[i]}%`, ['--i' as string]: i }} />
            {next !== undefined && next - xs[i] > 6 && (
              <span className="strip-gap" style={{ left: `${(xs[i] + next) / 2}%`, ['--i' as string]: i }}>
                {gapDays}d
              </span>
            )}
            {e.fix && next !== undefined && next - xs[i] > 4 && (
              <span className="strip-fix" style={{ left: `${xs[i] + (next - xs[i]) * 0.3}%`, ['--i' as string]: i }} title={`Fix: ${e.fix}`}>
                <Wrench />
              </span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
