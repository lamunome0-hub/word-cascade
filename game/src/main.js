// Word Cascade — boot. Serves the canvas, wires input, and runs the loop.
// With ?shot=title|play|bonus|end the game stages that scene once and draws
// a single frozen frame (how the screenshots are taken); without it, it
// plays live with requestAnimationFrame.
import { W, H, draw } from './render.js';
import { createGame, step } from './game.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') ?? 7) || 7;

let game;
if (shot !== null) {
  game = stageShot(shot, seed);
  draw(game, ctx);
} else {
  game = createGame(Date.now() % 2147483647);
  attachInput(canvas, game);
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    step(game, dt);
    draw(game, ctx);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
