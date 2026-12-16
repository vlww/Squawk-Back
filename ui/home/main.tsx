import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import { daysUntil, deferralLabel, deferralState, localDay, localToday, type DeferralState } from '../../src/domain/mel';
import type { FleetView } from '../../src/backend/reliability';
import type { Check } from '../../src/backend/checks';
import { call, fmtShort, go } from '../shared/api';
import { AskButton } from '../shared/AskButton';
import { AppMark, EagleHead, Feather, PolyField, Talon, TalonBadge, Wings } from '../shared/brand';
import '../shared/base.css';
import './home.css';

type Ready = Extract<FleetView, { mode: 'ready' }>;
type Tab = 'eye' | 'chronic' | 'deferrals' | 'setup';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'eye', label: 'Eagle Eye' },
  { id: 'chronic', label: 'Chronic Defects' },
  { id: 'deferrals', label: 'Deferrals' },
  { id: 'setup', label: 'Setup' },
];

const jqlHref = (jql: string) => `/issues/?jql=${encodeURIComponent(jql)}`;

function App() {
  const [data, setData] = useState<FleetView | null>(null);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState<Tab>('eye');
  const [adminHref, setAdminHref] = useState<string | null>(null);

  useEffect(() => {
    call<FleetView>('getFleetView').then(setData).catch(() => setError(true));
    view
      .getContext()
      .then((ctx: any) => {
        const m = String(ctx?.localId ?? '').match(/extension\/([0-9a-f-]+)\/([0-9a-f-]+)\//);
        if (m) setAdminHref(`/jira/settings/apps/${m[1]}/${m[2]}`);
      })
      .catch(() => undefined);
  }, []);

  const ready = data?.mode === 'ready' ? data : null;

  return (
    <div className="home">
      <Hero ready={ready} />
      {error ? (
        <Notice title="The fleet view could not load" body="Refresh the page to try again. If it keeps happening, a Jira admin can re-run the setup from the Squawk Back admin page." />
      ) : !data ? (
        <Skeleton />
      ) : ready ? (
        <>
          <Tiles view={ready} />
          <nav className="tabs" role="tablist" aria-label="Squawk Back views">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab ${tab === t.id ? 'is-active' : ''}`} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </nav>
          <main className="panel-area" key={tab}>
            {tab === 'eye' && <EagleEye view={ready} />}
            {tab === 'chronic' && <ChronicList view={ready} />}
            {tab === 'deferrals' && <Deferrals view={ready} />}
            {tab === 'setup' && <Setup adminHref={adminHref} />}
          </main>
          <footer className="foot">
            Updated {fmtShort(ready.updatedAt)} · Decision support only, not a certified maintenance record · Sample data is fictional
          </footer>
        </>
      ) : (
        <>
          <Notice
            title={data.mode === 'not-ready' ? 'Squawk Back is not set up yet' : 'No write-ups yet'}
            body={
              data.mode === 'not-ready'
                ? 'A Jira admin can create the Tech Log and load a fictional sample fleet in one click from the Squawk Back admin page.'
                : `The ${data.projectKey} Tech Log has no write-ups yet. Log a squawk, or load the sample fleet from the admin page.`
            }
            action={adminHref ? { label: 'Open the admin page', onClick: () => go(adminHref) } : undefined}
          />
          <main className="panel-area">
            <Setup adminHref={adminHref} />
          </main>
        </>
      )}
    </div>
  );
}

/* ---------------- hero ---------------- */

function Hero({ ready }: { ready: Ready | null }) {
  return (
    <header className="hero">
      <PolyField className="hero-poly" cols={18} rows={6} />
      <Wings className="hero-wings" />
      <div className="hero-inner">
        <div className="hero-brand">
          <AppMark size={64} />
          <div>
            <h1>Squawk Back</h1>
            <p className="tagline">Catch the defects that keep coming back</p>
          </div>
        </div>
        <div className="hero-side">
          {ready && (
            <span className="chip chip--glass">
              {ready.stats.aircraft} aircraft · {ready.stats.writeUps} write-ups
            </span>
          )}
          <AskButton prompt="Give me a fleet health summary." />
        </div>
      </div>
      <svg className="hero-sweep" viewBox="0 0 1200 80" preserveAspectRatio="none" aria-hidden>
        <path d="M0 80 L0 46 C180 10 360 0 560 20 C760 40 960 70 1200 24 L1200 80 Z" />
        <path className="hero-sweep-line" d="M0 46 C180 10 360 0 560 20 C760 40 960 70 1200 24" />
      </svg>
    </header>
  );
}

/* ---------------- tiles ---------------- */

function useDeferralCounts(view: Ready) {
  return useMemo(() => {
    const today = localToday();
    const days = view.deferrals.map((d) => daysUntil(d.due, today));
    return { overdue: days.filter((d) => d < 0).length, soon: days.filter((d) => d >= 0 && d <= 3).length };
  }, [view]);
}

function Tiles({ view }: { view: Ready }) {
  const s = view.stats;
  const { overdue, soon } = useDeferralCounts(view);
  const f = view.links.deferralField;
  const order = ` ORDER BY ${f} ASC`;
  const tiles = [
    { value: `${s.repeatRate30d}%`, label: '30-day repeat rate', hint: `of ${s.writeUps30d} write-ups matched an earlier one`, href: view.links.repeats, tone: 'gold' },
    { value: String(s.openChronic), label: 'Open chronic defects', hint: 'same fault, same aircraft, again', href: view.links.chronic, tone: 'chronic', icon: <Talon size={26} /> },
    { value: String(overdue), label: 'Deferrals overdue', hint: overdue ? 'past the MEL limit' : 'all within MEL limits', href: jqlHref(`${view.links.deferralBase} AND ${f} < "${localDay(0)}"${order}`), tone: overdue ? 'danger' : 'calm' },
    { value: String(soon), label: 'Due within 3 days', hint: 'MEL deferrals to clear soon', href: jqlHref(`${view.links.deferralBase} AND ${f} >= "${localDay(0)}" AND ${f} <= "${localDay(3)}"${order}`), tone: soon ? 'warn' : 'calm' },
  ];
  return (
    <section className="tiles">
      {tiles.map((t, i) => (
        <button key={t.label} className={`tile tile--${t.tone} rise`} style={{ ['--i' as string]: i }} onClick={() => go(t.href)}>
          <PolyField className="tile-poly" cols={6} rows={3} seed={i + 3} />
          <span className="tile-value">
            {t.icon}
            {t.value}
          </span>
          <span className="tile-label">{t.label}</span>
          <span className="tile-hint">{t.hint}</span>
        </button>
      ))}
    </section>
  );
}

/* ---------------- Eagle Eye heat map ---------------- */

function EagleEye({ view }: { view: Ready }) {
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const title = (ata: string) => {
    const t = view.atas.find((a) => a.ata === ata)?.title;
    return t ? `ATA ${ata} ${t}` : `ATA ${ata}`;
  };
  const shade = (n: number) => (n ? Math.min(4, Math.ceil((n / Math.max(view.max, 4)) * 4)) : 0);
  const show = (e: React.MouseEvent | React.FocusEvent, text: string) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTip({ x: r.left + r.width / 2, y: r.top, text });
  };

  return (
    <section className="card eye">
      <div className="card-head">
        <div>
          <h2>
            <EagleHead size={22} /> Eagle Eye
          </h2>
          <p className="muted">Every aircraft and ATA chapter at a glance. Red cells are open chronic defects. Click any cell to open it.</p>
        </div>
        <div className="legend">
          <span className="lg lg--1" />
          <span className="lg lg--2" />
          <span className="lg lg--3" />
          <span className="lg lg--4" />
          <span className="muted">fewer → more</span>
          <span className="lg lg--chronic" />
          <span className="muted">chronic open</span>
          <span className="lg lg--closed" />
          <span className="muted">chronic closed</span>
        </div>
      </div>
      <div className="grid-scroll">
        <div className="grid" style={{ ['--cols' as string]: view.atas.length }} onMouseLeave={() => setTip(null)}>
          <span className="corner muted">Aircraft</span>
          {view.atas.map((a) => (
            <button
              key={a.ata}
              className={`colhead ${a.openChronic ? 'is-hot' : ''}`}
              onClick={() => go(a.href)}
              onMouseEnter={(e) => show(e, title(a.ata))}
              onFocus={(e) => show(e, title(a.ata))}
            >
              {a.ata}
            </button>
          ))}
          {view.rows.map((r, ri) => (
            <React.Fragment key={r.tail}>
              <button className="rowhead" onClick={() => go(r.href)} onMouseEnter={(e) => show(e, `${r.tail} · ${r.writeUps30d} write-ups in 30 days`)}>
                {r.tail}
              </button>
              {r.cells.map((c, ci) => {
                const text = `${r.tail} · ${title(c.ata)} · ${c.count} write-up${c.count === 1 ? '' : 's'}${c.chronic === 'open' ? ' · open chronic defect' : c.chronic === 'closed' ? ' · chronic closed' : ''}`;
                return (
                  <button
                    key={c.ata}
                    className={`cell cell--${c.chronic === 'none' ? `s${shade(c.count)}` : c.chronic} pop`}
                    style={{ ['--i' as string]: Math.min(ri * 3 + ci, 60) }}
                    disabled={!c.count}
                    aria-label={text}
                    onClick={() => go(c.href)}
                    onMouseEnter={(e) => show(e, text)}
                    onFocus={(e) => show(e, text)}
                  >
                    {c.count || ''}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
      {tip && (
        <div className="tooltip" style={{ left: tip.x, top: tip.y }} role="tooltip">
          {tip.text}
        </div>
      )}
    </section>
  );
}

/* ---------------- Chronic Defects ---------------- */

function ChronicList({ view }: { view: Ready }) {
  const open = view.chronics.filter((c) => c.open);
  const closed = view.chronics.filter((c) => !c.open);
  if (!view.chronics.length) {
    return <Notice title="No chronic defects" body="When the same fault is written up again on the same aircraft, it appears here." />;
  }
  return (
    <section className="stack">
      <div className="cards">
        {open.map((c, i) => (
          <button key={c.key} className="card chronic rise lift" style={{ ['--i' as string]: i }} onClick={() => go(`/browse/${c.key}`)}>
            <div className="row">
              <TalonBadge>Chronic</TalonBadge>
              <b>{c.tail}</b>
              <span className="muted">ATA {c.ata}</span>
              {c.escalate && <span className="badge badge--gold">Engineering review</span>}
              <span className="key">{c.key}</span>
            </div>
            <div className="chronic-title">{c.summary.replace(/^N\w+ · ATA \d+ · /, '')}</div>
            <div className="chronic-stats">
              <span>
                <b>{c.occurrences}</b> write-ups
              </span>
              <span className={c.failedFixes ? 'danger-text' : ''}>
                <b>{c.failedFixes}</b> fixes failed
              </span>
              <span>last {fmtShort(c.lastReported)}</span>
            </div>
            {c.next && (
              <div className="next">
                <Feather size={13} />
                <span>
                  <b>Consider next:</b> {c.next}
                </span>
              </div>
            )}
          </button>
        ))}
      </div>
      {closed.length > 0 && (
        <details className="card closed">
          <summary>{closed.length} closed chronic defects</summary>
          <ul className="plain">
            {closed.map((c) => (
              <li key={c.key}>
                <a href="#" onClick={(e) => (e.preventDefault(), go(`/browse/${c.key}`))}>
                  {c.key}
                </a>{' '}
                {c.summary}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/* ---------------- Deferrals ---------------- */

const stateClass: Record<DeferralState, string> = { overdue: 'danger', 'due-today': 'warn', 'due-soon': 'warn', ok: 'calm' };

function Deferrals({ view }: { view: Ready }) {
  const today = localToday();
  const rows = view.deferrals
    .map((d) => ({ ...d, days: daysUntil(d.due, today), st: deferralState(d.due, today), lbl: deferralLabel(d.due, today) }))
    .sort((a, b) => a.days - b.days);
  if (!rows.length) return <Notice title="No open MEL deferrals" body="Deferred write-ups with a MEL category show here with their due dates." />;
  return (
    <section className="card">
      <table className="table">
        <thead>
          <tr>
            <th>Due</th>
            <th>MEL</th>
            <th>Aircraft</th>
            <th>ATA</th>
            <th>Write-up</th>
            <th>Key</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d, i) => (
            <tr key={d.key} className="rise" style={{ ['--i' as string]: Math.min(i, 20) }} onClick={() => go(`/browse/${d.key}`)}>
              <td>
                <span className={`badge badge--${stateClass[d.st]}`}>{d.lbl}</span>
                <div className="muted small">{d.due}</div>
              </td>
              <td>{d.category}</td>
              <td>
                <b>{d.tail}</b>
              </td>
              <td>{d.ata}</td>
              <td>{d.summary}</td>
              <td className="key">{d.key}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/* ---------------- Setup ---------------- */

function Setup({ adminHref }: { adminHref: string | null }) {
  const [checks, setChecks] = useState<Check[] | null>(null);
  useEffect(() => {
    call<{ checks?: Check[] }>('getStatus')
      .then((s) => setChecks(s.checks ?? []))
      .catch(() => setChecks([]));
  }, []);
  const done = checks?.filter((c) => c.state === 'ok').length ?? 0;
  return (
    <section className="setup">
      <div className="card">
        <div className="card-head">
          <h2>Setup status</h2>
          {checks && <span className="muted">{`${done} of ${checks.length} ready`}</span>}
        </div>
        {!checks ? (
          <p className="muted">Checking…</p>
        ) : (
          <ul className="checks">
            {checks.map((c, i) => (
              <li key={c.id} className={`check check--${c.state} rise`} style={{ ['--i' as string]: i }}>
                <span className="check-dot" aria-hidden>
                  {c.state === 'ok' ? '✓' : c.state === 'waiting' ? '…' : c.state === 'unknown' ? '?' : '○'}
                </span>
                <span>
                  <b>{c.label}</b>
                  <span className="muted small block">{c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="row gap">
          {adminHref && (
            <button className="btn" onClick={() => go(adminHref)}>
              Admin page: load or reset sample data
            </button>
          )}
          <AskButton variant="quiet" prompt="Which aircraft have chronic defects right now?" />
        </div>
      </div>
      <div className="card where">
        <h2>Where to find things</h2>
        <ul className="plain">
          <li><b>Squawk Back home</b>: Apps → Squawk Back (this page)</li>
          <li><b>Squawk Trail</b>: on any Tech Log write-up, the Squawk Trail panel</li>
          <li><b>Repeat status</b>: the Squawk Back section in the work item sidebar</li>
          <li><b>Squawk Box agent</b>: the Ask Squawk Box button, or Ask Rovo → agent menu → Squawk Box</li>
          <li><b>Settings and sample data</b>: Jira settings → Apps → Squawk Back</li>
        </ul>
      </div>
    </section>
  );
}

/* ---------------- states ---------------- */

function Notice({ title, body, action }: { title: string; body: string; action?: { label: string; onClick: () => void } }) {
  return (
    <section className="card notice rise">
      <EagleHead size={44} />
      <div>
        <h2>{title}</h2>
        <p className="muted">{body}</p>
        {action && (
          <button className="btn" onClick={action.onClick}>
            {action.label}
          </button>
        )}
      </div>
    </section>
  );
}

function Skeleton() {
  return (
    <section className="tiles" aria-busy="true" aria-label="Loading">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="tile skeleton" />
      ))}
    </section>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
