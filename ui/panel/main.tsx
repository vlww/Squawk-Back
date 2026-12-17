import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import { daysUntil, localToday } from '../../src/domain/mel';
import type { FixAttempt } from '../../src/domain/fixes';
import { localizeTrail } from '../../src/shared/localize';
import type { Trail, TrailItem, TrailReady } from '../../src/shared/types';
import { browse, call, CONSENT_TEXT, fmtShort, goHome, needsConsent } from '../shared/api';
import { AskButton } from '../shared/AskButton';
import { Eagle, melWindow, Plate, RecurrenceStrip, Ring, Wrench } from '../shared/kit';
import '../shared/base.css';
import './panel.css';

function App() {
  const [trail, setTrail] = useState<Trail | null>(null);
  useEffect(() => {
    view.theme?.enable?.().catch(() => undefined);
    view
      .getContext()
      .then((ctx: any) => (projectKey = ctx?.extension?.project?.key))
      .catch(() => undefined);
    call<Trail>('getTrail')
      .then((t) => setTrail(t.mode === 'squawk' || t.mode === 'chronic' ? localizeTrail(t) : t))
      .catch((e) => setTrail({ mode: 'error', message: needsConsent(e) ? CONSENT_TEXT : '' }));
  }, []);

  if (!trail) return <Loading />;
  if (trail.mode === 'error') return <Empty text={trail.message || "Couldn't load. Refresh to try again."} />;
  if (trail.mode === 'not-ready') return <Empty text="Not set up yet. An admin can set it up in Jira settings → Apps." />;
  if (trail.mode === 'other') return <Empty text="Squawk Trail works on Tech Log write-ups." />;
  if (trail.mode === 'no-access') return <Empty text="You don't have access to the Tech Log. Ask a Jira admin for Browse projects permission." />;
  return <TrailView t={trail} />;
}

let projectKey: string | undefined;

/** Back to Squawk Back home, inside this project. */
function HomeLink() {
  return (
    <a href="#" className="home-link" onClick={(e) => (e.preventDefault(), goHome(projectKey))}>
      Squawk Back home <span aria-hidden>→</span>
    </a>
  );
}

const link = (key: string, className = 'mono') => (
  <a href="#" className={className} onClick={(e) => (e.preventDefault(), browse(key))}>
    {key}
  </a>
);

/** "Replaced pressure switch", "Reset", "No fault found", or the first clause of the action. */
function fixLabel(f: FixAttempt): string {
  if (f.kind === 'replace' && f.component) return `Replaced ${f.component}`;
  if (f.kind === 'reset') return 'Reset';
  if (f.kind === 'no-fault-found') return 'No fault found';
  const first = f.action.split(/[.;]/)[0].trim();
  if (first.length <= 48) return first;
  return first.slice(0, 48).replace(/\s+\S*$/, '');
}

