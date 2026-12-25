import { checkoutSystem } from '../examples.js';

/** One checkout service: 10 workers at 100 ms each can finish about 100 requests a second. */
export function oneService({ service = {}, call = {} } = {}) {
  return {
    services: [
      { key: 'checkout', name: 'Checkout', workers: 10, workMs: 100, queueLimit: 10000, ...service },
    ],
    calls: [{ from: 'customer', to: 'checkout', timeoutMs: 1000, retries: 3, ...call }],
  };
}

/** 80 requests a second, with checkout running 5x slower from 20 s to 30 s. */
export const slowCheckout = {
  requestsPerSecond: 80,
  durationMs: 180000,
  fault: { service: 'checkout', startMs: 20000, durationMs: 10000, slowFactor: 5 },
};

/**
 * The example system with some settings changed. For example:
 * checkoutChain({ services: { payments: { queueLimit: 50 } } })
 */
export function checkoutChain({ services = {}, calls = {} } = {}) {
  return {
    services: checkoutSystem.services.map((service) => ({ ...service, ...services[service.key] })),
    calls: checkoutSystem.calls.map((call) => ({ ...call, ...calls[call.from] })),
  };
}
