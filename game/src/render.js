// Word Cascade — everything the player sees, drawn on one canvas (1280x720).
// No images, no fonts to load: flat shapes, rounded tiles and system fonts,
// so the game renders the same offline anywhere.
import { GRID, LETTER_VALUE, ROUND_SECONDS, ROUNDS } from './config.js';
import {
  SCREEN_OVER, SCREEN_PLAY, SCREEN_ROUND_END, SCREEN_TITLE, bonusHint,
  scoreWord, selectionWord,
} from './game.js';
import { isWord } from './words.js';

export const W = 1280;
export const H = 720;

const TILE = 96;
const GAP = 10;
const GRID_X = 380;
const GRID_Y = 118;
const GRID_W = GRID * TILE + (GRID - 1) * GAP;

const INK = '#1f2a44';
const MUTED = '#6b7280';
const CREAM = '#fbf3df';
const PANEL = '#ffffff';
const PANEL_LINE = '#e5d9b8';
const AMBER = '#f59e0b';
const AMBER_DARK = '#b45309';
const TEAL = '#0d9488';
const RED = '#dc2626';
const GOLD = '#fbbf24';
const FONT = "'Trebuchet MS', 'Segoe UI', Verdana, sans-serif";

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, weight, align) {
  ctx.fillStyle = color;
  ctx.font = `${weight || 400} ${size}px ${FONT}`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function tileRect(r, c) {
  return { x: GRID_X + c * (TILE + GAP), y: GRID_Y + r * (TILE + GAP), w: TILE, h: TILE };
}

/** Which board cell, if any, sits under canvas point (x, y). */
export function tileAt(game, x, y) {
  if (game.screen !== SCREEN_PLAY) return null;
  if (x < GRID_X || y < GRID_Y || x > GRID_X + GRID_W || y > GRID_Y + GRID_W) return null;
  const c = Math.floor((x - GRID_X) / (TILE + GAP));
  const r = Math.floor((y - GRID_Y) / (TILE + GAP));
  if (r < 0 || r >= GRID || c < 0 || c >= GRID) return null;
  const rect = tileRect(r, c);
  if (x > rect.x + TILE || y > rect.y + TILE) return null;
  return { r, c };
}

/** The canvas buttons on the current screen, for hit-testing. */
export function buttonsFor(game) {
  if (game.screen === SCREEN_TITLE) {
    return [{ id: 'play', x: 490, y: 566, w: 300, h: 64 }];
  }
  if (game.screen === SCREEN_PLAY) {
    return [
      { id: 'submit', x: 932, y: 220, w: 150, h: 58 },
      { id: 'clear', x: 1102, y: 220, w: 150, h: 58 },
    ];
  }
  if (game.screen === SCREEN_ROUND_END) {
    return [{ id: 'next', x: 490, y: 548, w: 300, h: 64 }];
  }
  if (game.screen === SCREEN_OVER) {
    return [{ id: 'again', x: 490, y: 566, w: 300, h: 64 }];
  }
  return [];
}

function drawButton(ctx, b, label, sub) {
  rr(ctx, b.x, b.y, b.w, b.h, 14);
  ctx.fillStyle = AMBER;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = AMBER_DARK;
  ctx.stroke();
  text(ctx, label, b.x + b.w / 2, b.y + (sub ? 30 : 40), 24, '#ffffff', 700, 'center');
  if (sub) text(ctx, sub, b.x + b.w / 2, b.y + 48, 13, '#fff7e0', 400, 'center');
}

function drawTile(ctx, game, r, c) {
  const tile = game.cells[r][c];
  const rect = tileRect(r, c);
  const selected = game.selection.some((p) => p.r === r && p.c === c);
  const age = game.now - tile.born;
  const fall = age < 0.35 ? -(1 - age / 0.35) * 80 : 0;
  const alpha = age < 0.35 ? 0.35 + 0.65 * (age / 0.35) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  const y = rect.y + fall;
  rr(ctx, rect.x, y, TILE, TILE, 16);
  ctx.fillStyle = selected ? AMBER : PANEL;
  ctx.fill();
  ctx.lineWidth = selected ? 4 : 2;
  ctx.strokeStyle = selected ? AMBER_DARK : PANEL_LINE;
  ctx.stroke();
  const cx = rect.x + TILE / 2;
  const cy = y + TILE / 2;
  text(ctx, tile.letter, cx, cy + 16, 46, selected ? '#ffffff' : INK, 700, 'center');
  text(ctx, String(LETTER_VALUE[tile.letter] ?? 1), rect.x + TILE - 12, y + TILE - 10, 14, selected ? '#fff7e0' : MUTED, 700, 'right');
  ctx.restore();
}

function drawTrace(ctx, game) {
  if (game.selection.length === 0) return;
  ctx.save();
  ctx.strokeStyle = AMBER_DARK;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  game.selection.forEach((p, i) => {
    const rect = tileRect(p.r, p.c);
    const x = rect.x + TILE / 2;
    const y = rect.y + TILE / 2;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawPops(ctx, game) {
  for (const pop of game.pops) {
    const age = game.now - pop.at;
    if (age < 0 || age > 1.2) continue;
    let x = W / 2;
    let y = GRID_Y + GRID_W / 2;
    if (pop.path && pop.path.length > 0) {
      let sx = 0;
      let sy = 0;
      for (const p of pop.path) {
        const rect = tileRect(p.r, p.c);
        sx += rect.x + TILE / 2;
        sy += rect.y + TILE / 2;
      }
      x = sx / pop.path.length;
      y = sy / pop.path.length;
    }
    ctx.save();
    ctx.globalAlpha = 1 - age / 1.2;
    text(ctx, `+${pop.points}`, x, y - age * 46, 34, TEAL, 800, 'center');
    ctx.restore();
  }
}

function drawTopBar(ctx, game) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, 76);
  text(ctx, 'WORD CASCADE', 28, 49, 30, '#ffffff', 800);
  text(ctx, `ROUND ${game.round}/${ROUNDS}`, 560, 49, 22, GOLD, 700);
  text(ctx, `SCORE  ${game.score}`, 720, 49, 22, '#ffffff', 700);
  const timeW = 160;
  const frac = Math.max(0, game.timeLeft / ROUND_SECONDS);
  const bx = 1000;
  const by = 26;
  rr(ctx, bx, by, timeW, 24, 12);
  ctx.fillStyle = '#37415c';
  ctx.fill();
  rr(ctx, bx, by, timeW * frac, 24, 12);
  ctx.fillStyle = frac > 0.5 ? TEAL : frac > 0.25 ? AMBER : RED;
  ctx.fill();
  const mm = Math.floor(game.timeLeft / 60);
  const ss = Math.floor(game.timeLeft % 60).toString().padStart(2, '0');
  text(ctx, `${mm}:${ss}`, bx + timeW + 10, 45, 20, '#ffffff', 700);
}

function drawPanel(ctx, x, y, w, h, title) {
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PANEL_LINE;
  ctx.stroke();
  if (title) text(ctx, title, x + 16, y + 28, 15, MUTED, 700);
}

function drawLeftColumn(ctx, game) {
  // Bonus word panel.
  drawPanel(ctx, 28, 96, 320, 96, game.bonusFound ? '★ BONUS WORD — FOUND!' : '★ BONUS WORD');
  ctx.fillStyle = game.bonusFound ? '#fef3c7' : PANEL;
  if (game.bonusFound) {
    rr(ctx, 28, 96, 320, 96, 14);
    ctx.fill();
  }
  text(ctx, bonusHint(game), 44, 136, 17, INK, 700);
  text(ctx, game.bonusFound ? 'Nice hunting!' : 'Hidden in this board — find it!', 44, 164, 14, MUTED, 400);
  // Combo panel.
  drawPanel(ctx, 28, 208, 320, 88, 'COMBO');
  text(ctx, `x${game.combo}`, 44, 282, 40, game.streak >= 2 ? AMBER_DARK : INK, 800);
  text(ctx, game.streak >= 2 ? `${game.streak} words in a row!` : 'Chain words without a miss', 130, 258, 14, MUTED, 400);
  text(ctx, game.streak >= 2 ? 'Keep going!' : 'to raise the multiplier.', 130, 278, 14, MUTED, 400);
  // Found words.
  drawPanel(ctx, 28, 312, 320, 326, `WORDS FOUND  (${game.roundFound})`);
  if (game.found.length === 0) {
    text(ctx, 'No words yet — trace', 44, 360, 16, MUTED, 400);
    text(ctx, 'your first word!', 44, 384, 16, MUTED, 400);
  } else {
    game.found.forEach((f, i) => {
      const y = 360 + i * 32;
      text(ctx, f.word.toUpperCase(), 44, y, 19, INK, 700);
      text(ctx, `+${f.points}${f.bonus ? '  ★' : ''}`, 332, y, 17, f.bonus ? AMBER_DARK : TEAL, 700, 'right');
    });
  }
}

function drawRightColumn(ctx, game) {
  const word = selectionWord(game);
  drawPanel(ctx, 932, 96, 320, 110, 'YOUR WORD');
  if (word.length === 0) {
    text(ctx, 'Trace letters on the board…', 948, 152, 16, MUTED, 400);
  } else {
    const ok = word.length >= 3 && isWord(word.toLowerCase());
    const points = ok ? scoreWord(word.toLowerCase(), game.streak) : 0;
    text(ctx, word.toUpperCase(), 948, 160, 30, ok ? TEAL : INK, 800);
    text(ctx, word.length < 3 ? 'Too short — need 3+ letters' : ok ? `Worth ${points} points — release to play it!` : 'Not a word — try another path', 948, 188, 14, ok ? TEAL : MUTED, 400);
  }
  const buttons = buttonsFor(game);
  drawButton(ctx, buttons[0], 'SUBMIT ✓', 'or release the mouse');
  drawButton(ctx, buttons[1], 'CLEAR ✕', 'Esc');
  // How to play, short form.
  drawPanel(ctx, 932, 292, 320, 250, 'HOW TO PLAY');
  const lines = [
    ['1', 'Drag across touching letters'],
    ['2', 'Spell a real word (3+ letters)'],
    ['3', 'Tiles pop — fresh letters rain in'],
    ['4', 'Chain words: combo pays more'],
    ['5', 'Find the BONUS word: +150'],
    ['6', '90 seconds a round, 3 rounds'],
  ];
  lines.forEach(([n, s], i) => {
    const y = 340 + i * 34;
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.arc(950, y - 5, 11, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, n, 950, y - 1, 14, '#ffffff', 800, 'center');
    text(ctx, s, 970, y, 15, INK, 400);
  });
  drawPanel(ctx, 932, 556, 320, 98, 'TIP');
  text(ctx, 'Long words pay twice: letter', 948, 596, 15, INK, 400);
  text(ctx, 'values plus a length bonus.', 948, 618, 15, INK, 400);
  text(ctx, 'Rare letters (J, Q, X, Z) are gold.', 948, 638, 14, MUTED, 400);
}

function drawMessage(ctx, game) {
  if (!game.message) return;
  const colors = { good: TEAL, bad: RED, bonus: AMBER_DARK, info: INK };
  const bg = { good: '#ccfbf1', bad: '#fee2e2', bonus: '#fef3c7', info: '#e0e7ff' };
  const kind = game.message.kind;
  ctx.font = `700 19px ${FONT}`;
  const w = ctx.measureText(game.message.text).width + 48;
  const x = (W - w) / 2;
  const y = 84;
  rr(ctx, x, y, w, 34, 17);
  ctx.fillStyle = bg[kind] || bg.info;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = colors[kind] || colors.info;
  ctx.stroke();
  text(ctx, game.message.text, W / 2, y + 23, 19, colors[kind] || colors.info, 700, 'center');
}

function drawPlay(ctx, game) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, H);
  drawTopBar(ctx, game);
  drawLeftColumn(ctx, game);
  drawRightColumn(ctx, game);
  for (let r = 0; r < GRID; r += 1) {
    for (let c = 0; c < GRID; c += 1) drawTile(ctx, game, r, c);
  }
  drawTrace(ctx, game);
  drawPops(ctx, game);
  drawMessage(ctx, game);
}

