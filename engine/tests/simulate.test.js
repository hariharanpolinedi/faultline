import { describe, expect, it } from 'vitest';
import { slowPayments } from '../examples.js';
import { simulate } from '../simulate.js';
import { checkoutChain, oneService, slowCheckout } from './helpers.js';

const cases = [
  ['many retries', oneService(), slowCheckout],
  ['no retries', oneService({ call: { retries: 0 } }), slowCheckout],
  ['a short queue', oneService({ service: { queueLimit: 50 } }), slowCheckout],
  ['few workers', oneService({ service: { workers: 3 } }), slowCheckout],
  ['a chain', checkoutChain(), slowPayments],
  ['a chain with retries on every call', checkoutChain({
    calls: { website: { retries: 3 }, orders: { retries: 3 } },
  }), slowPayments],
];

describe('rules that hold in every run', () => {
  it.each(cases)('adds up and respects its limits with %s', (_, system, scenario) => {
    const { perSecond, summary } = simulate(system, scenario, 1);

    // Count unfinished customers separately, so this check cannot pass by definition.
    const unfinished = perSecond.reduce(
      (sum, s) => sum + s.arrived - s.arrivedThenSucceeded - s.arrivedThenFailed, 0);
    expect(summary.succeeded + summary.failed + unfinished).toBe(summary.requests);
    expect(unfinished).toBeGreaterThanOrEqual(0);

    for (const { key, workers, queueLimit } of system.services) {
      const seconds = perSecond.map((second) => second.services[key]);
      expect(seconds.every((s) => s.busyWorkers >= 0 && s.busyWorkers <= workers)).toBe(true);
      expect(seconds.every((s) => s.queueLength <= queueLimit)).toBe(true);
    }

    const customerCall = system.calls.find((call) => call.from === 'customer');
    expect(summary.services[customerCall.to].attempts)
      .toBeLessThanOrEqual(summary.requests * (customerCall.retries + 1));
  });

  it('gives the same result for the same input and seed', () => {
    expect(simulate(checkoutChain(), slowPayments, 5))
      .toEqual(simulate(checkoutChain(), slowPayments, 5));
  });

  it('keeps the traffic identical when a setting changes', () => {
    const traffic = cases.map(([, system, scenario]) =>
      simulate(system, { ...scenario, durationMs: 60000 }, 1).perSecond.map((s) => s.arrived));
    traffic.forEach((arrived) => expect(arrived).toEqual(traffic[0]));
  });

  it('does nothing when there is no traffic', () => {
    const { summary, verdict } = simulate(oneService(), { ...slowCheckout, requestsPerSecond: 0 }, 1);
    expect(summary).toMatchObject({ requests: 0, successRate: null });
    expect(summary.services.checkout.attempts).toBe(0);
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
        busy += second.services.checkout.busyWorkers;
        waiting += second.services.checkout.queueLength;
        seconds += 1;
      }
    }
    expect(Math.abs(busy / seconds - 0.5)).toBeLessThan(0.05);
    expect(Math.abs(waiting / seconds - 0.5)).toBeLessThan(0.08);
  });
});

describe('the question Faultline asks', () => {
  const verdicts = (change) => [1, 2, 3, 4, 5].map(
    (seed) => simulate(checkoutChain(change), slowPayments, seed).verdict.status);

  it.each([
    ['nothing changes', {}],
    ['every service gets double the workers', {
      services: { website: { workers: 120 }, orders: { workers: 120 }, payments: { workers: 20 } },
    }],
  ])('stays down after the fault ends when %s', (_, change) => {
    expect(verdicts(change)).toEqual(Array(5).fill('not-recovered'));
  });

  it.each([
    ['payments gets a queue limit of 50', { services: { payments: { queueLimit: 50 } } }],
    ['customers do not retry', { calls: { customer: { retries: 0 } } }],
  ])('recovers when %s', (_, change) => {
    expect(verdicts(change)).toEqual(Array(5).fill('recovered'));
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

  const call = (from, to) => ({ from, to, timeoutMs: 1000, retries: 0 });
  it.each([
    ['a circle', [call('payments', 'orders')], 'orders -> payments -> orders'],
    ['a service calling itself', [call('orders', 'orders')], 'orders -> orders'],
    ['a repeated call', [call('orders', 'payments')], 'listed twice'],
    ['two customer calls', [call('customer', 'orders')], 'exactly one'],
    ['a call from an unknown service', [call('missing', 'orders')], 'missing'],
  ])('rejects %s', (_, extraCalls, message) => {
    const system = checkoutChain();
    system.calls.push(...extraCalls);
    expect(() => simulate(system, slowPayments, 1)).toThrow(message);
  });

  it('rejects a service that nothing calls', () => {
    const system = checkoutChain();
    system.calls.pop();
    expect(() => simulate(system, slowPayments, 1)).toThrow('nothing calls: payments');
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
