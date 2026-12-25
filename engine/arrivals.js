import { LIMITS, requireNumber } from './limits.js';
import { createRandom, exponential } from './random.js';

/**
 * Lists the time, in milliseconds, at which each customer request arrives.
 * The whole list is made before the simulation starts. It depends only on the
 * traffic settings and the seed, so changing a retry limit or a queue size
 * cannot change the traffic.
 */
export function generateArrivals({ requestsPerSecond, durationMs, seed }) {
  requireNumber('requestsPerSecond', requestsPerSecond, 0, LIMITS.requestsPerSecond);
  requireNumber('durationMs', durationMs, 0, LIMITS.durationMs);
  if (requestsPerSecond === 0) return [];

  const random = createRandom(seed, 'arrivals');
  const averageGapMs = 1000 / requestsPerSecond;
  const arrivals = [];

  let time = exponential(random, averageGapMs);
  while (time < durationMs) {
    arrivals.push(time);
    time += exponential(random, averageGapMs);
  }
  return arrivals;
}
