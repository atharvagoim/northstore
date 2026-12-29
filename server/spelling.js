const IGNORE = new Set(['a', 'an', 'and', 'for', 'in', 'men', 'mens', 'of', 'the', 'with']);
const wordsIn = (text) => text.toLowerCase().replace(/['’]/g, '').match(/[a-z0-9]+/g) || [];

// Number of typing slips between two words: a wrong, missing, extra or swapped letter each count as one.
export function slips(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

// Short words must be exact, because one letter often makes a different word. Long words may have two slips.
function closest(word, vocabulary) {
  if (word.length < 4) return null;
  let best = null;
  for (const [candidate, inName] of vocabulary) {
    const whole = slips(word, candidate);
    const start = candidate.length > word.length ? slips(word, candidate.slice(0, word.length)) + 0.5 : Infinity; // still typing
    const score = Math.min(whole, start);
    const allowed = word.length >= 7 && word[0] === candidate[0] ? 2.5 : 1.5;
    if (score > allowed) continue;
    const rank = score + (inName ? 0 : 0.25); // prefer words from product names
    if (!best || rank < best.rank) best = { candidate, rank };
  }
  return best?.candidate || null;
}

// Returns the query with misspelt words replaced by words the shop uses, or null if a word is not close to any.
export function correct(query, products) {
  const vocabulary = new Map();
  for (const p of products) {
    for (const w of wordsIn(`${p.description} ${p.category}`)) if (w.length > 3 && !vocabulary.has(w)) vocabulary.set(w, false);
    for (const w of wordsIn(p.name)) vocabulary.set(w, true);
  }
  const known = [...vocabulary.keys()];
  const words = wordsIn(query).filter((w) => !IGNORE.has(w))
    .map((w) => (known.some((k) => k.startsWith(w)) ? w : closest(w, vocabulary)));
  return words.length && words.every(Boolean) ? words : null;
}

export const hasWords = (p, words) => {
  const text = wordsIn(`${p.name} ${p.description} ${p.category}`).join(' ');
  return words.every((w) => text.includes(w));
};
