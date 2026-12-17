import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import { daysUntil, localDay, localToday } from '../../src/domain/mel';
import type { FleetView } from '../../src/backend/reliability';
import type { Check } from '../../src/backend/checks';
import { call, CONSENT_TEXT, fmtShort, go, needsConsent, techLogHref } from '../shared/api';
import { AskButton } from '../shared/AskButton';
import { Eagle, melWindow, Plate, RecurrenceStrip, Ring, useCountUp } from '../shared/kit';
import { markTourSeen, Tour, tourSeen } from './tour';
import '../shared/base.css';
import './home.css';

type Ready = Extract<FleetView, { mode: 'ready' }>;
type Tab = 'eye' | 'chronic' | 'deferrals' | 'setup';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'eye', label: 'Eagle Eye' },
  { id: 'chronic', label: 'Chronic' },
  { id: 'deferrals', label: 'Deferrals' },
  { id: 'setup', label: 'Setup' },
];

const jqlHref = (jql: string) => `/issues/?jql=${encodeURIComponent(jql)}`;
const stripPrefix = (s: string) => s.replace(/^N\w+ · ATA \d+ · /, '');

function App() {
  const [data, setData] = useState<FleetView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('eye');
  const [adminHref, setAdminHref] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [touring, setTouring] = useState(false);

  useEffect(() => {
    call<FleetView>('getFleetView')
      .then(setData)
      .catch((e) => setError(needsConsent(e) ? CONSENT_TEXT : "Couldn't load the fleet. Refresh to try again."));
    view
      .getContext()
      .then((ctx: any) => {
        const m = String(ctx?.localId ?? '').match(/extension\/([0-9a-f-]+)\/([0-9a-f-]+)\//);
        if (m) setAdminHref(`/jira/settings/apps/${m[1]}/${m[2]}`);
        setAccountId(String(ctx?.accountId ?? ''));
      })
      .catch(() => setAccountId(''));
  }, []);

  const ready = data?.mode === 'ready' ? data : null;
  const projectKey = data && (data.mode === 'ready' || data.mode === 'empty') ? data.projectKey : undefined;
  const openAdmin = adminHref ? { label: 'Open admin', onClick: () => go(adminHref) } : undefined;

  const startTour = () => {
    setTab('eye');
    setTouring(true);
  };
  // First visit with data: show the tour once the heat map has drawn.
  useEffect(() => {
    if (!ready || accountId === null || tourSeen(accountId)) return;
    markTourSeen(accountId);
    const id = setTimeout(startTour, 700);
    return () => clearTimeout(id);
  }, [ready, accountId]);

  return (
    <div className="home">
      <Masthead projectKey={projectKey} onTour={ready ? startTour : undefined} />
      {touring && <Tour onClose={() => setTouring(false)} />}
      {error ? (
        <Empty text={error} />
      ) : !data ? (
        <Skeleton />
      ) : data.mode === 'no-access' ? (
        <Empty text="You don't have access to the Tech Log. Ask a Jira admin for Browse projects permission." />
      ) : ready ? (
        <>
          <Tiles view={ready} />
          <Tabs tab={tab} setTab={setTab} />
          <main className="view" key={tab}>
            {tab === 'eye' && <EagleEye view={ready} />}
            {tab === 'chronic' && <ChronicList view={ready} />}
            {tab === 'deferrals' && <Deferrals view={ready} />}
            {tab === 'setup' && <Setup adminHref={adminHref} />}
          </main>
        </>
      ) : (
        <>
          <Empty text={data.mode === 'not-ready' ? 'Not set up yet.' : 'No write-ups yet.'} action={openAdmin} />
          <main className="view">
            <Setup adminHref={adminHref} />
          </main>
        </>
      )}
    </div>
  );
}

/* ---------------- masthead ---------------- */

function Masthead({ projectKey, onTour }: { projectKey?: string; onTour?: () => void }) {
  return (
    <header className="masthead">
      <svg className="shards" viewBox="0 0 1200 160" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <polygon points="0,0 380,0 140,160 0,160" />
        <polygon points="760,0 1200,0 1200,110" />
        <polygon points="980,160 1200,40 1200,160" />
      </svg>
      <div className="brand">
        <Eagle size={56} />
        <div>
          <h1 className="wordmark">Squawk Back</h1>
          <p className="tagline">Spot repeat aircraft defects, however they&apos;re written.</p>
        </div>
      </div>
      <div className="mast-actions">
        {projectKey && (
          <a className="techlog" href="#" data-tour="techlog" title="All squawks, newest first" onClick={(e) => (e.preventDefault(), go(techLogHref(projectKey)))}>
            Tech Log <span aria-hidden>→</span>
          </a>
        )}
        {onTour && (
          <button type="button" className="help" onClick={onTour} aria-label="Take the tour" title="Tour">
            ?
          </button>
        )}
        <span data-tour="ask">
          <AskButton prompt="Give me a fleet health summary." />
        </span>
      </div>
    </header>
  );
}

/* ---------------- tiles ---------------- */

function Tile({ label, value, suffix, tone, tip, onClick, i }: { label: string; value: number; suffix?: string; tone: string; tip: string; onClick: () => void; i: number }) {
  const n = useCountUp(value);
  return (
    <button className={`tile tile--${tone} rise`} style={{ ['--i' as string]: i }} onClick={onClick} title={tip}>
      <span className="label tile-label">{label}</span>
      <span className="tile-value">
        {n}
        {suffix && <span className="tile-suffix">{suffix}</span>}
      </span>
    </button>
  );
}

function Tiles({ view }: { view: Ready }) {
  const s = view.stats;
  const { overdue, soon } = useMemo(() => {
    const today = localToday();
    const days = view.deferrals.map((d) => daysUntil(d.due, today));
    return { overdue: days.filter((d) => d < 0).length, soon: days.filter((d) => d >= 0 && d <= 3).length };
  }, [view]);
  const f = view.links.deferralField;
  const order = ` ORDER BY ${f} ASC`;
  return (
    <section className="tiles">
      <Tile i={0} label="Repeat rate · 30d" value={s.repeatRate30d} suffix="%" tone="neutral" tip={`${s.repeatRate30d}% of ${s.writeUps30d} write-ups in the last 30 days matched an earlier one`} onClick={() => go(view.links.repeats)} />
      <Tile i={1} label="Open chronic" value={s.openChronic} tone={s.openChronic ? 'crimson' : 'neutral'} tip="Same fault, same aircraft, again" onClick={() => go(view.links.chronic)} />
      <Tile i={2} label="Overdue" value={overdue} tone={overdue ? 'crimson' : 'neutral'} tip="MEL deferrals past their limit" onClick={() => go(jqlHref(`${view.links.deferralBase} AND ${f} < "${localDay(0)}"${order}`))} />
      <Tile i={3} label="Due ≤ 3 days" value={soon} tone={soon ? 'gold' : 'neutral'} tip="MEL deferrals due within 3 days" onClick={() => go(jqlHref(`${view.links.deferralBase} AND ${f} >= "${localDay(0)}" AND ${f} <= "${localDay(3)}"${order}`))} />
    </section>
  );
}

/* ---------------- tabs ---------------- */

function Tabs({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [bar, setBar] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[tab];
      if (el) setBar({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    document.fonts?.ready.then(measure).catch(() => undefined);
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, [tab]);
  return (
    <nav className="tabs" role="tablist" aria-label="Squawk Back views">
      {TABS.map((t) => (
        <button key={t.id} ref={(el) => (refs.current[t.id] = el)} role="tab" aria-selected={tab === t.id} className={`tab label ${tab === t.id ? 'is-active' : ''}`} onClick={() => setTab(t.id)}>
          {t.label}
        </button>
      ))}
      {bar && <span className="tab-bar" style={{ transform: `translateX(${bar.left}px)`, width: bar.width }} />}
    </nav>
  );
}

/* ---------------- Eagle Eye heat map ---------------- */

interface Tip {
  x: number;
  y: number;
  tail: string;
  ata: string;
  title: string;
  count?: number;
  last?: string;
  chronic?: string;
}

function EagleEye({ view }: { view: Ready }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const titleOf = (ata: string) => view.atas.find((a) => a.ata === ata)?.title ?? '';
  const shade = (n: number) => (n ? Math.min(4, Math.ceil((n / Math.max(view.max, 4)) * 4)) : 0);
  const at = (e: React.SyntheticEvent, t: Omit<Tip, 'x' | 'y'>) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTip({ x: r.left + r.width / 2, y: r.top, ...t });
  };
  const sweepEnd = (view.rows.length + view.atas.length) * 14 + 250;
  // The tour spotlights the busiest open chronic cell.
  const hottest = Math.max(0, ...view.rows.flatMap((r) => r.cells.filter((c) => c.chronic === 'open').map((c) => c.count)));
  let tourCell = false;

  return (
    <section className="card eye">
      <div className="card-head">
        <h2 className="label">Aircraft × ATA chapter</h2>
        <div className="legend" aria-label="Legend">
          <span className="sw sw--1" />
          <span className="sw sw--2" />
          <span className="sw sw--3" />
          <span className="sw sw--4" />
          <span className="label legend-t">More</span>
          <span className="sw sw--chronic" />
          <span className="label legend-t">Chronic</span>
        </div>
      </div>
      <div className="grid-scroll">
        <div className="grid" style={{ ['--cols' as string]: view.atas.length, ['--sweep' as string]: `${sweepEnd}ms` }} onMouseLeave={() => setTip(null)}>
          <span className="corner" />
          {view.atas.map((a) => (
            <button key={a.ata} className={`colhead mono ${a.openChronic ? 'is-hot' : ''}`} onClick={() => go(a.href)} onMouseEnter={(e) => at(e, { tail: '', ata: a.ata, title: a.title })}>
              {a.ata}
            </button>
          ))}
          {view.rows.map((r, ri) => (
            <React.Fragment key={r.tail}>
              <button className="rowhead" onClick={() => go(r.href)} onMouseEnter={(e) => at(e, { tail: r.tail, ata: '', title: '', count: r.writeUps30d })}>
                <Plate tail={r.tail} />
              </button>
              {r.cells.map((c, ci) => (
                <button
                  key={c.ata}
                  className={`cell mono ${c.chronic === 'none' ? `s${shade(c.count)}` : `is-${c.chronic}`}`}
                  data-tour={c.chronic === 'open' && c.count === hottest && !tourCell && (tourCell = true) ? 'chronic' : undefined}
                  style={{ ['--d' as string]: ri + ci }}
                  disabled={!c.count}
                  aria-label={`${r.tail} ATA ${c.ata}: ${c.count} write-ups`}
                  onClick={() => go(c.href)}
                  onMouseEnter={(e) => at(e, { tail: r.tail, ata: c.ata, title: titleOf(c.ata), count: c.count, last: c.last, chronic: c.chronic })}
                  onFocus={(e) => at(e, { tail: r.tail, ata: c.ata, title: titleOf(c.ata), count: c.count, last: c.last, chronic: c.chronic })}
                >
                  {c.count || ''}
                </button>
              ))}
            </React.Fragment>
          ))}
          <span className="scan" aria-hidden />
        </div>
      </div>
      {tip && <HeatTip tip={tip} />}
    </section>
  );
}

function HeatTip({ tip }: { tip: Tip }) {
  return (
    <div className="tooltip" style={{ left: tip.x, top: tip.y }} role="tooltip">
      <div className="tt-head">
        {tip.tail && <Plate tail={tip.tail} />}
        {tip.ata && <span className="mono tt-ata">ATA {tip.ata}</span>}
        {tip.chronic === 'open' && <span className="pill pill--chronic">Chronic</span>}
      </div>
      {tip.title && <div className="tt-title">{tip.title}</div>}
      {tip.count !== undefined && (
        <div className="tt-meta mono">
          {tip.count} write-up{tip.count === 1 ? '' : 's'}
          {tip.ata ? '' : ' · 30d'}
          {tip.last ? ` · last ${fmtShort(tip.last)}` : ''}
        </div>
      )}
    </div>
  );
}

/* ---------------- Chronic ---------------- */

function ChronicList({ view }: { view: Ready }) {
  const open = view.chronics.filter((c) => c.open);
  const closed = view.chronics.filter((c) => !c.open);
  if (!view.chronics.length) return <Empty text="No chronic defects." />;
  return (
    <section className="stack">
      {open.map((c, i) => (
        <button key={c.key} className="card chronic rise" style={{ ['--i' as string]: i }} onClick={() => go(`/browse/${c.key}`)}>
          <div className="ch-top">
            <span className="pill pill--chronic">Chronic</span>
            <Plate tail={c.tail} />
            <span className="mono ch-ata">ATA {c.ata}</span>
            <span className="ch-title">{stripPrefix(c.summary)}</span>
            {c.escalate && <span className="pill pill--gold">Engineering review</span>}
            <span className="mono ch-key">{c.key}</span>
          </div>
          <RecurrenceStrip events={c.events} />
          <div className="ch-foot">
            <span className="stat">
              <b className="mono">{c.occurrences}</b>
              <span className="label">Write-ups</span>
            </span>
            <span className={`stat ${c.failedFixes ? 'is-bad' : ''}`}>
              <b className="mono">{c.failedFixes}</b>
              <span className="label">Fixes failed</span>
            </span>
            {c.next && (
              <span className="next" title={c.next}>
                <span className="label">Next</span>
                <span className="next-t">{c.next}</span>
              </span>
            )}
          </div>
        </button>
      ))}
      {closed.length > 0 && (
        <details className="card closed">
          <summary className="label">Closed · {closed.length}</summary>
          <ul>
            {closed.map((c) => (
              <li key={c.key}>
                <a href="#" className="mono" onClick={(e) => (e.preventDefault(), go(`/browse/${c.key}`))}>
                  {c.key}
                </a>
                <Plate tail={c.tail} />
                <span>{stripPrefix(c.summary)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/* ---------------- Deferrals ---------------- */

function Deferrals({ view }: { view: Ready }) {
  const today = localToday();
  const rows = view.deferrals.map((d) => ({ ...d, days: daysUntil(d.due, today) })).sort((a, b) => a.days - b.days);
  if (!rows.length) return <Empty text="No open MEL deferrals." />;
  return (
    <section className="card">
      <table className="table">
        <thead>
          <tr className="label">
            <th className="w-due">Due</th>
            <th className="w-s">MEL</th>
            <th className="w-m">Aircraft</th>
            <th className="w-s">ATA</th>
            <th>Write-up</th>
            <th className="right">Key</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d, i) => (
            <tr key={d.key} className="rise" style={{ ['--i' as string]: Math.min(i, 20) }} onClick={() => go(`/browse/${d.key}`)} title={`Due ${d.due}`}>
              <td>
                <span className="due">
                  <Ring days={d.days} total={melWindow(d.category)} i={Math.min(i, 20)} />
                  <span className={`label due-t ${d.days < 0 ? 'is-over' : d.days <= 3 ? 'is-soon' : ''}`}>
                    {d.days < 0 ? 'Overdue' : d.days === 0 ? 'Due today' : 'Days left'}
                  </span>
                </span>
              </td>
              <td className="mono">{d.category.replace(/^MEL\s*/i, '')}</td>
              <td>
                <Plate tail={d.tail} />
              </td>
              <td className="mono">{d.ata}</td>
              <td className="wu">{d.summary}</td>
              <td className="mono key right">{d.key}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/* ---------------- Setup ---------------- */

const WHERE: Array<[string, string]> = [
  ['Home', 'Tech Log → Squawk Back tab, or Apps'],
  ['Squawk Trail', 'Write-up → Apps → Squawk Trail'],
  ['Repeat status', 'Write-up sidebar → Squawk Back'],
  ['Squawk Box', 'Ask Squawk Box, or Ask Rovo → agents'],
  ['Admin', 'Jira settings → Apps → Squawk Back'],
];

function Setup({ adminHref }: { adminHref: string | null }) {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [noAccess, setNoAccess] = useState(false);
  useEffect(() => {
    call<{ checks?: Check[]; noAccess?: boolean }>('getSetupChecks')
      .then((s) => {
        setNoAccess(!!s.noAccess);
        setChecks(s.checks ?? []);
      })
      .catch(() => setChecks([]));
  }, []);
  const done = checks?.filter((c) => c.state === 'ok').length ?? 0;
  return (
    <>
      <section className="setup">
        <div className="card">
          <div className="card-head">
            <h2 className="label">Status</h2>
            {checks && !noAccess && <span className="mono muted">{`${done}/${checks.length}`}</span>}
          </div>
          {noAccess ? (
            <p className="muted">A Jira admin can see setup status and set Squawk Back up.</p>
          ) : !checks ? (
            <div className="shimmer" style={{ height: 180 }} />
          ) : (
            <ul className="checks">
              {checks.map((c, i) => (
                <li key={c.id} className={`check is-${c.state} rise`} style={{ ['--i' as string]: i }} title={c.detail}>
                  <span className="check-dot" aria-hidden>
                    {c.state === 'ok' ? '✓' : c.state === 'waiting' ? '…' : '!'}
                  </span>
                  <span className="check-l">{c.label}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="row">
            {adminHref && (
              <button className="btn" onClick={() => go(adminHref)}>
                Open admin
              </button>
            )}
            <AskButton variant="quiet" prompt="Which aircraft have chronic defects right now?" />
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <h2 className="label">Where to find it</h2>
          </div>
          <dl className="where">
            {WHERE.map(([k, v]) => (
              <React.Fragment key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </React.Fragment>
            ))}
          </dl>
        </div>
      </section>
      <p className="disclaimer">Decision support only, not a certified maintenance record system. Sample data is fictional.</p>
    </>
  );
}

/* ---------------- states ---------------- */

function Empty({ text, action }: { text: string; action?: { label: string; onClick: () => void } }) {
  return (
    <section className="card empty rise">
      <Eagle size={56} />
      <p>{text}</p>
      {action && (
        <button className="btn" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </section>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <section className="tiles">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="shimmer" style={{ height: 96 }} />
        ))}
      </section>
      <div className="shimmer" style={{ height: 380, marginTop: 'var(--sp-8)' }} />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
