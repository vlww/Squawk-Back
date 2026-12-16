import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  detectChronicGroups,
  findRepeats,
  similarity,
  tokenize,
  type SquawkRecord,
} from '../src/engine';
import { PLANTED_PATTERNS, SAMPLE_SQUAWKS, reportedAt, squawkText } from '../src/sample/fleet';

const NOW = new Date('2026-12-15T18:00:00Z');
const T = DEFAULT_CONFIG.threshold;

const fleetText = SAMPLE_SQUAWKS.map(squawkText);

function record(id: string, tail: string, ata: string, text: string, daysAgo: number): SquawkRecord {
  return { id, tail, ata, text, reportedAt: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString() };
}

describe('tokenize', () => {
  it('expands aviation shorthand', () => {
    expect(tokenize('HYD PRESS LO L SYS')).toEqual(['hydraulic', 'pressure', 'low', 'left', 'system']);
    expect(tokenize('L/R CB popped')).toEqual(['left', 'right', 'circuit', 'breaker', 'fault']);
    expect(tokenize('WX RADAR INOP')).toEqual(['weather', 'radar', 'inoperative']);
  });

  it('separates numbers from words', () => {
    expect(tokenize('#3 BRK TEMP HI')).toEqual(['3', 'brake', 'temperature', 'high']);
    expect(tokenize('ENG2 bleed')).toEqual(['engine', '2', 'bleed']);
  });

  it('maps different words for the same condition to one term', () => {
    expect(tokenize('caution illuminated')).toEqual(tokenize('light came on'));
    expect(tokenize('not working')).toEqual(tokenize('INOP'));
  });
});

describe('similarity of planted wording variants', () => {
  for (const pattern of PLANTED_PATTERNS) {
    const texts = pattern.squawks.map(squawkText);
    it(`${pattern.group}: every consecutive write-up matches the one before`, () => {
      for (let i = 1; i < texts.length; i++) {
        const score = similarity(texts[i], texts[i - 1], fleetText);
        expect(score, `"${pattern.squawks[i].summary}" vs "${pattern.squawks[i - 1].summary}"`).toBeGreaterThanOrEqual(T);
      }
    });
  }

  it('the three hydraulic phrasings from the brief all match each other', () => {
    const a = 'HYD PRESS LO L SYS';
    const b = 'left hydraulic pressure low light';
    const c = 'L hyd caution illuminated';
    expect(similarity(a, b, fleetText)).toBeGreaterThanOrEqual(T);
    expect(similarity(b, c, fleetText)).toBeGreaterThanOrEqual(T);
    expect(similarity(a, c, fleetText)).toBeGreaterThanOrEqual(T);
  });
});

describe('unrelated defects do not match', () => {
  it('different faults in the same ATA chapter score below threshold', () => {
    const pairs: Array<[string, string]> = [
      ['HYD PRESS LO L SYS', 'Hydraulic fluid seep at right main gear brake line'],
      ['#2 PACK TRIP IN CLIMB', 'Aft cabin too warm, zone temp selector unresponsive'],
      ['#3 BRAKE TEMP HI', 'Nose wheel steering jerky on taxi'],
      ['WX RADAR INOP', 'TCAS fail message on ground'],
      ['AFT LAV LT INOP', 'Left landing light burnt out'],
      ['R WINDSHIELD HEAT INOP', 'Pitot heat fail light FO side'],
    ];
    for (const [a, b] of pairs) {
      expect(similarity(a, b, fleetText), `"${a}" vs "${b}"`).toBeLessThan(T);
    }
  });

  it('no two one-off write-ups in the same ATA chapter match each other', () => {
    const oneOffs = new Map<string, string>();
    for (const s of SAMPLE_SQUAWKS) {
      if (s.plantedGroup || s.decoy) continue;
      oneOffs.set(s.summary, s.ata);
    }
    const entries = [...oneOffs.entries()];
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        if (entries[i][1] !== entries[j][1]) continue;
        const a = SAMPLE_SQUAWKS.find((s) => s.summary === entries[i][0])!;
        const b = SAMPLE_SQUAWKS.find((s) => s.summary === entries[j][0])!;
        expect(similarity(squawkText(a), squawkText(b), fleetText), `"${a.summary}" vs "${b.summary}"`).toBeLessThan(T);
      }
    }
  });
});