function drawTitle(ctx, game) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, H);
  // Decorative falling letters.
  const deco = [
    ['W', 90, 120, -12], ['O', 180, 70, 8], ['R', 1090, 100, 10], ['D', 1160, 170, -8],
    ['C', 120, 560, 6], ['A', 1130, 540, -10], ['S', 210, 620, -6], ['E', 1060, 630, 12],
  ];
  ctx.save();
  for (const [letter, x, y, rot] of deco) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.globalAlpha = 0.16;
    rr(ctx, -34, -34, 68, 68, 12);
    ctx.fillStyle = AMBER;
    ctx.fill();
    ctx.globalAlpha = 0.5;
    text(ctx, letter, 0, 16, 40, AMBER_DARK, 800, 'center');
    ctx.restore();
  }
  ctx.restore();
  text(ctx, 'WORD CASCADE', W / 2, 150, 76, INK, 800, 'center');
  text(ctx, 'Trace words. Pop tiles. Hunt the bonus word.', W / 2, 196, 24, MUTED, 400, 'center');
  // How to play panel.
  drawPanel(ctx, 340, 230, 600, 300, 'HOW TO PLAY');
  const rules = [
    ['1', 'Drag across touching letters to spell a word — 3 letters or more.'],
    ['2', 'A real word scores: its tiles pop and fresh letters rain down.'],
    ['3', 'Chain words without a miss and your COMBO multiplier grows.'],
    ['4', 'Every round hides a BONUS word (6–7 letters). Find it: +150 points!'],
    ['5', '90 seconds a round, 3 rounds. Long words and rare letters pay most.'],
  ];
  rules.forEach(([n, s], i) => {
    const y = 282 + i * 44;
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.arc(372, y - 6, 14, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, n, 372, y - 1, 16, '#ffffff', 800, 'center');
    text(ctx, s, 398, y, 19, INK, 400);
  });
  text(ctx, 'Mouse: drag to trace · Keyboard: type letters, Enter to submit, Esc to clear', W / 2, 556, 15, MUTED, 400, 'center');
  const buttons = buttonsFor(game);
  drawButton(ctx, buttons[0], '▶  PLAY', game.best > 0 ? `Best score: ${game.best}` : 'Your first game — good luck!');
}

