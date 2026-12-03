// Word Cascade — a tiny seeded random generator (mulberry32), so a shot or a
// test with the same seed always builds the same board.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random integer in [0, n). */
export function int(rng, n) {
  return Math.floor(rng() * n);
}

/** Pick one element of an array. */
export function pick(rng, array) {
  return array[int(rng, array.length)];
}

/** A fresh shuffled copy of an array. */
export function shuffle(rng, array) {
  const copy = array.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = int(rng, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}
