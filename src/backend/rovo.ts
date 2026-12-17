/**
 * Rovo actions for the Squawk Box agent. Each returns compact, factual
 * JSON (with work item keys) that the agent turns into a plain-English
 * answer. All data comes from the per-aircraft cache in Forge storage.
 */
import { normalizeAta, normalizeTail } from '../engine';
import { analyzeFixes } from '../domain/fixes';
import { chronicDefects, fleetHealth, openDeferrals, possibleRepeats, squawksFor } from '../domain/fleet';
import { getFleet } from './cache';
import { ATA_TITLES, DISCLAIMER } from './constants';
import { getSetup } from './store';
import { canBrowseProject } from './authz';
import { isNeedsAuth } from './jira';

export const CONSENT_MESSAGE =
  'Squawk Box needs your permission to read Jira as you. Open Squawk Back once (Apps → Squawk Back), click Allow access, then ask again.';

/** Message for a failed action: a clear consent prompt, or the generic fallback. */
function failure(e: unknown, fallback: string) {
  return { error: isNeedsAuth(e) ? CONSENT_MESSAGE : fallback };
}

export const NO_ACCESS_MESSAGE =
  "You don't have access to the Tech Log project, so Squawk Box can't share its data. Ask a Jira admin for Browse projects permission.";

type Inputs = Record<string, unknown>;

/** Forge passes action inputs at the top level of the payload. */
function inputs(payload: any): Inputs {
  return { ...(payload?.payload ?? {}), ...(payload ?? {}) };
}

const day = (iso: string) => iso.slice(0, 10);
const chapter = (ata: string) => (ATA_TITLES[ata] ? `ATA ${ata} ${ATA_TITLES[ata]}` : `ATA ${ata}`);

function tailInput(v: unknown): string | undefined {
  if (typeof v !== 'string' || !v.trim()) return undefined;
  const t = normalizeTail(v.replace(/\s+/g, ''));
  return /^\d{3}SB$/.test(t) ? `N${t}` : t;
}

function ataInput(v: unknown): string | undefined {
  if (v === undefined || v === null || String(v).trim() === '') return undefined;
  const s = String(v);
  if (/\d/.test(s)) return normalizeAta(s);
  // allow chapter names: "hydraulics", "landing gear"
  const lower = s.toLowerCase().replace(/s$/, '');
  const hit = Object.entries(ATA_TITLES).find(([, title]) => title.toLowerCase().includes(lower));
  return hit?.[0];
}

async function fleetOrMessage() {
  const setup = await getSetup();
  if (!setup) return { error: 'Squawk Back is not set up on this site yet. A Jira admin can load the sample fleet from the Squawk Back admin page.' };
  // The cache is read as the app, so first check the person asking can browse the Tech Log.
  if (!(await canBrowseProject(setup.projectId))) return { error: NO_ACCESS_MESSAGE };
  const fleet = await getFleet(setup, 'user');
  if (!fleet.length) return { error: 'The Tech Log has no write-ups yet. A Jira admin can load the sample fleet from the Squawk Back admin page.' };
  return { fleet };
}

export async function findRepeatDefects(payload: any) {
  try {
    const i = inputs(payload);
    const tail = tailInput(i.tailNumber);
    const ata = ataInput(i.ataChapter);
    const r = await fleetOrMessage();
    if ('error' in r) return r;
    const known = r.fleet.map((f) => f.tail);
    if (tail && !known.includes(tail)) return { error: `No write-ups found for ${tail}. Aircraft in the tech log: ${known.join(', ')}.` };
    const chronic = chronicDefects(r.fleet, { tail, ata });
    const possible = possibleRepeats(r.fleet, { tail, ata });
    return {
      scope: tail ? `${tail}${ata ? `, ${chapter(ata)}` : ''}` : ata ? `Whole fleet, ${chapter(ata)}` : 'Whole fleet',
      chronicDefects: chronic.map((c) => ({
        key: c.key,
        aircraft: c.tail,
        ataChapter: chapter(c.ata),
        fault: c.summary.split(' · ').slice(2).join(' · ') || c.summary,
        status: c.open ? 'open' : 'closed',
        writeUps: c.occurrences,
        withinDays: c.spanDays,
        firstReported: day(c.firstReported),
        lastReported: day(c.lastReported),
        writeUpKeys: c.members,
        fixesThatDidNotHold: c.fixes.failedFixes,
        engineeringReviewSuggested: c.fixes.escalate,
      })),
      possibleRepeats: possible.map((p) => ({ key: p.key, aircraft: p.tail, ataChapter: chapter(p.ata), summary: p.summary, matches: p.matches })),
      note: chronic.length || possible.length ? undefined : 'No repeat defects found in this scope.',
      disclaimer: DISCLAIMER,
    };
  } catch (e) {
    console.error('findRepeatDefects failed', String(e));
    return failure(e, 'Could not read the tech log right now. Please try again.');
  }
}