function drawRoundEnd(ctx, game) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, H);
  drawTopBar(ctx, game);
  drawPanel(ctx, 340, 130, 600, 380, `ROUND ${game.round} COMPLETE!`);
  text(ctx, `Round score: ${game.roundScore}`, 640, 250, 34, INK, 800, 'center');
  text(ctx, `Total score: ${game.score}`, 640, 296, 24, MUTED, 400, 'center');
  const best = game.roundBestWord;
  text(ctx, best ? `Best word: ${best.word.toUpperCase()}  (+${best.points})` : 'No words found this round', 640, 346, 22, TEAL, 700, 'center');
  text(ctx, `${game.roundFound} words found`, 640, 384, 20, INK, 400, 'center');
  text(ctx, game.bonusFound ? `★ You found the bonus word "${game.bonus.toUpperCase()}"!` : `The bonus word was "${game.bonus.toUpperCase()}" — better luck next round!`, 640, 422, 20, game.bonusFound ? AMBER_DARK : MUTED, 700, 'center');
  const buttons = buttonsFor(game);
  const last = game.round >= ROUNDS;
  drawButton(ctx, buttons[0], last ? 'SEE FINAL SCORE' : `NEXT ROUND  →`, last ? 'Round 3 of 3 done' : `Round ${game.round + 1} of ${ROUNDS} is next`);
}

