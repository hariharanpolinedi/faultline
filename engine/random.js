import { InputError } from './limits.js';

// Repeatable random numbers. Math.random() cannot be seeded, so two runs could
// never be compared fairly.

// Turns a label such as "arrivals" into a number (FNV-1a hash).
function hashLabel(label) {
  let hash = 2166136261;
  for (const character of label) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return hash >>> 0;
}

/**
 * Returns a function that gives numbers from 0 up to, but not including, 1.
 * Each label is its own stream, so using more numbers in one stream never
 * changes the numbers in another. The generator is mulberry32.
 */
export function createRandom(seed, label) {
  if (!Number.isInteger(seed)) {
    throw new InputError(`seed must be a whole number, but was ${seed}`);
  }
  let state = (seed ^ hashLabel(label)) >>> 0;

  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random wait whose average is `mean`. Short waits are common, long ones rare. */
export function exponential(random, mean) {
  if (!Number.isFinite(mean) || mean <= 0) {
    throw new InputError(`mean must be a finite number above 0, but was ${mean}`);
  }
  return -Math.log(1 - random()) * mean;
}
