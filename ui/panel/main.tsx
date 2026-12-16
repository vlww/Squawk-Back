import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import type { DeferralState } from '../../src/domain/mel';
import { localizeTrail } from '../../src/shared/localize';
import type { Trail, TrailItem, TrailReady } from '../../src/shared/types';
import { browse, call, fmtDate, fmtShort } from '../shared/api';
import { AskButton } from '../shared/AskButton';
import { EagleHead, Feather, PolyField, Talon, TalonBadge } from '../shared/brand';
import '../shared/base.css';
import './panel.css';

function App() {
  const [trail, setTrail] = useState<Trail | null>(null);
  useEffect(() => {
    view.theme?.enable?.().catch(() => undefined);
    call<Trail>('getTrail')
      .then((t) => setTrail(t.mode === 'squawk' || t.mode === 'chronic' ? localizeTrail(t) : t))
      .catch(() => setTrail({ mode: 'error', message: 'Squawk Trail could not load right now. Refresh the page to try again.' }));
  }, []);

  if (!trail) return <Loading />;
  if (trail.mode === 'error') return <Message title="Squawk Trail is unavailable" body={trail.message} />;
  if (trail.mode === 'not-ready')
    return <Message title="Squawk Back is not set up yet" body="A Jira admin can set it up in a minute from Jira settings → Apps → Squawk Back, including one-click sample fleet data." />;
  if (trail.mode === 'other') return <Message title="Not a Tech Log write-up" body="Squawk Trail appears on write-ups in the Tech Log project." />;
  return <TrailView t={trail} />;
}

const DEF_CLASS: Record<DeferralState, string> = { overdue: 'danger', 'due-today': 'warn', 'due-soon': 'warn', ok: 'neutral' };

function Deferral({ item }: { item: TrailItem }) {
  if (!item.deferralLabel || !item.deferralState) return null;
  return (
    <span className={`pill pill--${DEF_CLASS[item.deferralState]}`}>
      {item.deferralCategory ? `${item.deferralCategory} · ` : ''}
      {item.deferralLabel}
    </span>
  );
}

function StatusPill({ item }: { item: Pick<TrailItem, 'status' | 'statusCategory'> }) {
  const c = item.statusCategory === 'done' ? 'done' : item.statusCategory === 'indeterminate' ? 'progress' : 'neutral';
  return <span className={`pill pill--${c}`}>{item.status}</span>;
}

