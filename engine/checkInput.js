import { LIMITS, requireNumber, requireWholeNumber } from './limits.js';

/** For now a system is one service, called by the customer. */
export function checkSystem({ services, calls }) {
  if (services.length !== 1 || calls.length !== 1) {
    throw new RangeError('this version of the engine supports one service and one call');
  }
  const [service] = services;
  const [call] = calls;
  if (call.from !== 'customer' || call.to !== service.key) {
    throw new RangeError('the call must go from the customer to the service');
  }

  requireWholeNumber('workers', service.workers, 1, LIMITS.workers);
  requireNumber('workMs', service.workMs, 1, LIMITS.workMs);
  requireWholeNumber('queueLimit', service.queueLimit, 1, LIMITS.queueLimit);
  requireNumber('timeoutMs', call.timeoutMs, 10, LIMITS.timeoutMs);
  requireWholeNumber('retries', call.retries, 0, LIMITS.retries);
}

export function checkScenario({ requestsPerSecond, durationMs, fault }, services) {
  requireNumber('requestsPerSecond', requestsPerSecond, 0, LIMITS.requestsPerSecond);
  requireWholeNumber('durationMs', durationMs, 1000, LIMITS.durationMs);
  if (durationMs % 1000 !== 0) throw new RangeError('durationMs must be whole seconds');
  if (!fault) return;

  if (!services.some((service) => service.key === fault.service)) {
    throw new RangeError(`the fault names an unknown service: ${fault.service}`);
  }
  // The verdict compares with the 10 seconds before the fault, so they must exist.
  requireNumber('fault.startMs', fault.startMs, 10000, durationMs);
  requireNumber('fault.durationMs', fault.durationMs, 0, durationMs - fault.startMs);
  requireNumber('fault.slowFactor', fault.slowFactor, 1, LIMITS.slowFactor);
}
