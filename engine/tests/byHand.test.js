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

describe('one service, worked out by hand', () => {
  it('serves one, times one out and rejects one', () => {
    // A arrives at 0 and is served by 100.
    // B arrives at 10, waits until 100, gives up at 160. Its work still ends at 200, wasted.
    // C arrives at 20. B already fills the queue of 1, so C is rejected.
    const summary = run({ queueLimit: 1, timeoutMs: 150, arrivals: [0, 10, 20], workMs: [100, 100] });
    expect(summary).toMatchObject({
      requests: 3, succeeded: 1, failed: 2, unfinished: 0,
      services: { checkout: { attempts: 3, rejected: 1, timedOut: 1, wasted: 1 } },
    });
  });

  it('counts an answer that arrives exactly on the deadline', () => {
    const summary = run({ timeoutMs: 100, arrivals: [0], workMs: [100] });
    expect(summary).toMatchObject({ succeeded: 1, services: { checkout: { timedOut: 0 } } });
  });

  it('ignores a late answer and lets the retry succeed', () => {
    // Attempt 1 gives up at 100 and its work ends at 150, wasted.
    // Attempt 2 starts at 200 and is served by 250. Still one customer.
    const summary = run({ timeoutMs: 100, retries: 1, arrivals: [0], workMs: [150, 50] });
    expect(summary).toMatchObject({
      requests: 1, succeeded: 1, failed: 0,
      services: { checkout: { attempts: 2, timedOut: 1, wasted: 1 } },
    });
  });

  it('leaves a request unfinished when the run ends first', () => {
    const summary = run({ timeoutMs: 5000, arrivals: [900], workMs: [500] });
    expect(summary).toMatchObject({ requests: 1, succeeded: 0, failed: 0, unfinished: 1 });
  });
});

describe('services that call each other, worked out by hand', () => {
  // `workMs` lists the work times of each service in the order they are used.
  function runSystem({ services, calls, arrivals, workMs }) {
    const workTimes = structuredClone(workMs);
    return runSimulation(
      { services: services.map((service) => ({ workers: 1, queueLimit: 10, ...service })), calls },
      scenario,
      { arrivals, nextWorkMs: (_, key) => workTimes[key].shift(), nextPauseMs: () => 100 },
    ).summary;
  }

  const frontAndBack = [{ key: 'front' }, { key: 'back' }];

  it('keeps the front worker busy while it waits for the back', () => {
    // A: front 0-10, back 10-110, answered at 110. Only then is the front worker free.
    // B arrives at 10: front 110-120, back 120-220. B gave up at 210, so front's reply is wasted.
    const summary = runSystem({
      services: frontAndBack,
      calls: [
        { from: 'customer', to: 'front', timeoutMs: 200, retries: 0 },
        { from: 'front', to: 'back', timeoutMs: 500, retries: 0 },
      ],
      arrivals: [0, 10],
      workMs: { front: [10, 10], back: [100, 100] },
    });
    expect(summary).toMatchObject({
      requests: 2, succeeded: 1, failed: 1,
      services: { front: { timedOut: 1, wasted: 1 }, back: { attempts: 2, wasted: 0 } },
    });
  });

  it('hides a retry between services from the customer', () => {
    // Front calls back at 10 and gives up at 60. It retries at 160 and is answered at 190.
    const summary = runSystem({
      services: frontAndBack,
      calls: [
        { from: 'customer', to: 'front', timeoutMs: 500, retries: 0 },
        { from: 'front', to: 'back', timeoutMs: 50, retries: 1 },
      ],
      arrivals: [0],
      workMs: { front: [10], back: [80, 30] },
    });
    expect(summary).toMatchObject({
      succeeded: 1, failed: 0,
      services: { front: { attempts: 1 }, back: { attempts: 2, timedOut: 1, wasted: 1 } },
    });
  });

  it.each([
    ['makes the second call after the first succeeds', 20, 1, 1],
    ['skips the second call when the first fails', 80, 0, 0],
  ])('%s', (_, stockMs, paymentAttempts, succeeded) => {
    const summary = runSystem({
      services: [{ key: 'front' }, { key: 'stock' }, { key: 'payments' }],
      calls: [
        { from: 'customer', to: 'front', timeoutMs: 500, retries: 0 },
        { from: 'front', to: 'stock', timeoutMs: 50, retries: 0 },
        { from: 'front', to: 'payments', timeoutMs: 50, retries: 0 },
      ],
      arrivals: [0],
      workMs: { front: [10], stock: [stockMs], payments: [20] },
    });
    expect(summary.succeeded).toBe(succeeded);
    expect(summary.services.payments.attempts).toBe(paymentAttempts);
  });
});
