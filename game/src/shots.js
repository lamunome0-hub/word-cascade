// Word Cascade — the screenshot scenes and the headless self-test. Each scene
// plays the real rules forward from a fresh game with a fixed seed, steered
// by an autopilot that finds real words on the board, so every frame is what
// a short game really looks like — and the same seed always gives the same
// frame. The self-test plays whole games headlessly (no canvas) and proves
// a game can be won and lost end to end with no errors.
import { ROUND_SECONDS, ROUNDS, STEP } from './config.js';
import { findWords, wordAt } from './grid.js';
import { isCommon, isWord } from './words.js';
import {
  SCREEN_OVER, SCREEN_PLAY, SCREEN_ROUND_END, SCREEN_TITLE, createGame,
  fixedStep, nextRound, selectCell, startGame, step, submitWord,
} from './game.js';

const SHOT_SEED = 7;

/** The longest word the board holds right now (the autopilot's pick): a
 * common word first, so the words a viewer sees traced are recognisable. */
export function bestWordOnBoard(game) {
  const words = findWords(game.cells);
  words.sort((a, b) =>
    (isCommon(b.word) - isCommon(a.word)) || b.word.length - a.word.length || a.word.localeCompare(b.word));
  return words[0] ?? null;
}

/** Trace a word's path cell by cell, then submit it. Returns true on a score. */
export function playWord(game, found) {
  for (const p of found.path) selectCell(game, p.r, p.c);
  return submitWord(game);
}

/** Play words until `seconds` of game time have passed (or the round ends). */
export function autoplay(game, seconds) {
  let played = 0;
  const limit = seconds / STEP;
  for (let i = 0; i < limit; i += 1) {
    if (game.screen !== SCREEN_PLAY) break;
    fixedStep(game);
    played += STEP;
    if (played >= 2) {
      played = 0;
      const found = bestWordOnBoard(game);
      if (found !== null) playWord(game, found);
    }
  }
}

/** Play one whole round to its end (timer runs out), by the autopilot. */
export function playRoundOut(game) {
  let guard = 0;
  while (game.screen === SCREEN_PLAY && guard < ROUND_SECONDS / STEP + 100) {
    fixedStep(game);
    guard += 1;
    if (guard % 120 === 0) {
      const found = bestWordOnBoard(game);
      if (found !== null) playWord(game, found);
    }
  }
}

/**
 * Stage the named scene on a fresh game and return it.
 * 'title': the how-to-play screen. 'play': mid-round, a trace in progress.
 * 'bonus': the moment the bonus word lands. 'end': the final score screen.
 */
export function stageShot(name, seed) {
  const game = createGame(seed ?? SHOT_SEED);
  if (name === 'title' || name !== 'play' && name !== 'bonus' && name !== 'end') {
    game.screen = SCREEN_TITLE;
    return game;
  }
  startGame(game);
  if (name === 'play') {
    autoplay(game, 22);
    // Leave a trace half-drawn, so the frame shows the game being played.
    const found = bestWordOnBoard(game);
    if (found !== null) {
      for (let i = 0; i < Math.min(3, found.path.length); i += 1) {
        selectCell(game, found.path[i].r, found.path[i].c);
      }
    }
    return game;
  }
  if (name === 'bonus') {
    // The bonus moment: play a few seconds first for a lived-in board, then
    // trace the planted bonus word while its path is still intact. The path
    // can be disturbed by earlier cascades, so check it first; if it is
    // gone, start over and take the bonus word at once.
    autoplay(game, 6);
    const intact = game.bonusPath.length > 0
      && wordAt(game.cells, game.bonusPath).toLowerCase() === game.bonus;
    if (!intact || game.bonusFound) {
      const fresh = createGame(seed ?? SHOT_SEED);
      startGame(fresh);
      for (const p of fresh.bonusPath) selectCell(fresh, p.r, p.c);
      submitWord(fresh);
      for (let i = 0; i < 30; i += 1) fixedStep(fresh);
      return fresh;
    }
    for (const p of game.bonusPath) selectCell(game, p.r, p.c);
    submitWord(game);
    // Let the cascade settle so the fresh tiles are in place for the frame.
    for (let i = 0; i < 30; i += 1) fixedStep(game);
    return game;
  }
  // 'end': play all three rounds out, then the final screen.
  for (let round = 1; round <= ROUNDS; round += 1) {
    playRoundOut(game);
    if (game.screen === SCREEN_ROUND_END) nextRound(game);
  }
  return game;
}

/**
 * Headless self-test: plays full games with the autopilot and checks the
 * rules hold — words score, bad words do not, the bonus pays, the cascade
 * refills the board, rounds end on time and the game ends after round 3.
 * Returns a list of failures (empty means pass).
 */
