// Word Cascade — the game itself: screens, rounds, the timer, scoring, the
// combo chain and the hidden bonus word. Pure logic, no drawing, no DOM, so
// it can be played headlessly by the self-test too.
import {
  BONUS_POINTS, GRID, LENGTH_BONUS, LETTER_VALUE, MIN_WORD, ROUND_SECONDS,
  ROUNDS, STEP, comboMultiplier,
} from './config.js';
import { adjacent, cascade, createBoard, wordAt } from './grid.js';
import { makeRng } from './random.js';
import { isWord } from './words.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_ROUND_END = 'roundEnd';
export const SCREEN_OVER = 'over';

/** A fresh game, on the title screen, board already dealt behind it. */
export function createGame(seed) {
  const rng = makeRng(seed);
  const game = {
    seed,
    rng,
    screen: SCREEN_TITLE,
    round: 1,
    score: 0,
    roundScore: 0,
    timeLeft: ROUND_SECONDS,
    best: 0,
    streak: 0,
    combo: 1,
    cells: null,
    bonus: '',
    bonusFound: false,
    bonusPath: [],
    selection: [],
    message: null,
    messageUntil: 0,
    found: [],
    bestWord: null,
    roundBestWord: null,
    roundFound: 0,
    now: 0,
    pops: [],
  };
  dealRound(game);
  return game;
}

/** Deal a new board for the current round and reset its counters. */
export function dealRound(game) {
  const board = createBoard(game.rng, game.now);
  game.cells = board.cells;
  game.bonus = board.bonus;
  game.bonusPath = board.bonusPath;
  game.bonusFound = false;
  game.roundScore = 0;
  game.timeLeft = ROUND_SECONDS;
  game.streak = 0;
  game.combo = 1;
  game.selection = [];
  game.found = [];
  game.roundBestWord = null;
  game.roundFound = 0;
  game.pops = [];
}

/** Start playing from the title screen. */
export function startGame(game) {
  game.screen = SCREEN_PLAY;
  game.score = 0;
  game.round = 1;
  game.bestWord = null;
  dealRound(game);
  say(game, 'Find words — trace touching letters!', 'info');
}

/** The hint the player sees for the round's hidden word. */
export function bonusHint(game) {
  if (game.bonusFound) return `BONUS FOUND: ${game.bonus.toUpperCase()}  +${BONUS_POINTS}`;
  return `BONUS WORD: ${game.bonus.length} letters · starts with ${game.bonus[0].toUpperCase()}`;
}

/** Show a feedback banner for a few seconds. */
export function say(game, text, kind) {
  game.message = { text, kind };
  game.messageUntil = game.now + (kind === 'bonus' ? 4 : 2.2);
}

/** The word the player is tracing right now. */
export function selectionWord(game) {
  return wordAt(game.cells, game.selection);
}

/** Add a cell to the trace, when it touches the last one and is unused. */
export function selectCell(game, r, c) {
  if (game.screen !== SCREEN_PLAY) return false;
  if (r < 0 || r >= GRID || c < 0 || c >= GRID) return false;
  const last = game.selection[game.selection.length - 1];
  if (last && last.r === r && last.c === c) return false;
  if (game.selection.some((p) => p.r === r && p.c === c)) return false;
  if (last && !adjacent(last, { r, c })) return false;
  game.selection.push({ r, c });
  return true;
}

/** Back out of the trace by one cell. */
export function unselectCell(game) {
  game.selection.pop();
}

/** Drop the whole trace. */
export function clearSelection(game) {
  game.selection = [];
}

/** Score a word: letter values, a length bonus, then the combo multiplier. */
export function scoreWord(word, streak) {
  let base = 0;
  for (const ch of word.toUpperCase()) base += LETTER_VALUE[ch] ?? 1;
  base += LENGTH_BONUS[word.length] ?? 0;
  return Math.round(base * comboMultiplier(streak));
}

