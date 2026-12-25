// The largest inputs the engine accepts. They keep every run short and finite.
export const LIMITS = {
  services: 6,
  requestsPerSecond: 200,
  durationMs: 300000,
  workers: 1000,
  workMs: 60000,
  queueLimit: 10000,
  timeoutMs: 60000,
  retries: 5,
  slowFactor: 100,
  attemptsPerRun: 500000,
};

/** The input is wrong, not the engine. The API turns this into a 400 answer. */
export class InputError extends RangeError {}

/** Throws unless `value` is a finite number from `min` to `max`. */
export function requireNumber(name, value, min, max) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new InputError(`${name} must be a number from ${min} to ${max}, but was ${value}`);
  }
}

/** Throws unless `value` is a whole number from `min` to `max`. */
export function requireWholeNumber(name, value, min, max) {
  requireNumber(name, value, min, max);
  if (!Number.isInteger(value)) {
    throw new InputError(`${name} must be a whole number, but was ${value}`);
  }
}