export function selfTest() {
  const failures = [];
  const check = (ok, label) => {
    if (!ok) failures.push(label);
  };
  const game = createGame(11);
  check(game.screen === SCREEN_TITLE, 'starts on the title screen');
  check(game.cells.length === 5 && game.cells[0].length === 5, 'board is 5x5');
  check(game.bonus.length >= 6 && game.bonus.length <= 7, 'bonus word is 6-7 letters');
  check(game.bonusPath.length === game.bonus.length, 'bonus word is planted on a path');
  startGame(game);
  check(game.screen === SCREEN_PLAY, 'play starts');
  check(game.timeLeft === ROUND_SECONDS, 'timer starts at 90s');

  // A real word scores and pops its tiles.
  const first = bestWordOnBoard(game);
  check(first !== null, 'board holds a word');
  const scoreBefore = game.score;
  const ok = playWord(game, first);
  check(ok === true, 'a real word submits');
  check(game.score > scoreBefore, 'a real word adds score');
  check(Number.isFinite(game.score), 'score stays finite');
  check(game.found.length === 1, 'the word is recorded as found');
  check(game.streak === 1, 'streak rises to 1');

  // The same word twice does not score again.
  const again = playWord(game, first);
  check(again === false, 'a repeated word is refused');
  check(game.streak === 0, 'a refused word resets the streak');

  // A nonsense word does not score: find three touching tiles that spell
  // nothing in the dictionary, trace them, and submit.
  const cells = game.cells;
  let junk = null;
  outer: for (let r = 0; r < 5; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1], [-1, 1]]) {
        const p2 = { r: r + dr, c: c + dc };
        if (p2.r < 0 || p2.r >= 5 || p2.c < 0 || p2.c >= 5) continue;
        for (const [dr2, dc2] of [[0, 1], [1, 0], [1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1], [-1, 1]]) {
          const p3 = { r: p2.r + dr2, c: p2.c + dc2 };
          if (p3.r < 0 || p3.r >= 5 || p3.c < 0 || p3.c >= 5) continue;
          if (p3.r === r && p3.c === c) continue;
          const word = (cells[r][c].letter + cells[p2.r][p2.c].letter + cells[p3.r][p3.c].letter).toLowerCase();
          if (!isWord(word) && !game.found.some((f) => f.word === word)) {
            junk = [{ r, c }, p2, p3];
            break outer;
          }
        }
      }
    }
  }
  check(junk !== null, 'a nonsense triple exists on the board');
  if (junk !== null) {
    const scoreBeforeJunk = game.score;
    for (const p of junk) selectCell(game, p.r, p.c);
    const junkOk = submitWord(game);
    check(junkOk === false, 'a nonsense word is refused');
    check(game.score === scoreBeforeJunk, 'score unchanged after a nonsense word');
  }

  // The bonus word pays the bonus.
  const bonusGame = createGame(23);
  startGame(bonusGame);
  const bonusPath = bonusGame.bonusPath;
  check(bonusPath.length === bonusGame.bonus.length, 'bonus path matches the bonus word');
  const bonusBefore = bonusGame.score;
  for (const p of bonusPath) selectCell(bonusGame, p.r, p.c);
  const bonusOk = submitWord(bonusGame);
  check(bonusOk === true, 'the bonus word submits');
  check(bonusGame.bonusFound === true, 'the bonus is marked found');
  check(bonusGame.score - bonusBefore >= 150, 'the bonus pays at least +150');

  // The board stays full after cascades.
  let full = true;
  for (let r = 0; r < 5; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      if (!bonusGame.cells[r][c] || !bonusGame.cells[r][c].letter) full = false;
    }
  }
  check(full, 'the board stays 5x5 after a cascade');

  // A full game ends after three rounds.
  const longGame = createGame(31);
  startGame(longGame);
  for (let round = 1; round <= ROUNDS; round += 1) {
    playRoundOut(longGame);
    check(longGame.screen === SCREEN_ROUND_END, `round ${round} ends on time`);
    nextRound(longGame);
  }
  check(longGame.screen === SCREEN_OVER, 'the game ends after round 3');
  check(Number.isFinite(longGame.score) && longGame.score >= 0, 'final score is a sane number');

  // Determinism: the same seed deals the same board.
  const a = createGame(42);
  const b = createGame(42);
  const same = a.cells.every((row, r) => row.every((t, c) => t.letter === b.cells[r][c].letter));
  check(same, 'the same seed deals the same board');
  check(a.bonus === b.bonus, 'the same seed plants the same bonus word');
  return failures;
}