function TrailView({ t }: { t: TrailReady }) {
  const repeat = t.group.length > 1;
  const prompt =
    t.repeatStatus === 'first'
      ? `What's the recent history of ${t.tail}?`
      : `What's been tried on ${t.tail}'s ATA ${t.ata} ${t.ataTitle ? t.ataTitle.toLowerCase() + ' ' : ''}problem?`;
  const count = t.badge.split('·')[1]?.trim();
  const tried = t.fixes?.fixes ?? [];
  const next = t.fixes?.considerNext[0];

  return (
    <div className="trail">
      <header className="t-head">
        <button type="button" className="t-mark" onClick={() => goHome(projectKey)} title="Squawk Back home" aria-label="Squawk Back home">
          <Eagle size={30} tile />
        </button>
        <div className="t-id">
          {t.repeatStatus === 'chronic' ? (
            <span className="pill pill--chronic">Chronic{count ? ` · ${count}` : ''}</span>
          ) : t.repeatStatus === 'possible' ? (
            <span className="pill pill--gold">Possible repeat</span>
          ) : (
            <span className="pill pill--quiet">No repeats</span>
          )}
          <Plate tail={t.tail} />
          {t.ata && <span className="mono t-ata">ATA {t.ata}</span>}
          {t.ataTitle && <span className="t-sub">{t.ataTitle}</span>}
          {t.chronic && t.mode !== 'chronic' && <span className="t-link">→ {link(t.chronic.key)}</span>}
        </div>
        <AskButton variant="quiet" prompt={prompt} />
      </header>

      {repeat && (
        <section className="sec rise" style={{ ['--i' as string]: 1 }}>
          <RecurrenceStrip events={t.group.map((g) => ({ key: g.key, at: g.reportedAt, fix: g.correctiveAction, now: g.current }))} />
        </section>
      )}

      {repeat && tried.length > 0 && (
        <section className="sec rise" style={{ ['--i' as string]: 2 }}>
          <h3 className="label sec-h">Fixes tried</h3>
          <ul className="fixes">
            {tried.map((f) => (
              <li key={f.key} className={`fix ${f.returnedAfterDays !== undefined ? 'is-failed' : ''}`} title={`${fmtShort(f.date)} · ${f.action}`}>
                <Wrench />
                <span className="fix-t">{fixLabel(f)}</span>
                {f.returnedAfterDays !== undefined ? (
                  <span className="fix-tag mono">back in {f.returnedAfterDays}d</span>
                ) : (
                  <span className="fix-tag fix-tag--hold mono">holding</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {next && (
        <section className="next-card rise" style={{ ['--i' as string]: 3 }}>
          <div className="next-head">
            <span className="label">Consider next</span>
            {t.fixes?.escalate && <span className="pill pill--gold">Engineering review</span>}
          </div>
          <p>{next}</p>
        </section>
      )}

      {repeat ? (
        <section className="sec">
          <h3 className="label sec-h">Trail</h3>
          <Timeline items={t.group} />
        </section>
      ) : (
        <p className="first rise">No repeat on {t.tail} in {t.windowDays} days.</p>
      )}

      {t.openDeferrals.length > 0 && (
        <section className="sec">
          <h3 className="label sec-h">Open deferrals</h3>
          <ul className="rows">
            {t.openDeferrals.map((d, i) => (
              <DeferralRow key={d.key} d={d} i={i} />
            ))}
          </ul>
        </section>
      )}

      {t.tailHistory.length > 0 && (
        <details className="history">
          <summary className="label">Other write-ups · {t.tailHistory.length}</summary>
          <ul className="rows">
            {t.tailHistory.map((d) => (
              <li key={d.key}>
                <span className="mono faint">{fmtShort(d.reportedAt)}</span>
                <span className="mono faint">{d.ata}</span>
                {link(d.key)}
                <span className="grow">{d.summary}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <HomeLink />
    </div>
  );
}

function DeferralRow({ d, i }: { d: TrailItem; i: number }) {
  if (!d.deferralDue) return null;
  const days = daysUntil(d.deferralDue, localToday());
  return (
    <li className="rise" style={{ ['--i' as string]: i }} title={`Due ${d.deferralDue}`}>
      <Ring days={days} total={melWindow(d.deferralCategory)} size={28} i={i} />
      <span className={`label due ${days < 0 ? 'is-over' : days <= 3 ? 'is-soon' : ''}`}>{days < 0 ? 'Overdue' : days === 0 ? 'Due today' : 'Days left'}</span>
      {link(d.key)}
      <span className="grow">{d.summary}</span>
    </li>
  );
}

/** Vertical trail: the line draws itself down and each entry fades in as it arrives. */
function Timeline({ items }: { items: TrailItem[] }) {
  const step = Math.round(Math.min(120, 900 / items.length));
  return (
    <div className="flight" style={{ ['--step' as string]: `${step}ms`, ['--draw' as string]: `${step * items.length}ms` }}>
      <svg className="flight-line" aria-hidden preserveAspectRatio="none" viewBox="0 0 2 100">
        <line x1="1" y1="0" x2="1" y2="100" pathLength={1} />
      </svg>
      <ol>
        {items.map((item, i) => (
          <li key={item.key} className={`entry ${item.current ? 'is-current' : ''}`} style={{ ['--i' as string]: i }}>
            <span className="wp mono" aria-hidden>
              {i + 1}
            </span>
            <div className="entry-body">
              <div className="entry-top">
                <span className="mono date">{fmtShort(item.reportedAt)}</span>
                {item.station && <span className="mono faint">{item.station}</span>}
                {link(item.key)}
                <span className="grow" />
                {item.current ? (
                  <span className="pill pill--quiet">Viewing</span>
                ) : (
                  item.score !== undefined && (
                    <span className="mono score" title="Text similarity to this write-up">
                      {Math.round(item.score * 100)}%
                    </span>
                  )
                )}
                <span className={`status status--${item.statusCategory === 'done' ? 'done' : 'open'}`}>{item.status}</span>
              </div>
              <div className="entry-sum">{item.summary}</div>
              {item.correctiveAction && <div className="entry-fix">{item.correctiveAction}</div>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Loading() {
  return (
    <div className="trail" aria-busy="true" aria-label="Loading">
      <div className="t-head">
        <Eagle size={30} tile />
        <div className="shimmer" style={{ height: 22, width: 220 }} />
      </div>
      <div className="shimmer" style={{ height: 44 }} />
      <div className="shimmer" style={{ height: 120 }} />
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="empty">
      <Eagle size={48} tile />
      <p>{text}</p>
      <HomeLink />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
