import { Worker } from 'node:worker_threads';
import { ApiError } from '../errors.js';

const SIMULATION_WORKER = new URL('./simulationWorker.js', import.meta.url);

/**
 * Gives jobs to one worker thread, one at a time. Someone is waiting for a
 * normal job, so those go before background jobs such as safety maps.
 * If the worker crashes, only the job it was doing fails. The next job starts a new worker.
 */
export function createJobQueue({ workerFile = SIMULATION_WORKER, maxWaiting = 50 } = {}) {
  const waiting = [];
  const waitingInBackground = [];
  let current = null;
  let worker = null;

  /** Resolves with the worker's answer. */
  function run(input, { background = false } = {}) {
    if (!background && waiting.length >= maxWaiting) {
      throw new ApiError(503, 'busy', 'Too many simulations are waiting. Try again soon.');
    }
    return new Promise((resolve, reject) => {
      (background ? waitingInBackground : waiting).push({ input, resolve, reject });
      startNext();
    });
  }

  function startNext() {
    if (current) return;
    current = waiting.shift() ?? waitingInBackground.shift() ?? null;
    if (!current) return;
    worker ??= startWorker();
    worker.postMessage(current.input);
  }

  function startWorker() {
    const started = new Worker(workerFile);
    started.on('message', (answer) => finish((job) => job.resolve(answer)));
    started.on('error', (error) => replace(started, error));
    started.on('exit', () => replace(started, new Error('The simulation worker stopped.')));
    return started;
  }

  // A crash sends both "error" and "exit". Only the first one still finds its worker in use.
  function replace(stopped, error) {
    if (worker !== stopped) return;
    worker = null;
    finish((job) => job.reject(error));
  }

  function finish(settle) {
    const job = current;
    current = null;
    if (job) settle(job);
    startNext();
  }

  async function close() {
    const closing = worker;
    worker = null;
    await closing?.terminate();
  }

  return { run, close };
}
