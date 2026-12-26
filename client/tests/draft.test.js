import { checkoutSystem, checkSystem } from '@faultline/engine';
import { describe, expect, it } from 'vitest';
import { addCall, addService, removeCall, removeService, toSystem } from '../src/lib/draft.js';

const draft = { name: 'Shop', revision: 1, ...checkoutSystem };

describe('editing a draft', () => {
  it('stays a valid system while services are added, up to the limit', () => {
    let next = draft;
    for (let i = 0; i < 3; i += 1) next = addService(next);
    expect(next.services).toHaveLength(6);
    expect(() => checkSystem(next)).not.toThrow();
  });

  it('never reuses a key, even after a service is removed', () => {
    const grown = addService(addService(draft));
    const next = addService(removeService(grown, 3));
    expect(new Set(next.services.map((service) => service.key)).size).toBe(next.services.length);
  });

  it('removes the calls of a removed service and keeps the customer connected', () => {
    const next = removeService(draft, 0);
    expect(next.calls.map(({ from, to }) => [from, to])).toEqual([
      ['customer', 'orders'],
      ['orders', 'payments'],
    ]);
  });

  it('adds only calls that do not exist yet', () => {
    const next = addCall(draft);
    expect(next.calls.at(-1)).toMatchObject({ from: 'website', to: 'payments' });
    expect(addCall(next)).toBe(next); // every possible call exists now
    expect(removeCall(next, 3).calls).toEqual(draft.calls);
  });

  it('does not change the original', () => {
    const before = structuredClone(draft);
    removeService(addService(draft), 0);
    expect(draft).toEqual(before);
  });

  it('turns typed text into numbers and an empty box into null, not 0', () => {
    const typed = structuredClone(draft);
    typed.services[0].workers = '12';
    typed.services[1].workers = '';
    const [first, second] = toSystem(typed).services;
    expect(first.workers).toBe(12);
    expect(second.workers).toBeNull();
  });
});