/** Submit the traced word: score it, cascade the board, or say why not. */
export function submitWord(game) {
  if (game.screen !== SCREEN_PLAY) return false;
  const word = selectionWord(game).toLowerCase();
  clearSelection(game);
  if (word.length < MIN_WORD) {
    if (word.length > 0) {
      game.streak = 0;
      game.combo = 1;
      say(game, `"${word.toUpperCase()}" is too short — words need ${MIN_WORD}+ letters`, 'bad');
    }
    return false;
  }
  if (!isWord(word)) {
    game.streak = 0;
    game.combo = 1;
    say(game, `"${word.toUpperCase()}" is not in the word list — combo lost`, 'bad');
    return false;
  }
  if (game.found.some((f) => f.word === word)) {
    game.streak = 0;
    game.combo = 1;
    say(game, `You already found "${word.toUpperCase()}" — try a new word`, 'bad');
    return false;
  }
  const points = scoreWord(word, game.streak);
  const isBonus = word === game.bonus && !game.bonusFound;
  const total = points + (isBonus ? BONUS_POINTS : 0);
  game.streak += 1;
  game.combo = comboMultiplier(game.streak);
  game.score += total;
  game.roundScore += total;
  game.roundFound += 1;
  const entry = { word, points: total, bonus: isBonus };
  game.found.unshift(entry);
  if (game.found.length > 8) game.found.pop();
  if (!game.bestWord || total > game.bestWord.points) game.bestWord = entry;
  if (!game.roundBestWord || total > game.roundBestWord.points) game.roundBestWord = entry;
  // The selection was just cleared, so rebuild the word's path from the
  // board by walking the word's letters: the cascade needs the tiles to pop.
  const trace = traceWordOnBoard(game, word);
  cascade(game.cells, trace, game.rng, game.now);
  game.pops.push({ at: game.now, word, points: total, path: trace });
  if (isBonus) {
    game.bonusFound = true;
    say(game, `BONUS WORD! "${word.toUpperCase()}"  +${total} points!`, 'bonus');
  } else if (game.streak >= 3) {
    say(game, `"${word.toUpperCase()}"  +${total}  ·  COMBO x${game.combo}!`, 'good');
  } else {
    say(game, `"${word.toUpperCase()}"  +${total} points`, 'good');
  }
  return true;
}

/**
 * Find a path spelling `word` on the current board (the trace the player
 * just made, rebuilt so the cascade knows which tiles to pop). The board
 * still holds the word's tiles: the cascade has not run yet.
 */
export function traceWordOnBoard(game, word) {
  const letters = word.toUpperCase().split('');
  const used = new Set();
  const path = [];
  function dfs(r, c, i) {
    if (game.cells[r][c].letter !== letters[i]) return false;
    const key = r * GRID + c;
    if (used.has(key)) return false;
    used.add(key);
    path.push({ r, c });
    if (i === letters.length - 1) return true;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= GRID || nc < 0 || nc >= GRID) continue;
        if (dfs(nr, nc, i + 1)) return true;
      }
    }
    path.pop();
    used.delete(key);
    return false;
  }
  for (let r = 0; r < GRID; r += 1) {
    for (let c = 0; c < GRID; c += 1) {
      if (dfs(r, c, 0)) return path;
    }
  }
  return [];
}

/** Advance the clock: the timer, the banner expiry, the pop effects. */
export function step(game, dt) {
  game.now += dt;
  if (game.screen === SCREEN_PLAY) {
    game.timeLeft -= dt;
    if (game.timeLeft <= 0) {
      game.timeLeft = 0;
      endRound(game);
    }
  }
  if (game.message && game.now > game.messageUntil) game.message = null;
  game.pops = game.pops.filter((p) => game.now - p.at < 1.2);
}

/** The round ran out of time: show its results. */
export function endRound(game) {
  game.screen = SCREEN_ROUND_END;
  game.selection = [];
}

/** Move on: next round, or the final screen after the last one. */
export function nextRound(game) {
  if (game.round >= ROUNDS) {
    game.screen = SCREEN_OVER;
    return;
  }
  game.round += 1;
  dealRound(game);
  game.screen = SCREEN_PLAY;
  say(game, `Round ${game.round} — find the new bonus word!`, 'info');
}

/** Back to the title screen for a fresh game (mutates in place). */
export function backToTitle(game) {
  const fresh = createGame(game.seed + 1);
  fresh.best = Math.max(game.best, game.score);
  Object.keys(game).forEach((k) => delete game[k]);
  Object.assign(game, fresh);
}

/** One fixed logic step, for the shot stager and the self-test. */
export function fixedStep(game) {
  step(game, STEP);
}