function drawOver(ctx, game) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'GAME OVER!', W / 2, 150, 64, INK, 800, 'center');
  text(ctx, 'Three rounds of cascading words — here is how you did.', W / 2, 196, 22, MUTED, 400, 'center');
  drawPanel(ctx, 340, 230, 600, 300, 'FINAL SCORE');
  text(ctx, String(game.score), 640, 340, 72, AMBER_DARK, 800, 'center');
  const best = game.bestWord;
  text(ctx, best ? `Best word: ${best.word.toUpperCase()}  (+${best.points})` : 'No words found — give it another go!', 640, 396, 22, TEAL, 700, 'center');
  text(ctx, game.best > 0 && game.score <= game.best ? `Best ever: ${game.best}` : game.score > 0 ? 'A brand-new best — well played!' : '', 640, 434, 20, MUTED, 400, 'center');
  text(ctx, 'Thanks for playing Word Cascade!', 640, 486, 18, MUTED, 400, 'center');
  const buttons = buttonsFor(game);
  drawButton(ctx, buttons[0], '↻  PLAY AGAIN', 'Same rules, a fresh board');
}

/** Draw the current screen. */
export function draw(game, ctx) {
  ctx.clearRect(0, 0, W, H);
  if (game.screen === SCREEN_TITLE) drawTitle(ctx, game);
  else if (game.screen === SCREEN_PLAY) drawPlay(ctx, game);
  else if (game.screen === SCREEN_ROUND_END) drawRoundEnd(ctx, game);
  else if (game.screen === SCREEN_OVER) drawOver(ctx, game);
}
