// Word Cascade — tuning constants. One place for every number the game plays by.
export const GRID = 5; // the board is GRID x GRID
export const ROUND_SECONDS = 90; // seconds per round
export const ROUNDS = 3; // rounds per game
export const MIN_WORD = 3; // shortest word that scores
export const MAX_WORD = 8; // longest word the dictionary holds
export const BONUS_POINTS = 150; // flat bonus for the round's hidden word
export const STEP = 1 / 60; // fixed logic step, seconds

// Letter values, Scrabble-style: rare letters pay more.
export const LETTER_VALUE = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3,
  N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
};

// How often each letter appears when the board fills, English-weighted.
export const LETTER_WEIGHTS = {
  E: 12, A: 9, I: 9, O: 8, N: 7, R: 7, T: 7, L: 5, S: 5, U: 4, D: 4, G: 3,
  B: 2, C: 2, M: 2, P: 2, F: 2, H: 2, V: 2, W: 2, Y: 2, K: 1, J: 1, X: 1, Q: 1, Z: 1,
};

// Extra points for long words, on top of the letters.
export const LENGTH_BONUS = { 5: 5, 6: 10, 7: 20, 8: 30 };

// Combo: each word in a row without a miss raises the multiplier.
export function comboMultiplier(streak) {
  return 1 + Math.min(streak, 4) * 0.5;
}
