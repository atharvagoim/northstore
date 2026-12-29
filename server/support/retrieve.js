// A small keyword search (BM25). It runs in memory, so it needs no embeddings or vector database.
const STOP = new Set('a an and are as at be but by can could do does for from had has have how i if in is it its me my of on or our please so that the their them then there this to was we what which will with would you your'.split(' '));

function stem(w) {
  const s = w.length > 4 ? w.replace(/(ies|ing|ed|es|s|y|e)$/, '') : w.replace(/(s|e)$/, '');
  return s.replace(/([^aeiouls\d])\1$/, '$1'); // shipped -> ship
}
export const words = (text) => (text.toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => !STOP.has(w)).map(stem);

// docs: [{ text, ... }]. Returns the best matches first, leaving out docs that share no words with the query.
export function search(docs, query, limit) {
  const parsed = docs.map((doc) => ({ doc, terms: words(doc.text) }));
  const average = parsed.reduce((n, d) => n + d.terms.length, 0) / (docs.length || 1);
  const wanted = [...new Set(words(query))];
  const rarity = new Map(wanted.map((w) => {
    const n = parsed.filter((d) => d.terms.includes(w)).length;
    return [w, Math.log(1 + (docs.length - n + 0.5) / (n + 0.5))];
  }));
  return parsed.map(({ doc, terms }) => {
    const score = wanted.reduce((sum, w) => {
      const f = terms.filter((t) => t === w).length;
      return sum + (rarity.get(w) * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * terms.length) / average));
    }, 0);
    return { doc, score };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((r) => r.doc);
}
