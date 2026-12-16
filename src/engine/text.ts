import { ABBREVIATIONS, STOPWORDS, SYNONYMS } from './vocabulary';

/**
 * Turn a free-text write-up into canonical tokens.
 *
 *   "HYD PRESS LO L SYS"            -> hydraulic pressure low left system
 *   "L hyd caution illuminated"     -> left hydraulic alert illuminated
 */
export function tokenize(text: string): string[] {
  const raw = text
    .toLowerCase()
    // keep "u/s" and "a/c" intact, split the rest of "L/R", "HYD/PRESS"
    .replace(/\bu\/s\b/g, ' u/s ')
    .replace(/\ba\/c\b/g, ' a/c ')
    .replace(/(?<![ua])\/|\/(?![sc]\b)/g, ' ')
    // "#2" / "no.2" / "eng2" -> separate number tokens
    .replace(/#/g, ' ')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .split(/[^a-z0-9/]+/)
    .filter(Boolean);

  const out: string[] = [];
  for (const word of raw) {
    const expanded = ABBREVIATIONS[word] ?? word;
    for (const part of expanded.split(' ')) {
      const stemmed = stem(part);
      const canonical = SYNONYMS[part] ?? SYNONYMS[stemmed] ?? stemmed;
      // a canonical form may itself be a phrase ("passenger address")
      for (const piece of canonical.split(' ')) {
        if (!piece || STOPWORDS.has(piece)) continue;
        out.push(piece);
      }
    }
  }
  return out;
}

/** Very light stemming: plurals only. Synonyms handle verb forms. */
function stem(word: string): string {
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us')) {
    return word.slice(0, -1);
  }
  return word;
}
