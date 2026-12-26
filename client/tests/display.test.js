import { checkoutSystem, simulate, slowPayments } from '@faultline/engine';
import { describe, expect, it } from 'vitest';
import { niceTop } from '../src/components/TimelineChart.jsx';
import {
  describeChange, describeMap, describeVerdict, lastSeconds, listSettings, measure,
} from '../src/lib/describe.js';
import { layOut } from '../src/lib/diagramLayout.js';

const run = { system: checkoutSystem, ...simulate(checkoutSystem, slowPayments, 1) };

describe('words', () => {
  it('never says a system is down for good, only how long it was watched', () => {
    expect(describeVerdict(run.verdict).title).toBe('Still down 270 seconds after the fault ended');
  });

  it.each([
    [0, 'Recovered as soon as the fault ended'],
    [1, 'Recovered 1 second after the fault ended'],
    [18, 'Recovered 18 seconds after the fault ended'],
  ])('describes a recovery after %i seconds', (recoverySeconds, title) => {
    expect(describeVerdict({ status: 'recovered', recoverySeconds }).title).toBe(title);
  });

  it('names a change with its old and new value', () => {
    const change = { kind: 'service', service: 'payments', field: 'queueLimit', before: 10000, value: 50 };
    expect(describeChange(checkoutSystem, change)).toBe('Payments, queue limit: 10,000 to 50');
  });

  it('lists every setting once, with its current value', () => {
    const settings = listSettings(checkoutSystem);
    expect(settings).toHaveLength(3 * 3 + 3 * 2);
    expect(new Set(settings.map((setting) => setting.id)).size).toBe(settings.length);
    expect(settings.find((setting) => setting.id === 'customer>website.retries').value).toBe(3);
  });
});

describe('numbers', () => {
  it('measures what customers saw at the end of a stuck run', () => {
    const { arrived, succeeded } = lastSeconds(run.perSecond);
    expect(arrived).toBeGreaterThan(70);
    expect(succeeded).toBeLessThan(arrived / 10);
  });

  it('counts tries per customer at the first service', () => {
    const { attemptsPerCustomer } = measure(run);
    expect(attemptsPerCustomer).toBeGreaterThan(3);
    expect(attemptsPerCustomer).toBeLessThanOrEqual(4);
  });

  it.each([[1, 2], [84, 100], [114, 120], [400, 400]])('rounds the axis for %i up to %i', (value, top) => {
    expect(niceTop(value)).toBe(top);
  });
});

describe('diagram layout', () => {
  const columnsOf = (system) => {
    const { places } = layOut(system);
    const xs = [...new Set([...places.values()].map((place) => place.x))].sort((a, b) => a - b);
    return Object.fromEntries([...places].map(([key, place]) => [key, xs.indexOf(place.x)]));
  };

  it('puts each service to the right of its callers', () => {
    expect(columnsOf(checkoutSystem)).toEqual({ customer: 0, website: 1, orders: 2, payments: 3 });
  });

  it('stacks services that are called by the same one', () => {
    const calls = [checkoutSystem.calls[0], { from: 'website', to: 'orders' }, { from: 'website', to: 'payments' }];
    const { places } = layOut({ ...checkoutSystem, calls });
    expect(places.get('orders').x).toBe(places.get('payments').x);
    expect(places.get('orders').y).not.toBe(places.get('payments').y);
  });

  it('still draws a draft whose calls go in a circle', () => {
    const calls = [...checkoutSystem.calls, { from: 'payments', to: 'website' }];
    expect(layOut({ ...checkoutSystem, calls }).places.size).toBe(4);
  });
});

describe('safety map in words', () => {
  const map = (recovered) => ({
    seeds: [1, 2, 3, 4, 5],
    cells: recovered.map((count, i) => ({ traffic: 80, faultSeconds: [1, 5, 20][i], recovered: count })),
  });

  it.each([
    [[5, 5, 5], 'recovered from every outage tested, up to 20 s.'],
    [[5, 3, 0], 'always recovered from outages up to 1 s, but not from 5 s.'],
    [[2, 0, 0], 'did not always recover, even from a 1 s outage.'],
  ])('describes %j', (recovered, words) => {
    expect(describeMap(map(recovered), 80)).toContain(words);
  });
});