export async function getFixHistory(payload: any) {
  try {
    const i = inputs(payload);
    const tail = tailInput(i.tailNumber);
    const ata = ataInput(i.ataChapter);
    if (!tail) return { error: 'Please give a tail number, for example N403SB.' };
    const r = await fleetOrMessage();
    if ('error' in r) return r;
    let list = squawksFor(r.fleet, tail, ata);
    if (!list.length) {
      return { error: `No write-ups found for ${tail}${ata ? ` in ${chapter(ata)}` : ''}.` };
    }
    // Prefer the chronic group when there is one.
    const chronic = chronicDefects(r.fleet, { tail, ata })[0];
    if (chronic) list = list.filter((s) => chronic.members.includes(s.key));
    const chapterCode = ata ?? chronic?.ata ?? list[0].ata;
    const analysis = analyzeFixes(list, chapterCode);
    return {
      aircraft: tail,
      ataChapter: chapter(chapterCode),
      chronicDefect: chronic ? { key: chronic.key, status: chronic.open ? 'open' : 'closed' } : undefined,
      writeUps: list.map((s, idx) => ({
        key: s.key,
        reported: day(s.reportedAt),
        station: s.station,
        writeUp: s.summary,
        fixTried: s.correctiveAction ?? (s.deferralCategory ? `Deferred ${s.deferralCategory}, due ${s.deferralDue}` : 'No corrective action recorded yet'),
        faultCameBack: idx < list.length - 1 ? `yes, ${analysis.fixes.find((f) => f.key === s.key)?.returnedAfterDays ?? '?'} days later (${list[idx + 1].key})` : 'not yet',
        status: s.status,
      })),
      fixEffectiveness: analysis.patterns.map((p) => p.text),
      considerNext: analysis.considerNext,
      engineeringReviewSuggested: analysis.escalate,
      summary: analysis.headline,
      disclaimer: DISCLAIMER,
    };
  } catch (e) {
    console.error('getFixHistory failed', String(e));
    return failure(e, 'Could not read the fix history right now. Please try again.');
  }
}

export async function deferralsDueSoon(payload: any) {
  try {
    const i = inputs(payload);
    const raw = Number(i.days);
    const days = Number.isFinite(raw) && raw >= 0 ? Math.min(Math.round(raw), 365) : 3;
    const r = await fleetOrMessage();
    if ('error' in r) return r;
    const rows = openDeferrals(r.fleet, days);
    return {
      window: `Due within ${days} days, overdue first`,
      overdue: rows.filter((d) => d.state === 'overdue').length,
      deferrals: rows.map((d) => ({
        key: d.key,
        aircraft: d.tail,
        ataChapter: chapter(d.ata),
        writeUp: d.summary,
        category: d.category,
        dueDate: d.due,
        status: d.label,
      })),
      note: rows.length ? undefined : `No open MEL deferrals due within ${days} days.`,
      disclaimer: DISCLAIMER,
    };
  } catch (e) {
    console.error('deferralsDueSoon failed', String(e));
    return failure(e, 'Could not read deferrals right now. Please try again.');
  }
}

export async function fleetHealthSummary() {
  try {
    const r = await fleetOrMessage();
    if ('error' in r) return r;
    const h = fleetHealth(r.fleet);
    const chronic = chronicDefects(r.fleet).filter((c) => c.open);
    return {
      aircraft: h.aircraft,
      writeUpsLast30Days: h.writeUps30d,
      repeatRateLast30Days: `${h.repeatRate30d}% of write-ups were repeats of an earlier fault`,
      openChronicDefects: h.openChronic,
      overdueDeferrals: h.overdueDeferrals,
      deferralsDueWithin3Days: h.dueSoonDeferrals,
      worstAircraft: h.tails.slice(0, 5).map((t) => ({
        aircraft: t.tail,
        openChronicDefects: t.openChronic,
        overdueDeferrals: t.overdue,
        writeUpsLast30Days: t.writeUps30d,
      })),
      worstAtaChapters: h.chapters.slice(0, 5).map((c) => ({ ataChapter: chapter(c.ata), openChronicDefects: c.openChronic, writeUpsLast30Days: c.writeUps30d })),
      topChronicDefects: chronic.slice(0, 5).map((c) => ({ key: c.key, aircraft: c.tail, fault: c.summary, writeUps: c.occurrences, fixesThatDidNotHold: c.fixes.failedFixes })),
      disclaimer: DISCLAIMER,
    };
  } catch (e) {
    console.error('fleetHealthSummary failed', String(e));
    return failure(e, 'Could not build the fleet summary right now. Please try again.');
  }
}
