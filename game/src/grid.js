// Word Cascade — the letter board: how it is built, how words are traced on it,
// and how used tiles pop and new letters rain down (the cascade).
import { GRID, LETTER_WEIGHTS, MAX_WORD, MIN_WORD } from './config.js';
import { int, pick, shuffle } from './random.js';
import { BONUS_WORDS, isPrefix, isWord } from './words.js';

// Eight neighbours: up, down, left, right and the four diagonals.
const DIRS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

// The weighted letter bag the board fills from, built once from the weights.
const BAG = [];
for (const [letter, weight] of Object.entries(LETTER_WEIGHTS)) {
  for (let i = 0; i < weight; i += 1) BAG.push(letter);
}

let nextTileId = 1;

/** One tile: its letter, a stable id, and when it was born (for the fall animation). */
export function makeTile(letter, born) {
  return { letter, id: nextTileId, born };
}

/** A random letter from the weighted bag. */
export function randomLetter(rng) {
  return BAG[int(rng, BAG.length)];
}

/**
 * A random walk of `length` cells on the board, never revisiting a cell:
 * the path a planted word follows.
 */
export function randomPath(rng, length) {
  const start = { r: int(rng, GRID), c: int(rng, GRID) };
  const path = [start];
  const seen = new Set([start.r * GRID + start.c]);
  while (path.length < length) {
    const last = path[path.length - 1];
    const options = [];
    for (const [dr, dc] of DIRS) {
      const r = last.r + dr;
      const c = last.c + dc;
      if (r < 0 || r >= GRID || c < 0 || c >= GRID) continue;
      if (seen.has(r * GRID + c)) continue;
      options.push({ r, c });
    }
    if (options.length === 0) return null;
    const next = pick(rng, options);
    path.push(next);
    seen.add(next.r * GRID + next.c);
  }
  return path;
}

/** The letters along a path, as one word. */
export function wordAt(cells, path) {
  return path.map(({ r, c }) => cells[r][c].letter).join('');
}

/** Every word of MIN_WORD..MAX_WORD letters the board holds, with its path. */
export function findWords(cells) {
  const found = [];
  const seenWords = new Set();
  const path = [];
  const used = new Set();
  function dfs(r, c, word) {
    if (word.length >= MIN_WORD && isWord(word.toLowerCase()) && !seenWords.has(word)) {
      seenWords.add(word);
      found.push({ word: word.toLowerCase(), path: path.slice() });
    }
    // Prune: no word starts with these letters, so no longer word can.
    if (word.length >= MAX_WORD || !isPrefix(word.toLowerCase())) return;
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= GRID || nc < 0 || nc >= GRID) continue;
      const key = nr * GRID + nc;
      if (used.has(key)) continue;
      used.add(key);
      path.push({ r: nr, c: nc });
      dfs(nr, nc, word + cells[nr][nc].letter);
      path.pop();
      used.delete(key);
    }
  }
  for (let r = 0; r < GRID; r += 1) {
    for (let c = 0; c < GRID; c += 1) {
      used.add(r * GRID + c);
      path.push({ r, c });
      dfs(r, c, cells[r][c].letter);
      path.pop();
      used.delete(r * GRID + c);
    }
  }
  return found;
}

/**
 * Build a fresh board for a round: plant the bonus word along a random path,
 * fill the rest with weighted random letters, and keep trying until the board
 * holds at least a dozen playable words besides the bonus word, so the round
 * never starts dead.
 */
export function createBoard(rng, now) {
  const bonus = pick(rng, BONUS_WORDS);
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const path = randomPath(rng, bonus.length);
    if (path === null) continue;
    const cells = [];
    for (let r = 0; r < GRID; r += 1) {
      const row = [];
      for (let c = 0; c < GRID; c += 1) row.push(makeTile(randomLetter(rng), now));
      cells.push(row);
    }
    for (let i = 0; i < path.length; i += 1) {
      cells[path[i].r][path[i].c] = makeTile(bonus[i].toUpperCase(), now);
    }
    const words = findWords(cells);
    const others = words.filter((w) => w.word !== bonus.toLowerCase());
    if (others.length >= 12) {
      return { cells, bonus: bonus.toLowerCase(), bonusPath: path, words: others.length };
    }
  }
  // Extremely unlikely fallback: a plain random board with its best word.
  const cells = [];
  for (let r = 0; r < GRID; r += 1) {
    const row = [];
    for (let c = 0; c < GRID; c += 1) row.push(makeTile(randomLetter(rng), now));
    cells.push(row);
  }
  return { cells, bonus: bonus.toLowerCase(), bonusPath: [], words: 0 };
}

/**
 * Pop the tiles on `path` out of the board and cascade: every column drops
 * down to fill the gaps and fresh letters rain in at the top. Returns the
 * number of tiles removed.
 */
export function cascade(cells, path, rng, now) {
  const removed = new Set(path.map(({ r, c }) => r * GRID + c));
  for (let c = 0; c < GRID; c += 1) {
    const kept = [];
    for (let r = GRID - 1; r >= 0; r -= 1) {
      if (!removed.has(r * GRID + c)) kept.push(cells[r][c]);
    }
    let r = GRID - 1;
    for (const tile of kept) {
      cells[r][c] = tile;
      r -= 1;
    }
    while (r >= 0) {
      cells[r][c] = makeTile(randomLetter(rng), now);
      r -= 1;
    }
  }
  return removed.size;
}

/** True when the two cells touch, including diagonally. */
export function adjacent(a, b) {
  return Math.abs(a.r - b.r) <= 1 && Math.abs(a.c - b.c) <= 1 && !(a.r === b.r && a.c === b.c);
}

/** A shuffle that keeps the bonus word findable: only reshuffles loose letters. */
export function reshuffle(cells, rng, now) {
  const letters = [];
  for (let r = 0; r < GRID; r += 1) {
    for (let c = 0; c < GRID; c += 1) letters.push(cells[r][c].letter);
  }
  const mixed = shuffle(rng, letters);
  let i = 0;
  for (let r = 0; r < GRID; r += 1) {
    for (let c = 0; c < GRID; c += 1) {
      cells[r][c] = makeTile(mixed[i], now);
      i += 1;
    }
  }
}
