/** The example the app opens with: Website -> Orders -> Payments. */
export const checkoutSystem = {
  services: [
    { key: 'website', name: 'Website', workers: 60, workMs: 20, queueLimit: 10000 },
    { key: 'orders', name: 'Orders', workers: 60, workMs: 30, queueLimit: 10000 },
    { key: 'payments', name: 'Payments', workers: 10, workMs: 100, queueLimit: 10000 },
  ],
  calls: [
    { from: 'customer', to: 'website', timeoutMs: 3000, retries: 3 },
    { from: 'website', to: 'orders', timeoutMs: 1000, retries: 0 },
    { from: 'orders', to: 'payments', timeoutMs: 1000, retries: 0 },
  ],
};

/** Payments runs 5x slower for 10 seconds, then returns to normal. */
export const slowPayments = {
  requestsPerSecond: 80,
  durationMs: 300000,
  fault: { service: 'payments', startMs: 20000, durationMs: 10000, slowFactor: 5 },
};
