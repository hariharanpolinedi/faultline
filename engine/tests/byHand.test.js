import { describe, expect, it } from 'vitest';
import { runSimulation } from '../simulate.js';
import { oneService } from './helpers.js';

const scenario = { durationMs: 1000, fault: null };

// Each case is small enough to work out on paper.
function run({ workers = 1, queueLimit = 10, timeoutMs, retries = 0, arrivals, workMs }) {
  const workTimes = [...workMs];
  return runSimulation(
    oneService({ service: { workers, queueLimit }, call: { timeoutMs, retries } }),
    scenario,
    { arrivals, nextWorkMs: () => workTimes.shift(), nextPauseMs: () => 100 },
  ).summary;
}

describe('runs worked out by hand', () => {
  it('serves one, times one out and rejects one', () => {
    // A arrives at 0 and is served by 100.
    // B arrives at 10, waits until 100, gives up at 160. Its work still ends at 200, wasted.
    // C arrives at 20. B already fills the queue of 1, so C is rejected.
    const summary = run({ queueLimit: 1, timeoutMs: 150, arrivals: [0, 10, 20], workMs: [100, 100] });
    expect(summary).toMatchObject({
      requests: 3, succeeded: 1, failed: 2, unfinished: 0,
      attempts: 3, rejected: 1, timedOut: 1, wasted: 1,
    });
  });

  it('counts an answer that arrives exactly on the deadline', () => {
    const summary = run({ timeoutMs: 100, arrivals: [0], workMs: [100] });
    expect(summary).toMatchObject({ succeeded: 1, timedOut: 0 });
  });

  it('ignores a late answer and lets the retry succeed', () => {
    // Attempt 1 gives up at 100 and its work ends at 150, wasted.
    // Attempt 2 starts at 200 and is served by 250. Still one customer.
    const summary = run({ timeoutMs: 100, retries: 1, arrivals: [0], workMs: [150, 50] });
    expect(summary).toMatchObject({
      requests: 1, succeeded: 1, failed: 0, attempts: 2, timedOut: 1, wasted: 1,
    });
  });

  it('leaves a request unfinished when the run ends first', () => {
    const summary = run({ timeoutMs: 5000, arrivals: [900], workMs: [500] });
    expect(summary).toMatchObject({ requests: 1, succeeded: 0, failed: 0, unfinished: 1 });
  });
});
