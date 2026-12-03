// Word Cascade — mouse, touch and keyboard. Tracing is pointer-based: press
// a tile, drag across touching tiles, release to submit. Keyboard players
// type letters (each must touch the last traced tile), Enter submits,
// Backspace clears. Buttons are canvas-drawn; this module hit-tests them.
import {
  SCREEN_OVER, SCREEN_PLAY, SCREEN_ROUND_END, SCREEN_TITLE, backToTitle,
  clearSelection, nextRound, selectCell, startGame, submitWord, unselectCell,
} from './game.js';
import { badSound, enableAudio, popSound, tickSound } from './audio.js';
import { buttonsFor, tileAt } from './render.js';

export function attachInput(canvas, game) {
  let tracing = false;

  function wake() {
    enableAudio();
  }

  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function playWordFeedback(ok) {
    if (ok) popSound();
    else badSound();
  }

  function clickButton(pos) {
    const buttons = buttonsFor(game);
    for (const button of buttons) {
      if (pos.x >= button.x && pos.x <= button.x + button.w && pos.y >= button.y && pos.y <= button.y + button.h) {
        return button.id;
      }
    }
    return null;
  }

  canvas.addEventListener('pointerdown', (event) => {
    wake();
    const pos = pointerPos(event);
    const button = clickButton(pos);
    if (button !== null) {
      handleButton(game, button);
      return;
    }
    if (game.screen !== SCREEN_PLAY) return;
    const cell = tileAt(game, pos.x, pos.y);
    if (cell === null) return;
    tracing = true;
    clearSelection(game);
    if (selectCell(game, cell.r, cell.c)) tickSound();
    event.preventDefault();
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!tracing || game.screen !== SCREEN_PLAY) return;
    const pos = pointerPos(event);
    const cell = tileAt(game, pos.x, pos.y);
    if (cell === null) return;
    const before = game.selection.length;
    if (selectCell(game, cell.r, cell.c) && game.selection.length > before) tickSound();
  });

  canvas.addEventListener('pointerup', () => {
    if (!tracing) return;
    tracing = false;
    if (game.screen !== SCREEN_PLAY) return;
    if (game.selection.length > 0) {
      const ok = submitWord(game);
      playWordFeedback(ok);
    }
  });

  canvas.addEventListener('pointercancel', () => {
    tracing = false;
  });

  window.addEventListener('keydown', (event) => {
    wake();
    if (event.key === 'Enter') {
      if (game.screen === SCREEN_TITLE) startGame(game);
      else if (game.screen === SCREEN_ROUND_END) nextRound(game);
      else if (game.screen === SCREEN_OVER) { /* play again is a click */ }
      else if (game.selection.length > 0) playWordFeedback(submitWord(game));
      return;
    }
    if (game.screen !== SCREEN_PLAY) return;
    if (event.key === 'Escape' || event.key === 'Backspace') {
      if (event.key === 'Backspace') unselectCell(game);
      else clearSelection(game);
      return;
    }
    if (/^[a-zA-Z]$/.test(event.key)) {
      const letter = event.key.toUpperCase();
      const last = game.selection[game.selection.length - 1];
      const cells = game.cells;
      for (let r = 0; r < cells.length; r += 1) {
        for (let c = 0; c < cells[r].length; c += 1) {
          if (cells[r][c].letter !== letter) continue;
          if (game.selection.some((p) => p.r === r && p.c === c)) continue;
          if (last && Math.abs(last.r - r) > 1) continue;
          if (last && Math.abs(last.c - c) > 1) continue;
          if (last && last.r === r && last.c === c) continue;
          if (selectCell(game, r, c)) tickSound();
          return;
        }
      }
    }
  });
}

/** What a canvas button does. */
export function handleButton(game, id) {
  if (id === 'play') startGame(game);
  else if (id === 'next') nextRound(game);
  else if (id === 'again') {
    backToTitle(game);
    startGame(game);
  } else if (id === 'submit') {
    if (game.selection.length > 0) {
      const ok = submitWord(game);
      if (ok) popSound();
      else badSound();
    }
  } else if (id === 'clear') {
    clearSelection(game);
  }
}
