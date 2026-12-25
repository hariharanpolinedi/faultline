import { describe, expect, it } from 'vitest';
import { simulate } from '../simulate.js';
import { oneService, slowCheckout } from './helpers.js';

const settings = [
  ['many retries', oneService()],
  ['no retries', oneService({ call: { retries: 0 } })],
  ['a short queue', oneService({ service: { queueLimit: 50 } })],
  ['few workers', oneService({ service: { workers: 3 } })],
];

describe('rules that hold in every run', () => {
  it.each(settings)('adds up and respects its limits with %s', (_, system) => {
    const { perSecond, summary } = simulate(system, slowCheckout, 1);
    const [service] = system.services;
    const [call] = system.calls;

    // Count unfinished customers separately, so this check cannot pass by definition.
    const unfinished = perSecond.reduce(
      (sum, s) => sum + s.arrived - s.arrivedThenSucceeded - s.arrivedThenFailed, 0);
    expect(summary.succeeded + summary.failed + unfinished).toBe(summary.requests);
    expect(unfinished).toBeGreaterThanOrEqual(0);

    expect(perSecond.every((s) => s.busyWorkers <= service.workers)).toBe(true);
    expect(perSecond.every((s) => s.queueLength <= service.queueLimit)).toBe(true);
    expect(summary.attempts).toBeLessThanOrEqual(summary.requests * (call.retries + 1));
  });

  it('gives the same result for the same input and seed', () => {
    expect(simulate(oneService(), slowCheckout, 5)).toEqual(simulate(oneService(), slowCheckout, 5));
  });

  it('keeps the traffic identical when a setting changes', () => {
    const traffic = settings.map(([, system]) =>
      simulate(system, slowCheckout, 1).perSecond.map((second) => second.arrived));
    traffic.forEach((arrived) => expect(arrived).toEqual(traffic[0]));
  });

  it('does nothing when there is no traffic', () => {
    const { summary, verdict } = simulate(oneService(), { ...slowCheckout, requestsPerSecond: 0 }, 1);
    expect(summary).toMatchObject({ requests: 0, attempts: 0, successRate: null });
    expect(verdict.status).toBe('unhealthy-before-fault');
  });

  it('serves almost everyone when nothing goes wrong', () => {
    const { summary, verdict } = simulate(oneService(), { ...slowCheckout, fault: null }, 1);
    expect(summary.successRate).toBeGreaterThan(0.95);
    expect(verdict.status).toBe('no-fault');
  });
});

describe('queueing theory', () => {
  it('matches the M/M/1 formula for the average number of busy workers and waiting requests', () => {
    // One worker, 5 requests a second, 100 ms each: the worker is busy half the time.
    // The formula gives rho = 0.5 busy workers and rho^2 / (1 - rho) = 0.5 waiting.
    const system = oneService({ service: { workers: 1 }, call: { retries: 0, timeoutMs: 60000 } });
    const scenario = { requestsPerSecond: 5, durationMs: 300000, fault: null };
    let busy = 0;
    let waiting = 0;
    let seconds = 0;
    for (let seed = 1; seed <= 40; seed += 1) {
      for (const second of simulate(system, scenario, seed).perSecond) {
        busy += second.busyWorkers;
        waiting += second.queueLength;
        seconds += 1;
      }
    }
    expect(Math.abs(busy / seconds - 0.5)).toBeLessThan(0.05);
    expect(Math.abs(waiting / seconds - 0.5)).toBeLessThan(0.08);
  });
});

describe('the question Faultline asks', () => {
  const verdicts = (change) =>
    [1, 2, 3, 4, 5].map((seed) => simulate(oneService(change), slowCheckout, seed).verdict.status);

  it('stays down after the fault ends when customers keep retrying', () => {
    expect(verdicts({})).toEqual(Array(5).fill('not-recovered'));
  });

  it('is not saved by doubling the workers', () => {
    expect(verdicts({ service: { workers: 20 } })).toEqual(Array(5).fill('not-recovered'));
  });

  it('recovers with a queue limit of 50', () => {
    expect(verdicts({ service: { queueLimit: 50 } })).toEqual(Array(5).fill('recovered'));
  });

  it('recovers when customers do not retry', () => {
    expect(verdicts({ call: { retries: 0 } })).toEqual(Array(5).fill('recovered'));
  });
});

describe('invalid input', () => {
  it.each([
    ['no workers', { service: { workers: 0 } }],
    ['half a worker', { service: { workers: 1.5 } }],
    ['no queue', { service: { queueLimit: 0 } }],
    ['too many retries', { call: { retries: 6 } }],
    ['no timeout', { call: { timeoutMs: undefined } }],
    ['a call to another service', { call: { to: 'missing' } }],
  ])('rejects %s', (_, change) => {
    expect(() => simulate(oneService(change), slowCheckout, 1)).toThrow(RangeError);
  });

  it.each([
    ['an unknown service', { service: 'missing' }],
    ['a start before 10 seconds', { startMs: 5000 }],
    ['an end after the run', { durationMs: 170000 }],
  ])('rejects a fault with %s', (_, change) => {
    const scenario = { ...slowCheckout, fault: { ...slowCheckout.fault, ...change } };
    expect(() => simulate(oneService(), scenario, 1)).toThrow(RangeError);
  });
});
