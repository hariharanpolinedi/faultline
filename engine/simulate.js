import { generateArrivals } from './arrivals.js';
import { checkScenario, checkSystem } from './checkInput.js';
import { LIMITS } from './limits.js';
import { createRandom, exponential } from './random.js';
import { createTimetable } from './timetable.js';
import { judgeRecovery } from './verdict.js';

export const STEP_MS = 10;
const FIRST_PAUSE_MS = 100;

// Every length of time takes at least one step, so nothing finishes instantly.
const toSteps = (ms) => Math.max(1, Math.round(ms / STEP_MS));

/** Runs one scenario. The same system, scenario and seed always give the same result. */
export function simulate(system, scenario, seed) {
  checkSystem(system);
  checkScenario(scenario, system.services);

  const workRandom = createRandom(seed, 'work');
  const pauseRandom = createRandom(seed, 'pause');

  return runSimulation(system, scenario, {
    arrivals: generateArrivals({ ...scenario, seed }),
    nextWorkMs: (averageMs) => exponential(workRandom, averageMs),
    // The pause doubles after each failed attempt, then varies from 50% to 150%
    // so that customers who failed together do not all retry together.
    nextPauseMs: (attemptsMade) =>
      FIRST_PAUSE_MS * 2 ** (attemptsMade - 1) * (0.5 + pauseRandom()),
  });
}

/**
 * The step loop. All chance comes in through the third argument, so a test can
 * pass exact times and compare the result with one worked out on paper.
 */
export function runSimulation(system, scenario, { arrivals, nextWorkMs, nextPauseMs }) {
  const [service] = system.services;
  const [call] = system.calls;
  const { fault, durationMs } = scenario;

  const perSecond = Array.from({ length: durationMs / 1000 }, createSecond);
  const completions = createTimetable();
  const timeouts = createTimetable();
  const retries = createTimetable();
  const queue = [];
  let busyWorkers = 0;
  let nextArrival = 0;
  let attemptsMade = 0;
  let step = 0;
  let second = perSecond[0];

  function startRequest() {
    second.arrived += 1;
    // `arrivedIn` lets us ask later: of those who came in this second, how many succeeded?
    sendAttempt({ arrivedIn: second, attempts: 0 });
  }

  function sendAttempt(request) {
    request.attempts += 1;
    attemptsMade += 1;
    second.attempts += 1;

    if (queue.length >= service.queueLimit) {
      second.rejected += 1;
      failAttempt(request);
      return;
    }
    const attempt = { request, waiting: true };
    queue.push(attempt);
    timeouts.add(step + toSteps(call.timeoutMs), attempt);
  }

  function failAttempt(request) {
    if (request.attempts <= call.retries) {
      retries.add(step + toSteps(nextPauseMs(request.attempts)), request);
      return;
    }
    second.failed += 1;
    request.arrivedIn.arrivedThenFailed += 1;
  }

  function finishWork(attempt) {
    busyWorkers -= 1;
    if (!attempt.waiting) {
      second.wasted += 1; // the caller gave up long ago, so this work helped nobody
      return;
    }
    attempt.waiting = false;
    second.succeeded += 1;
    attempt.request.arrivedIn.arrivedThenSucceeded += 1;
  }

  function expire(attempt) {
    if (!attempt.waiting) return; // it was answered in time
    attempt.waiting = false; // it stays in the queue or with its worker all the same
    second.timedOut += 1;
    failAttempt(attempt.request);
  }

  const totalSteps = durationMs / STEP_MS;
  for (; step < totalSteps && attemptsMade < LIMITS.attemptsPerRun; step += 1) {
    const now = step * STEP_MS;
    second = perSecond[Math.floor(now / 1000)];

    // 1. Start or end the fault.
    const faultIsOn = fault && now >= fault.startMs && now < fault.startMs + fault.durationMs;
    const averageWorkMs = service.workMs * (faultIsOn ? fault.slowFactor : 1);

    // 2. Finish completed work. This comes before timeouts, so an answer that
    //    arrives exactly on the deadline still counts.
    completions.take(step).forEach(finishWork);

    // 3. Expire timeouts and schedule retries.
    timeouts.take(step).forEach(expire);

    // 4. Admit due retries, then new requests.
    retries.take(step).forEach(sendAttempt);
    while (nextArrival < arrivals.length && arrivals[nextArrival] < now + STEP_MS) {
      startRequest();
      nextArrival += 1;
    }

    // 5. Give waiting work to free workers, oldest first.
    while (busyWorkers < service.workers && queue.length > 0) {
      busyWorkers += 1;
      completions.add(step + toSteps(nextWorkMs(averageWorkMs)), queue.shift());
    }

    // 6. Record what this second looks like.
    second.queueLength = queue.length;
    second.busyWorkers = busyWorkers;
  }

  const stopped = step < totalSteps;
  return {
    verdict: stopped ? { status: 'stopped' } : judgeRecovery(perSecond, fault),
    summary: summarise(perSecond),
    perSecond,
  };
}

function createSecond() {
  return {
    arrived: 0,
    arrivedThenSucceeded: 0,
    arrivedThenFailed: 0,
    succeeded: 0,
    failed: 0,
    attempts: 0,
    rejected: 0,
    timedOut: 0,
    wasted: 0,
    queueLength: 0,
    busyWorkers: 0,
  };
}

function summarise(perSecond) {
  const total = (field) => perSecond.reduce((sum, second) => sum + second[field], 0);
  const requests = total('arrived');
  const succeeded = total('succeeded');
  const failed = total('failed');

  return {
    requests,
    succeeded,
    failed,
    unfinished: requests - succeeded - failed,
    attempts: total('attempts'),
    rejected: total('rejected'),
    timedOut: total('timedOut'),
    wasted: total('wasted'),
    successRate: requests === 0 ? null : succeeded / requests,
  };
}
