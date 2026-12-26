import { CUSTOMER } from './draft.js';

export const formatNumber = (value) => Number(value).toLocaleString('en');
export const formatShare = (share) => (share === null ? 'none' : `${(share * 100).toFixed(1)}%`);
export const formatTime = (ms) => (ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`);
const plural = (count, word) => `${formatNumber(count)} ${word}${count === 1 ? '' : 's'}`;

/** The verdict in words. `tone` picks the colour and icon. */
export function describeVerdict(verdict) {
  switch (verdict.status) {
    case 'recovered':
      return {
        tone: 'good',
        short: verdict.recoverySeconds === 0 ? 'Straight away' : `After ${verdict.recoverySeconds} s`,
        title: verdict.recoverySeconds === 0
          ? 'Recovered as soon as the fault ended'
          : `Recovered ${plural(verdict.recoverySeconds, 'second')} after the fault ended`,
      };
    case 'not-recovered':
      return {
        tone: 'bad',
        short: `Still down after ${verdict.secondsWatched} s`,
        title: `Still down ${verdict.secondsWatched} seconds after the fault ended`,
      };
    case 'unhealthy-before-fault':
      return {
        tone: 'unclear',
        short: 'Failing before the fault',
        title: 'The system was already failing before the fault',
        help: 'It cannot keep up with this many customers even on a calm day. Lower the customers per second, or give the slowest service more workers.',
      };
    default:
      return {
        tone: 'unclear',
        short: 'Stopped early',
        title: 'Stopped early, because there were too many attempts to simulate',
        help: 'Lower the customers per second or the retries, then run it again.',
      };
  }
}

/** What customers saw in the last 10 seconds of a run. */
export function lastSeconds(perSecond) {
  const last = perSecond.slice(-10);
  const average = (field) => Math.round(last.reduce((sum, s) => sum + s[field], 0) / last.length);
  return { arrived: average('arrived'), succeeded: average('succeeded') };
}

export const nameOf = (system, key) =>
  key === CUSTOMER ? 'Customers' : system.services.find((service) => service.key === key)?.name ?? key;

const FIELDS = {
  workers: { label: 'workers', format: formatNumber },
  workMs: { label: 'work time (ms)', format: formatNumber },
  queueLimit: { label: 'queue limit', format: formatNumber },
  timeoutMs: { label: 'wait before giving up (ms)', format: formatNumber },
  retries: { label: 'retries', format: formatNumber },
};

/** Every single setting of a system that a comparison can change. */
export function listSettings(system) {
  const forServices = system.services.flatMap((service) =>
    ['queueLimit', 'workers', 'workMs'].map((field) => ({
      id: `${service.key}.${field}`,
      group: service.name,
      label: FIELDS[field].label,
      value: service[field],
      target: { kind: 'service', service: service.key, field },
    })));
  const forCalls = system.calls.flatMap((call) =>
    ['retries', 'timeoutMs'].map((field) => ({
      id: `${call.from}>${call.to}.${field}`,
      group: `${nameOf(system, call.from)} calling ${nameOf(system, call.to)}`,
      label: FIELDS[field].label,
      value: call[field],
      target: { kind: 'call', from: call.from, to: call.to, field },
    })));
  return [...forCalls, ...forServices];
}

/** For example "Payments queue limit: 10,000 to 50". */
export function describeChange(system, change) {
  const { label, format } = FIELDS[change.field];
  const who = change.kind === 'service'
    ? nameOf(system, change.service)
    : `${nameOf(system, change.from)} calling ${nameOf(system, change.to)}`;
  return `${who}, ${label}: ${format(change.before)} to ${format(change.value)}`;
}

/** The numbers that show what a change gained and what it cost. */
export function measure(run) {
  const { summary, system } = run;
  const front = system.calls.find((call) => call.from === CUSTOMER).to;
  const rejected = Object.values(summary.services).reduce((sum, s) => sum + s.rejected, 0);
  return {
    served: summary.successRate,
    attemptsPerCustomer: summary.requests ? summary.services[front].attempts / summary.requests : 0,
    rejected,
  };
}

/** Says how long an outage the system survives every time, at the traffic of its own run. */
export function describeMap(map, requestsPerSecond) {
  const cells = map.cells
    .filter((cell) => cell.traffic === requestsPerSecond)
    .sort((a, b) => a.faultSeconds - b.faultSeconds);
  const firstUnsafe = cells.findIndex((cell) => cell.recovered < map.seeds.length);
  const start = `At ${requestsPerSecond} customers per second, it`;

  if (cells.length === 0) return '';
  if (firstUnsafe === -1) return `${start} recovered from every outage tested, up to ${cells.at(-1).faultSeconds} s.`;
  if (firstUnsafe === 0) return `${start} did not always recover, even from a ${cells[0].faultSeconds} s outage.`;
  return `${start} always recovered from outages up to ${cells[firstUnsafe - 1].faultSeconds} s, but not from ${cells[firstUnsafe].faultSeconds} s.`;
}
