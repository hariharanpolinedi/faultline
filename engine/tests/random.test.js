import { describe, expect, it } from 'vitest';
import { createRandom, exponential } from '../random.js';

const take = (random, count) => Array.from({ length: count }, () => random());

describe('createRandom', () => {
  it('gives the same numbers for the same seed and label', () => {
    expect(take(createRandom(7, 'work'), 50)).toEqual(take(createRandom(7, 'work'), 50));
  });

  it('gives different numbers for another seed or label', () => {
    const base = take(createRandom(7, 'work'), 5);
    expect(take(createRandom(8, 'work'), 5)).not.toEqual(base);
    expect(take(createRandom(7, 'arrivals'), 5)).not.toEqual(base);
  });

  it('stays from 0 up to 1 and averages about one half', () => {
    const values = take(createRandom(1, 'work'), 20000);
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    expect(average).toBeGreaterThan(0.49);
    expect(average).toBeLessThan(0.51);
  });
});

describe('exponential', () => {
  it('averages close to the requested mean', () => {
    const random = createRandom(1, 'work');
    let total = 0;
    for (let i = 0; i < 20000; i += 1) total += exponential(random, 100);
    expect(total / 20000).toBeGreaterThan(97);
    expect(total / 20000).toBeLessThan(103);
  });

  it.each([0, -5, NaN, Infinity])('rejects a mean of %s', (mean) => {
    expect(() => exponential(createRandom(1, 'work'), mean)).toThrow(RangeError);
  });
});
