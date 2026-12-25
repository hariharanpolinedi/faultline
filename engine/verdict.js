const WINDOW_SECONDS = 10;
const HEALTHY_SHARE = 0.95;

/**
 * Decides whether the system recovered. It looks at the customers who arrived
 * in each 10-second window and asks how many of them were served in the end.
 */
export function judgeRecovery(perSecond, fault) {
  if (!fault) return { status: 'no-fault' };

  const faultStart = Math.floor(fault.startMs / 1000);
  if (!isHealthy(perSecond, faultStart - WINDOW_SECONDS)) {
    return { status: 'unhealthy-before-fault' };
  }

  const faultEnd = Math.ceil((fault.startMs + fault.durationMs) / 1000);
  for (let start = faultEnd; start + WINDOW_SECONDS <= perSecond.length; start += 1) {
    if (isHealthy(perSecond, start)) {
      return { status: 'recovered', recoverySeconds: start - faultEnd };
    }
  }
  return { status: 'not-recovered', secondsWatched: perSecond.length - faultEnd };
}

function isHealthy(perSecond, start) {
  let arrived = 0;
  let succeeded = 0;
  let failed = 0;
  for (const second of perSecond.slice(start, start + WINDOW_SECONDS)) {
    arrived += second.arrived;
    succeeded += second.arrivedThenSucceeded;
    failed += second.arrivedThenFailed;
  }
  // An empty window proves nothing, and neither does one we cannot finish counting.
  if (arrived === 0 || succeeded + failed < arrived) return false;
  return succeeded / arrived >= HEALTHY_SHARE;
}