describe('findRepeats', () => {
  const hyd = 'HYD PRESS LO L SYS';
  const hydVariant = 'L hyd caution illuminated';

  it('matches the same fault on the same tail and chapter', () => {
    const history = [record('a', 'N403SB', '29', hyd, 10)];
    const matches = findRepeats(record('b', 'N403SB', '29', hydVariant, 0), history);
    expect(matches.map((m) => m.id)).toEqual(['a']);
  });

  it('ignores other tails', () => {
    const history = [record('a', 'N410SB', '29', hyd, 10)];
    expect(findRepeats(record('b', 'N403SB', '29', hydVariant, 0), history)).toEqual([]);
  });

  it('ignores other ATA chapters', () => {
    const history = [record('a', 'N403SB', '32', hyd, 10)];
    expect(findRepeats(record('b', 'N403SB', '29', hydVariant, 0), history)).toEqual([]);
  });

  it('ignores write-ups outside the window', () => {
    const history = [record('a', 'N403SB', '29', hyd, 31)];
    expect(findRepeats(record('b', 'N403SB', '29', hydVariant, 0), history)).toEqual([]);
    const wider = { ...DEFAULT_CONFIG, windowDays: 45 };
    expect(findRepeats(record('b', 'N403SB', '29', hydVariant, 0), history, wider)).toHaveLength(1);
  });

  it('ignores write-ups reported later', () => {
    const history = [record('a', 'N403SB', '29', hyd, 0)];
    expect(findRepeats(record('b', 'N403SB', '29', hydVariant, 5), history)).toEqual([]);
  });

  it('normalizes tail and chapter formatting', () => {
    const history = [record('a', 'n403sb ', '29', hyd, 10)];
    expect(findRepeats(record('b', 'N403SB', 'ATA 29', hydVariant, 0), history)).toHaveLength(1);
  });

  it('respects a stricter threshold', () => {
    const history = [record('a', 'N403SB', '29', hyd, 10)];
    const strict = { ...DEFAULT_CONFIG, threshold: 0.99 };
    expect(findRepeats(record('b', 'N403SB', '29', hydVariant, 0), history, strict)).toEqual([]);
  });
});

describe('sample fleet end to end', () => {
  const records: SquawkRecord[] = SAMPLE_SQUAWKS.map((s) => ({
    id: s.key,
    tail: s.tail,
    ata: s.ata,
    text: squawkText(s),
    reportedAt: reportedAt(s, NOW),
  }));
  const groups = detectChronicGroups(records);

  it('has about 150 write-ups across 10 tails', () => {
    expect(SAMPLE_SQUAWKS.length).toBeGreaterThanOrEqual(140);
    expect(SAMPLE_SQUAWKS.length).toBeLessThanOrEqual(160);
    expect(new Set(SAMPLE_SQUAWKS.map((s) => s.tail)).size).toBe(10);
    expect(new Set(SAMPLE_SQUAWKS.map((s) => s.key)).size).toBe(SAMPLE_SQUAWKS.length);
  });

  it('finds exactly the planted repeat patterns, with all their members', () => {
    const found = groups.map((g) => [...g.members].sort()).sort((a, b) => a[0].localeCompare(b[0]));
    const expected = PLANTED_PATTERNS.map((p) => p.squawks.map((_, i) => `${p.group}-${i + 1}`).sort()).sort((a, b) =>
      a[0].localeCompare(b[0]),
    );
    expect(found).toEqual(expected);
  });

  it('flags none of the decoys', () => {
    const flagged = new Set(groups.flatMap((g) => g.members));
    for (const s of SAMPLE_SQUAWKS.filter((x) => x.decoy)) {
      expect(flagged.has(s.key), `${s.key}: ${s.summary}`).toBe(false);
    }
  });

  it('is deterministic', () => {
    expect(detectChronicGroups(records)).toEqual(groups);
  });
});

describe('chronic title', () => {
  it('prefers plain English over shorthand', async () => {
    const { chronicTitle } = await import('../src/backend/title');
    expect(
      chronicTitle([
        { summary: 'HYD PRESS LO L SYS' },
        { summary: 'Left hydraulic pressure low light' },
        { summary: 'L hyd caution illuminated' },
        { summary: 'L SYS HYD PRESS LO LT ON DURING TAXI' },
      ]),
    ).toBe('Left hydraulic pressure low light');
  });
});

describe('missing tail or chapter', () => {
  it('never matches write-ups without a tail number or ATA chapter', () => {
    const hyd = 'HYD PRESS LO L SYS';
    expect(findRepeats(record('b', '', '29', hyd, 0), [record('a', '', '29', hyd, 5)])).toEqual([]);
    expect(findRepeats(record('b', 'N403SB', '', hyd, 0), [record('a', 'N403SB', '', hyd, 5)])).toEqual([]);
    expect(detectChronicGroups([record('a', '', '', hyd, 5), record('b', '', '', hyd, 0)])).toEqual([]);
  });
});
