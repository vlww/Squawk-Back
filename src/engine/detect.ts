import { scoreAgainst } from './similarity';
import { REFERENCE_CORPUS } from './reference';

/** The parts of a squawk the engine needs. Nothing Jira-specific. */
export interface SquawkRecord {
  id: string;
  tail: string;
  ata: string;
  /** Write-up text to compare: the work item summary. */
  text: string;
  /** When the defect was reported (ISO 8601). */
  reportedAt: string;
}

export interface DetectionConfig {
  /** Cosine similarity (0–1) at or above which two write-ups are the same fault. */
  threshold: number;
  /** Only look back this many days on the same tail. */
  windowDays: number;
  /** A group needs this many write-ups to count as a chronic defect. */
  minOccurrences: number;
}

export const DEFAULT_CONFIG: DetectionConfig = {
  threshold: 0.45,
  windowDays: 30,
  minOccurrences: 2,
};

export interface RepeatMatch {
  id: string;
  score: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function normalizeTail(tail: string): string {
  return tail.trim().toUpperCase();
}

export function normalizeAta(ata: string): string {
  const digits = ata.trim().replace(/\D/g, '').slice(0, 2);
  return digits.padStart(2, '0');
}

/** Earlier squawks on the same tail, same ATA chapter, within the window. */
export function candidatesFor(squawk: SquawkRecord, history: SquawkRecord[], config: DetectionConfig): SquawkRecord[] {
  const tail = normalizeTail(squawk.tail);
  const ata = normalizeAta(squawk.ata);
  const at = Date.parse(squawk.reportedAt);
  // Without a tail number and chapter there is nothing to compare against.
  if (!tail || !squawk.ata.trim() || ata === '00') return [];
  return history.filter((h) => {
    if (h.id === squawk.id) return false;
    if (normalizeTail(h.tail) !== tail || normalizeAta(h.ata) !== ata) return false;
    const age = at - Date.parse(h.reportedAt);
    return age >= 0 && age <= config.windowDays * DAY_MS;
  });
}

/**
 * Find earlier write-ups that describe the same fault as `squawk`.
 * `background` is extra text (e.g. fleet-wide write-ups) used only to
 * weight words by how common they are. A built-in reference corpus is
 * always included so weighting is sensible even on a brand-new site.
 */
export function findRepeats(
  squawk: SquawkRecord,
  history: SquawkRecord[],
  config: DetectionConfig = DEFAULT_CONFIG,
  background: string[] = [],
): RepeatMatch[] {
  const candidates = candidatesFor(squawk, history, config);
  if (candidates.length === 0) return [];
  const scores = scoreAgainst(
    squawk.text,
    candidates.map((c) => c.text),
    [...background, ...REFERENCE_CORPUS],
  );
  return candidates
    .map((c, i) => ({ id: c.id, score: round(scores[i]) }))
    .filter((m) => m.score >= config.threshold)
    .sort((a, b) => b.score - a.score);
}

export interface ChronicGroup {
  tail: string;
  ata: string;
  /** Squawk ids, oldest first. */
  members: string[];
  /** Pairwise links that formed the group. */
  links: Array<{ from: string; to: string; score: number }>;
}

/**
 * Batch detection over a whole fleet history (used by the sample-data
 * loader and for re-scans). Each squawk is compared only with squawks
 * reported before it, exactly as the on-create trigger would have done.
 */
export function detectChronicGroups(squawks: SquawkRecord[], config: DetectionConfig = DEFAULT_CONFIG): ChronicGroup[] {
  const ordered = [...squawks].sort((a, b) => Date.parse(a.reportedAt) - Date.parse(b.reportedAt));
  const background = ordered.map((s) => s.text);
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    parent.set(x, root);
    return root;
  };
  for (const s of ordered) parent.set(s.id, s.id);

  const links: ChronicGroup['links'] = [];
  for (let i = 0; i < ordered.length; i++) {
    const current = ordered[i];
    const matches = findRepeats(current, ordered.slice(0, i), config, background);
    for (const m of matches) {
      links.push({ from: current.id, to: m.id, score: m.score });
      parent.set(find(current.id), find(m.id));
    }
  }

  const groups = new Map<string, string[]>();
  for (const s of ordered) {
    const root = find(s.id);
    const list = groups.get(root) ?? [];
    list.push(s.id);
    groups.set(root, list);
  }

  const byId = new Map(ordered.map((s) => [s.id, s]));
  const result: ChronicGroup[] = [];
  for (const members of groups.values()) {
    if (members.length < config.minOccurrences) continue;
    const first = byId.get(members[0])!;
    const memberSet = new Set(members);
    result.push({
      tail: normalizeTail(first.tail),
      ata: normalizeAta(first.ata),
      members,
      links: links.filter((l) => memberSet.has(l.from)),
    });
  }
  return result;
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
