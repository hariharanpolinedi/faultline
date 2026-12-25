import { generateArrivals } from './arrivals.js';
import { checkScenario, checkSystem, CUSTOMER } from './checkInput.js';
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

  const pauseRandom = createRandom(seed, 'pause');
  const workRandom = new Map(
    system.services.map(({ key }) => [key, createRandom(seed, `work:${key}`)]),
  );

  return runSimulation(system, scenario, {
    arrivals: generateArrivals({ ...scenario, seed }),
    nextWorkMs: (averageMs, key) => exponential(workRandom.get(key), averageMs),
    // The pause doubles after each failed attempt, then varies from 50% to 150%
    // so that callers who failed together do not all retry together.
    nextPauseMs: (attemptsMade) =>
      FIRST_PAUSE_MS * 2 ** (attemptsMade - 1) * (0.5 + pauseRandom()),
  });
}

/**
 * The step loop. All chance comes in through the third argument, so a test can
 * pass exact times and compare the result with one worked out on paper.
 *
 * Three words used below:
 * - request: one customer who wants an answer
 * - exchange: one caller asking one service for something, including its retries
 * - attempt: one try within an exchange
 */
export function runSimulation(system, scenario, { arrivals, nextWorkMs, nextPauseMs }) {
  const { fault, durationMs } = scenario;
  const serviceKeys = system.services.map((service) => service.key);
  const customerCall = system.calls.find((call) => call.from === CUSTOMER);

  // The changing state of each service.
  const stations = new Map(
    system.services.map((service) => [
      service.key,
      {
        service,
        outgoingCalls: system.calls.filter((call) => call.from === service.key),
        queue: [],
        busyWorkers: 0,
      },
    ]),
  );

  const perSecond = Array.from({ length: durationMs / 1000 }, () => createSecond(serviceKeys));
  const completions = createTimetable();
  const timeouts = createTimetable();
  const retries = createTimetable();
  let nextArrival = 0;
  let attemptsMade = 0;
  let step = 0;
  let second = perSecond[0];

  function startRequest() {
    // `arrivedIn` lets us ask later: of those who came in this second, how many succeeded?
    const arrivedIn = second;
    arrivedIn.arrived += 1;
    startExchange(customerCall, (succeeded) => {
      second[succeeded ? 'succeeded' : 'failed'] += 1;
      arrivedIn[succeeded ? 'arrivedThenSucceeded' : 'arrivedThenFailed'] += 1;
    });
  }

  /** Makes a call, retrying as allowed. `onSettled` runs once, with true or false. */
  function startExchange(call, onSettled) {
    sendAttempt({ call, attempts: 0, onSettled });
  }

  function sendAttempt(exchange) {
    const { call } = exchange;
    const station = stations.get(call.to);
    const counts = second.services[call.to];
    exchange.attempts += 1;
    attemptsMade += 1;
    counts.attempts += 1;

    if (station.queue.length >= station.service.queueLimit) {
      counts.rejected += 1;
      failAttempt(exchange);
      return;
    }
    const attempt = { exchange, callerIsWaiting: true };
    station.queue.push(attempt);
    timeouts.add(step + toSteps(call.timeoutMs), attempt);
  }

  function failAttempt(exchange) {
    if (exchange.attempts <= exchange.call.retries) {
      retries.add(step + toSteps(nextPauseMs(exchange.attempts)), exchange);
    } else {
      exchange.onSettled(false);
    }
  }

  /** A worker has done its own work. It now makes the service's calls, one after another. */
  function makeCalls(station, attempt, index = 0) {
    if (index === station.outgoingCalls.length) {
      reply(station, attempt, true);
      return;
    }
    startExchange(station.outgoingCalls[index], (succeeded) => {
      if (succeeded) makeCalls(station, attempt, index + 1);
      else reply(station, attempt, false);
    });
  }

  /** Frees the worker, which has been busy until now, and answers the caller. */
  function reply(station, attempt, succeeded) {
    station.busyWorkers -= 1;
    if (!attempt.callerIsWaiting) {
      second.services[station.service.key].wasted += 1; // nobody is listening any more
      return;
    }
    attempt.callerIsWaiting = false;
    if (succeeded) attempt.exchange.onSettled(true);
    else failAttempt(attempt.exchange);
  }

  function expire(attempt) {
    if (!attempt.callerIsWaiting) return; // it was answered in time
    attempt.callerIsWaiting = false; // it stays in the queue or with its worker all the same
    second.services[attempt.exchange.call.to].timedOut += 1;
    failAttempt(attempt.exchange);
  }

  function startWaitingWork(station, faultIsOn) {
    const { key, workers, workMs } = station.service;
    const averageWorkMs = workMs * (faultIsOn && fault.service === key ? fault.slowFactor : 1);

    while (station.busyWorkers < workers && station.queue.length > 0) {
      station.busyWorkers += 1;
      const attempt = station.queue.shift();
      completions.add(step + toSteps(nextWorkMs(averageWorkMs, key)), { station, attempt });
    }
  }

  const totalSteps = durationMs / STEP_MS;
  for (; step < totalSteps && attemptsMade < LIMITS.attemptsPerRun; step += 1) {
    const now = step * STEP_MS;
    second = perSecond[Math.floor(now / 1000)];

    // 1. Start or end the fault.
    const faultIsOn = fault && now >= fault.startMs && now < fault.startMs + fault.durationMs;

    // 2. Finish completed work: call the next service, or reply. This comes before
    //    timeouts, so an answer that arrives exactly on the deadline still counts.
    completions.take(step).forEach(({ station, attempt }) => makeCalls(station, attempt));

    // 3. Expire timeouts and schedule retries.
    timeouts.take(step).forEach(expire);

    // 4. Admit due retries, then new requests.
    retries.take(step).forEach(sendAttempt);
    while (nextArrival < arrivals.length && arrivals[nextArrival] < now + STEP_MS) {
      startRequest();
      nextArrival += 1;
    }

    // 5. Give waiting work to free workers, oldest first.
    stations.forEach((station) => startWaitingWork(station, faultIsOn));

    // 6. Record what this second looks like.
    stations.forEach(({ service, queue, busyWorkers }) => {
      second.services[service.key].queueLength = queue.length;
      second.services[service.key].busyWorkers = busyWorkers;
    });
  }

  const stopped = step < totalSteps;
  return {
    verdict: stopped ? { status: 'stopped' } : judgeRecovery(perSecond, fault),
    summary: summarise(perSecond, serviceKeys),
    perSecond,
  };
}

const SERVICE_COUNTS = ['attempts', 'rejected', 'timedOut', 'wasted'];

function createSecond(serviceKeys) {
  return {
    arrived: 0,
    arrivedThenSucceeded: 0,
    arrivedThenFailed: 0,
    succeeded: 0,
    failed: 0,
    services: Object.fromEntries(
      serviceKeys.map((key) => [
        key,
        { attempts: 0, rejected: 0, timedOut: 0, wasted: 0, queueLength: 0, busyWorkers: 0 },
      ]),
    ),
  };
}

function summarise(perSecond, serviceKeys) {
  const total = (read) => perSecond.reduce((sum, second) => sum + read(second), 0);
  const requests = total((second) => second.arrived);
  const succeeded = total((second) => second.succeeded);
  const failed = total((second) => second.failed);

  return {
    requests,
    succeeded,
    failed,
    unfinished: requests - succeeded - failed,
    successRate: requests === 0 ? null : succeeded / requests,
    services: Object.fromEntries(
      serviceKeys.map((key) => [
        key,
        Object.fromEntries(
          SERVICE_COUNTS.map((field) => [field, total((second) => second.services[key][field])]),
        ),
      ]),
    ),
  };
}
