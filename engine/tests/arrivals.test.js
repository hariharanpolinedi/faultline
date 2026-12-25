import { describe, expect, it } from 'vitest';
import { generateArrivals } from '../arrivals.js';

const traffic = { requestsPerSecond: 80, durationMs: 120000, seed: 1 };

describe('generateArrivals', () => {
  it('gives identical traffic for the same settings and seed', () => {
    expect(generateArrivals(traffic)).toEqual(generateArrivals(traffic));
  });

  it('gives different traffic for another seed', () => {
    expect(generateArrivals({ ...traffic, seed: 2 })).not.toEqual(generateArrivals(traffic));
  });

  it('gives no requests when there is no traffic', () => {
    expect(generateArrivals({ ...traffic, requestsPerSecond: 0 })).toEqual([]);
  });

  it.each([
    ['rate is infinite', { requestsPerSecond: Infinity }],
    ['rate is not a number', { requestsPerSecond: NaN }],
    ['rate is negative', { requestsPerSecond: -1 }],
    ['rate is over the limit', { requestsPerSecond: 201 }],
    ['duration is infinite', { durationMs: Infinity }],
    ['duration is not a number', { durationMs: NaN }],
    ['duration is over the limit', { durationMs: 300001 }],
    ['seed is missing', { seed: undefined }],
    ['seed is not a whole number', { seed: 1.5 }],
  ])('rejects the input when the %s', (_, change) => {
    expect(() => generateArrivals({ ...traffic, ...change })).toThrow(RangeError);
  });

  it('keeps every arrival in order and inside the run', () => {
    const arrivals = generateArrivals(traffic);
    expect(arrivals.every((time) => time >= 0 && time < traffic.durationMs)).toBe(true);
    expect(arrivals.every((time, i) => i === 0 || time >= arrivals[i - 1])).toBe(true);
  });

  it.each([20, 80, 200])('is close to the requested rate at %i per second', (rate) => {
    const count = generateArrivals({ ...traffic, requestsPerSecond: rate }).length;
    const expected = rate * 120;
    expect(Math.abs(count - expected) / expected).toBeLessThan(0.05);
  });
});
