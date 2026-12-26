// A draft is a system being edited. Its number fields may hold text, because
// people pass through half-typed values such as "" on the way to "50".

export const CUSTOMER = 'customer';
export const MAX_SERVICES = 6;

/** Turns a draft into what the API expects. An empty number becomes null, which the API refuses. */
export function toSystem({ name, revision, services, calls }) {
  const number = (value) => (value === '' || Number.isNaN(Number(value)) ? null : Number(value));
  return {
    name,
    revision,
    services: services.map(({ key, name: serviceName, workers, workMs, queueLimit }) => ({
      key,
      name: serviceName,
      workers: number(workers),
      workMs: number(workMs),
      queueLimit: number(queueLimit),
    })),
    calls: calls.map(({ from, to, timeoutMs, retries }) => ({
      from, to, timeoutMs: number(timeoutMs), retries: number(retries),
    })),
  };
}

export function setService(draft, index, change) {
  return { ...draft, services: replace(draft.services, index, change) };
}

export function setCall(draft, index, change) {
  return { ...draft, calls: replace(draft.calls, index, change) };
}

/** Adds a service and has the last one call it, so the system still makes sense. */
export function addService(draft) {
  const taken = new Set(draft.services.map((service) => service.key));
  let number = draft.services.length + 1;
  while (taken.has(`service-${number}`)) number += 1;

  const key = `service-${number}`;
  const last = draft.services.at(-1);
  return {
    ...draft,
    services: [
      ...draft.services,
      { key, name: `Service ${number}`, workers: 10, workMs: 50, queueLimit: 1000 },
    ],
    calls: [...draft.calls, { from: last.key, to: key, timeoutMs: 1000, retries: 0 }],
  };
}

/** Removes a service and its calls. The customer always keeps a service to call. */
export function removeService(draft, index) {
  const { key } = draft.services[index];
  const services = draft.services.filter((service) => service.key !== key);
  const calls = draft.calls
    .filter((call) => call.from !== key && (call.to !== key || call.from === CUSTOMER))
    .map((call) => (call.to === key ? { ...call, to: services[0].key } : call));
  return { ...draft, services, calls };
}

/** Adds the first call that does not exist yet. */
export function addCall(draft) {
  const keys = draft.services.map((service) => service.key);
  for (const from of keys) {
    for (const to of keys.slice(keys.indexOf(from) + 1)) {
      if (!draft.calls.some((call) => call.from === from && call.to === to)) {
        return { ...draft, calls: [...draft.calls, { from, to, timeoutMs: 1000, retries: 0 }] };
      }
    }
  }
  return draft;
}

export function removeCall(draft, index) {
  return { ...draft, calls: draft.calls.filter((_, i) => i !== index) };
}

const replace = (items, index, change) =>
  items.map((item, i) => (i === index ? { ...item, ...change } : item));
