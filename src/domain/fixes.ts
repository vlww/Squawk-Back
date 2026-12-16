/**
 * Fix effectiveness: what maintenance tried on a repeat defect, whether
 * the fault came back, and a rule-based suggestion for what to try next.
 *
 * Decision support only. Suggestions point to troubleshooting directions
 * that reliability engineers commonly take; the approved fault isolation
 * manual (FIM/TSM) and the operator's engineering always govern.
 */

export type FixKind = 'no-fault-found' | 'reset' | 'replace' | 'adjust' | 'service' | 'inspect' | 'other';

export interface Occurrence {
  key: string;
  reportedAt: string;
  summary: string;
  correctiveAction?: string;
  /** Jira status category: 'done' when closed. */
  statusCategory?: string;
}

export interface FixAttempt {
  key: string;
  date: string;
  action: string;
  kind: FixKind;
  /** Normalized part name for replacements, e.g. "pressure switch". */
  component?: string;
  /** Days until the same fault was written up again; undefined if it has not come back. */
  returnedAfterDays?: number;
}

export interface FixPattern {
  kind: 'same-part-replaced' | 'repeated-resets' | 'parts-swapping' | 'holding' | 'no-fix-recorded';
  text: string;
}

export interface FixAnalysis {
  occurrences: number;
  spanDays: number;
  fixes: FixAttempt[];
  /** Fixes after which the fault came back. */
  failedFixes: number;
  patterns: FixPattern[];
  considerNext: string[];
  escalate: boolean;
  /** Short line for badges: "3 fixes failed". */
  headline: string;
}

const DAY = 86_400_000;

const KIND_RULES: Array<[FixKind, RegExp]> = [
  ['no-fault-found', /\b(could not duplicate|cnd|no fault found|nff|unable to duplicate|ops? check(ed)? (on ground )?(run )?normal|operates normally)\b/],
  ['replace', /\b(replaced|replace|r&r|r\/r|changed|installed new|swapped)\b/],
  ['reset', /\b(reset|cycled|recycled|re-?set)\b/],
  ['service', /\b(serviced|refilled|topped|added|replenished|drained)\b/],
  ['adjust', /\b(cleaned|secured|adjusted|rigged|re-?rigged|lubricated|tightened|reseated|re-?seated|re-?latched|torqued|re-?terminated)\b/],
  ['inspect', /\b(inspected|checked|examined|borescoped)\b/],
];

const QUALIFIERS = new Set([
  'l', 'r', 'left', 'right', 'lh', 'rh', 'fwd', 'aft', 'forward', 'center', 'ctr', 'no', 'no.', 'nr', 'number',
  'the', 'a', 'an', 'new', 'system', 'sys', 'hyd', 'hydraulic', 'engine', 'eng', '1', '2', '3', '4', '#1', '#2', '#3', '#4',
  'side', 'main', 'unit', 'assy', 'assembly',
]);

export function classifyFix(action: string): FixKind {
  const a = action.toLowerCase();
  for (const [kind, re] of KIND_RULES) if (re.test(a)) return kind;
  return 'other';
}

