import { InputError, LIMITS, requireNumber, requireWholeNumber } from './limits.js';

export const CUSTOMER = 'customer';

/** Throws an InputError that names the first problem found in a system. */
export function checkSystem({ services, calls }) {
  if (services.length < 1 || services.length > LIMITS.services) {
    throw new InputError(`a system needs 1 to ${LIMITS.services} services`);
  }
  services.forEach(checkService);

  const keys = new Set(services.map((service) => service.key));
  if (keys.size < services.length) throw new InputError('two services have the same key');
  if (keys.has(CUSTOMER)) throw new InputError(`a service cannot use the key "${CUSTOMER}"`);

  calls.forEach((call) => checkCall(call, keys));
  if (new Set(calls.map(nameOf)).size < calls.length) {
    throw new InputError('the same call is listed twice');
  }
  if (calls.filter((call) => call.from === CUSTOMER).length !== 1) {
    throw new InputError('the customer must call exactly one service');
  }
  checkRoutes(calls, keys);
}

export function checkScenario({ requestsPerSecond, durationMs, fault }, services) {
  requireNumber('requestsPerSecond', requestsPerSecond, 0, LIMITS.requestsPerSecond);
  requireWholeNumber('durationMs', durationMs, 1000, LIMITS.durationMs);
  if (durationMs % 1000 !== 0) throw new InputError('durationMs must be whole seconds');
  if (!fault) return;

  if (!services.some((service) => service.key === fault.service)) {
    throw new InputError(`the fault names an unknown service: ${fault.service}`);
  }
  // The verdict compares with the 10 seconds before the fault, so they must exist.
  requireNumber('fault.startMs', fault.startMs, 10000, durationMs);
  requireNumber('fault.durationMs', fault.durationMs, 0, durationMs - fault.startMs);
  requireNumber('fault.slowFactor', fault.slowFactor, 1, LIMITS.slowFactor);
}

const nameOf = (call) => `${call.from} -> ${call.to}`;

function checkService({ key, workers, workMs, queueLimit }) {
  requireWholeNumber(`${key}.workers`, workers, 1, LIMITS.workers);
  requireNumber(`${key}.workMs`, workMs, 1, LIMITS.workMs);
  requireWholeNumber(`${key}.queueLimit`, queueLimit, 1, LIMITS.queueLimit);
}

function checkCall(call, keys) {
  if (call.from !== CUSTOMER && !keys.has(call.from)) {
    throw new InputError(`a call starts at an unknown service: ${call.from}`);
  }
  if (!keys.has(call.to)) throw new InputError(`a call goes to an unknown service: ${call.to}`);
  requireNumber(`${nameOf(call)} timeoutMs`, call.timeoutMs, 10, LIMITS.timeoutMs);
  requireWholeNumber(`${nameOf(call)} retries`, call.retries, 0, LIMITS.retries);
}

/** Follows every route from the customer to find circles and services nobody calls. */
function checkRoutes(calls, keys) {
  const reached = new Set();

  function follow(key, route) {
    if (route.includes(key)) {
      const circle = [...route.slice(route.indexOf(key)), key];
      throw new InputError(`the calls go in a circle: ${circle.join(' -> ')}`);
    }
    reached.add(key);
    calls.filter((call) => call.from === key).forEach((call) => follow(call.to, [...route, key]));
  }

  follow(CUSTOMER, []);
  const unused = [...keys].filter((key) => !reached.has(key));
  if (unused.length > 0) throw new InputError(`nothing calls: ${unused.join(', ')}`);
}
