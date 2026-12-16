import { tokenize } from './text';
import { GENERIC_TERMS, GENERIC_WEIGHT } from './vocabulary';

export type Vector = Map<string, number>;

/** Term frequencies for each document (already tokenized). */
function termFrequencies(tokens: string[]): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
  return tf;
}

/**
 * Build TF-IDF vectors for a small corpus.
 * IDF is smoothed (sklearn-style) so it stays positive and stable even
 * for a corpus of two or three write-ups.
 */
export function tfidfVectors(docs: string[][]): Vector[] {
  const n = docs.length;
  const df = new Map<string, number>();
  for (const tokens of docs) {
    for (const t of new Set(tokens)) df.set(t, (df.get(t) ?? 0) + 1);
  }
  return docs.map((tokens) => {
    const tf = termFrequencies(tokens);
    const v: Vector = new Map();
    for (const [term, count] of tf) {
      const idf = Math.log((1 + n) / (1 + (df.get(term) ?? 0))) + 1;
      const classWeight = GENERIC_TERMS.has(term) ? GENERIC_WEIGHT : 1;
      v.set(term, (1 + Math.log(count)) * idf * classWeight);
    }
    return v;
  });
}

export function cosine(a: Vector, b: Vector): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [, w] of a) na += w * w;
  for (const [, w] of b) nb += w * w;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  for (const [term, w] of small) {
    const other = large.get(term);
    if (other !== undefined) dot += w * other;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / Math.sqrt(na * nb);
}

/**
 * Score one write-up against a set of others.
 * `background` lets callers add extra documents (e.g. the rest of the
 * fleet's write-ups) so IDF reflects how common a word really is.
 */
export function scoreAgainst(query: string, candidates: string[], background: string[] = []): number[] {
  const docs = [query, ...candidates, ...background].map(tokenize);
  const vectors = tfidfVectors(docs);
  const q = vectors[0];
  return candidates.map((_, i) => cosine(q, vectors[i + 1]));
}

/** Convenience: similarity of two write-ups on their own. */
export function similarity(a: string, b: string, background: string[] = []): number {
  return scoreAgainst(a, [b], background)[0];
}