function TrailView({ t }: { t: TrailReady }) {
  const chapter = t.ata ? `ATA ${t.ata}${t.ataTitle ? ` · ${t.ataTitle}` : ''}` : 'No ATA chapter';
  const prompt =
    t.repeatStatus === 'first'
      ? `What's the recent history of ${t.tail}?`
      : `What's been tried on ${t.tail}'s ATA ${t.ata} ${t.ataTitle ? t.ataTitle.toLowerCase() + ' ' : ''}problem?`;
  return (
    <div className="trail">
      <header className="t-head">
        <div className="t-title">
          <span className="t-mark">
            <PolyField className="t-mark-poly" cols={3} rows={3} />
            <EagleHead size={26} />
          </span>
          <div>
            <div className="t-line">
              {t.repeatStatus === 'chronic' ? (
                <TalonBadge>{t.badge}</TalonBadge>
              ) : (
                <span className={`pill pill--${t.repeatStatus === 'possible' ? 'warn' : 'neutral'}`}>{t.badge}</span>
              )}
            </div>
            <div className="t-sub">
              <b>{t.tail}</b> <span className="sub">{chapter}</span>
            </div>
          </div>
        </div>
        <AskButton variant="quiet" prompt={prompt} />
      </header>

      {t.repeatStatus !== 'first' && t.group.length > 1 && (
        <section className={`callout callout--${t.repeatStatus}`}>
          <div className="callout-title">
            {t.repeatStatus === 'chronic' ? <Talon size={16} /> : <Feather size={16} />}
            {t.group.length} write-ups of the same fault in {t.spanDays} days
          </div>
          {t.chronic && t.mode !== 'chronic' && (
            <div>
              Tracked as{' '}
              <a href="#" onClick={(e) => (e.preventDefault(), browse(t.chronic!.key))}>
                {t.chronic.key}
              </a>{' '}
              <span className="sub">{t.chronic.summary.replace(/^N\w+ · ATA \d+ · /, '')}</span>
            </div>
          )}
          {t.fixes && <div className="sub">{t.fixes.headline}</div>}
        </section>
      )}

      {t.fixes && (t.fixes.patterns.length > 0 || t.fixes.considerNext.length > 0) && (
        <section className="insight">
          <div className="insight-head">
            <h3>
              <Feather size={14} /> Fix effectiveness
            </h3>
            {t.fixes.escalate && <span className="pill pill--gold">Engineering review</span>}
          </div>
          {t.fixes.patterns.length > 0 && (
            <ul>
              {t.fixes.patterns.map((p) => (
                <li key={p.text}>{p.text}</li>
              ))}
            </ul>
          )}
          {t.fixes.considerNext.length > 0 && (
            <>
              <h4>Consider next</h4>
              <ol>
                {t.fixes.considerNext.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ol>
            </>
          )}
        </section>
      )}

      {t.group.length > 1 ? (
        <section>
          <h3 className="sec">Repeat trail</h3>
          <ol className="flight">
            {t.group.map((item, i) => (
              <Entry key={item.key} item={item} index={i + 1} last={i === t.group.length - 1} />
            ))}
          </ol>
        </section>
      ) : (
        t.self && (
          <section className="first">
            <Feather size={16} />
            <span>
              No earlier write-up of this fault on <b>{t.tail}</b> in the last {t.windowDays} days. Squawk Back will link any repeat
              automatically.
            </span>
          </section>
        )
      )}

      {t.openDeferrals.length > 0 && (
        <section>
          <h3 className="sec">Open deferrals on {t.tail}</h3>
          <ul className="rows">
            {t.openDeferrals.map((d) => (
              <li key={d.key}>
                <Deferral item={d} />
                <a href="#" onClick={(e) => (e.preventDefault(), browse(d.key))}>
                  {d.key}
                </a>
                <span className="grow">{d.summary}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {t.tailHistory.length > 0 && (
        <details className="history">
          <summary>Other recent write-ups on {t.tail}</summary>
          <ul className="rows">
            {t.tailHistory.map((d) => (
              <li key={d.key}>
                <span className="sub nowrap">{fmtShort(d.reportedAt)}</span>
                <span className="sub nowrap">ATA {d.ata}</span>
                <a href="#" onClick={(e) => (e.preventDefault(), browse(d.key))}>
                  {d.key}
                </a>
                <span className="grow">{d.summary}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="disclaimer">{t.disclaimer}</p>
    </div>
  );
}

function Entry({ item, index, last }: { item: TrailItem; index: number; last: boolean }) {
  return (
    <li className={`entry rise ${item.current ? 'is-current' : ''} ${last ? 'is-last' : ''}`} style={{ ['--i' as string]: index }}>
      <span className="waypoint" aria-hidden>
        {index}
      </span>
      <div className="entry-card">
        <div className="entry-top">
          <b>{fmtDate(item.reportedAt)}</b>
          {item.station && <span className="sub">{item.station}</span>}
          <a href="#" onClick={(e) => (e.preventDefault(), browse(item.key))}>
            {item.key}
          </a>
          {item.current && <span className="pill pill--accent">Viewing</span>}
          <span className="grow" />
          {item.score !== undefined && (
            <span className="pill pill--accent" title="Text similarity to the write-up you are viewing, after expanding abbreviations">
              {Math.round(item.score * 100)}% match
            </span>
          )}
          <StatusPill item={item} />
        </div>
        <div className="entry-summary">{item.summary}</div>
        {item.correctiveAction ? (
          <div className="sub">Fix tried: {item.correctiveAction}</div>
        ) : item.deferralLabel ? (
          <div className="sub">
            Deferred <Deferral item={item} />
          </div>
        ) : (
          <div className="sub faint">No corrective action yet</div>
        )}
      </div>
    </li>
  );
}

function Loading() {
  return (
    <div className="trail">
      <div className="t-title">
        <span className="t-mark">
          <EagleHead size={26} />
        </span>
        <span className="sub">Reading this aircraft's history…</span>
      </div>
      <div className="skel" />
      <div className="skel short" />
    </div>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="trail message">
      <span className="t-mark">
        <EagleHead size={26} />
      </span>
      <div>
        <b>{title}</b>
        <p className="sub">{body}</p>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