/** "Replaced L system pressure transducer. Ops check good." -> "pressure transducer" */
export function replacedComponent(action: string): string | undefined {
  const m = action.toLowerCase().match(/\b(?:replaced|replace|r&r|r\/r|changed|installed new|swapped)\s+([^.;,]+?)(?:\s+(?:and|with|per|iaw|ops?|leak)\b|[.;,]|$)/);
  if (!m) return undefined;
  const words = m[1]
    .replace(/[()]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !QUALIFIERS.has(w));
  if (!words.length) return undefined;
  return words.slice(-3).join(' ');
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** Upstream troubleshooting directions by ATA chapter. */
const ATA_HINTS: Record<string, string> = {
  '21': 'Look upstream of the pack: ram air inlet/exit door actuation, pack temperature control and bleed supply pressure.',
  '23': 'Trace the audio path: PA amplifier inputs, the attendant panel and handset wiring/connectors between them.',
  '24': 'Check the generator control unit, feeder and current transformer wiring before another LRU swap.',
  '26': 'Check detector wiring, connectors and the detection control unit rather than the detector alone.',
  '27': 'Check rigging, the position transmitter and wiring to the flight control computer.',
  '28': 'Check fuel probe wiring/harness connectors and the fuel quantity processor.',
  '29': 'Look upstream of the indication: engine-driven pump output and case drain filter, reservoir pressurization and fluid quantity, and wiring/connectors to the pressure switch.',
  '30': 'Check the heat controller inputs: windshield temperature sensors, terminal block and power feed wiring.',
  '31': 'Check data bus wiring and the source LRU, not only the recorder or display.',
  '32': 'For brake temperature, check the brake temperature monitoring unit, sensor wiring and antiskid/brake valve operation (dragging brake).',
  '33': 'Check power supply, ballast and connector condition on the circuit, not only the lamp.',
  '34': 'Check antenna, waveguide/coax and the transceiver mounting connector; review BITE fault history.',
  '35': 'Check the bottle valve, regulator and pressure transducer wiring; leak check the distribution line.',
  '36': 'Check the bleed monitoring computer inputs, precooler and pressure regulating valve sense lines for leaks.',
  '49': 'Review APU start logic faults in BITE; check ignition exciter and fuel control.',
  '73': 'Check fuel flow transmitter wiring and the engine control (FADEC) fault history.',
  '79': 'Check oil pressure transmitter wiring and filter bypass history; consider oil sampling.',
};

/**
 * Analyse the fixes tried across a repeat group. `occurrences` may be in
 * any order; `ata` adds chapter-specific troubleshooting directions.
 */
export function analyzeFixes(occurrences: Occurrence[], ata?: string, today: Date = new Date()): FixAnalysis {
  const ordered = [...occurrences].sort((a, b) => Date.parse(a.reportedAt) - Date.parse(b.reportedAt));
  const n = ordered.length;
  const spanDays = n > 1 ? Math.round((Date.parse(ordered[n - 1].reportedAt) - Date.parse(ordered[0].reportedAt)) / DAY) : 0;

  const fixes: FixAttempt[] = [];
  ordered.forEach((o, i) => {
    if (!o.correctiveAction) return;
    const kind = classifyFix(o.correctiveAction);
    const next = ordered[i + 1];
    fixes.push({
      key: o.key,
      date: o.reportedAt,
      action: o.correctiveAction,
      kind,
      component: kind === 'replace' ? replacedComponent(o.correctiveAction) : undefined,
      returnedAfterDays: next ? Math.max(0, Math.round((Date.parse(next.reportedAt) - Date.parse(o.reportedAt)) / DAY)) : undefined,
    });
  });

  const failed = fixes.filter((f) => f.returnedAfterDays !== undefined);
  const patterns: FixPattern[] = [];
  const considerNext: string[] = [];

  // Same part replaced more than once, and the fault still came back.
  const byComponent = new Map<string, FixAttempt[]>();
  for (const f of failed) {
    if (f.kind !== 'replace' || !f.component) continue;
    byComponent.set(f.component, [...(byComponent.get(f.component) ?? []), f]);
  }
  for (const [component, list] of byComponent) {
    if (list.length < 2) continue;
    const worst = Math.max(...list.map((f) => f.returnedAfterDays!));
    patterns.push({
      kind: 'same-part-replaced',
      text: `${capitalize(component)} replaced ${list.length}× (${list.map((f) => fmt(f.date)).join(', ')}): the fault returned within ${plural(worst, 'day')} each time.`,
    });
    considerNext.push(
      `Replacing the ${component} again is unlikely to cure it. Treat the ${component} as a symptom and troubleshoot the upstream system per the FIM.`,
    );
  }

  // Resets / no-fault-found sign-offs that did not hold.
  const soft = failed.filter((f) => f.kind === 'reset' || f.kind === 'no-fault-found');
  if (soft.length >= 2) {
    patterns.push({
      kind: 'repeated-resets',
      text: `${plural(soft.length, 'reset or no-fault-found sign-off')} without a part change, and the fault kept coming back.`,
    });
    considerNext.push(
      'Treat it as an intermittent fault: pull BITE/fault history, check connectors and wiring for chafing or corrosion, and do not release on a reset alone.',
    );
  }

  // Different parts swapped with the fault still returning.
  const replacedParts = new Set(failed.filter((f) => f.kind === 'replace' && f.component).map((f) => f.component!));
  if (replacedParts.size >= 2 && failed.length >= 2) {
    patterns.push({
      kind: 'parts-swapping',
      text: `${plural(replacedParts.size, 'different part')} replaced (${[...replacedParts].join(', ')}) and the fault is still returning: the root cause has not been isolated.`,
    });
    considerNext.push('Send the removed parts for shop teardown and compare findings; "no fault found" in the shop points back to wiring or the source system.');
  }

  const last = ordered[n - 1];
  const lastFix = fixes[fixes.length - 1];
  const open = last && last.statusCategory !== 'done';
  if (!fixes.length) {
    patterns.push({ kind: 'no-fix-recorded', text: 'No corrective action has been recorded on any of these write-ups yet.' });
  } else if (!open && lastFix && lastFix.key === last.key) {
    const holding = Math.max(0, Math.round((today.getTime() - Date.parse(lastFix.date)) / DAY));
    patterns.push({
      kind: 'holding',
      text: `No repeat in the ${plural(holding, 'day')} since the last fix (${lastFix.action.replace(/\.$/, '')}). Keep monitoring through the look-back window.`,
    });
  }

  if (ata && ATA_HINTS[ata] && (considerNext.length > 0 || (open && failed.length > 0))) {
    considerNext.push(ATA_HINTS[ata]);
  }

  // Escalate when fixes keep failing, the same part keeps being swapped,
  // or the fault has been written up four or more times.
  const escalate = failed.length >= 3 || patterns.some((p) => p.kind === 'same-part-replaced') || n >= 4;
  if (escalate) {
    considerNext.push(
      `Raise to engineering/reliability for a root-cause review: ${plural(n, 'write-up')} in ${plural(Math.max(spanDays, 1), 'day')}${failed.length ? `, ${plural(failed.length, 'fix', 'fixes')} that did not hold` : ''}.`,
    );
  }

  const headline =
    failed.length > 0
      ? `${plural(n, 'write-up')} · ${plural(failed.length, 'fix', 'fixes')} failed`
      : `${plural(n, 'write-up')} · ${fixes.length ? 'no failed fixes yet' : 'no fix recorded'}`;

  return { occurrences: n, spanDays, fixes, failedFixes: failed.length, patterns, considerNext, escalate, headline };
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
