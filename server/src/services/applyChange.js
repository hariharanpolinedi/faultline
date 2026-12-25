import { ApiError } from '../errors.js';

/**
 * Returns a copy of the system with one setting changed, and the change with
 * the old value added, so a comparison can say "queue limit: 10000 to 50".
 */
export function applyChange(system, change) {
  const changed = structuredClone(system);
  const target =
    change.kind === 'service'
      ? changed.services.find((service) => service.key === change.service)
      : changed.calls.find((call) => call.from === change.from && call.to === change.to);

  if (!target) throw invalid('This run has no such service or call.');
  const before = target[change.field];
  if (before === change.value) throw invalid(`This setting is already ${before}.`);

  target[change.field] = change.value;
  return { system: changed, change: { ...change, before } };
}

const invalid = (message) => new ApiError(400, 'invalid-input', message, { change: message });
