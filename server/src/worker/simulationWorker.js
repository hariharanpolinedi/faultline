// Runs in its own thread, so a long simulation never holds up the API.
import { simulate } from '@faultline/engine';
import { parentPort } from 'node:worker_threads';

parentPort.on('message', ({ system, scenario, seed, verdictOnly }) => {
  const result = simulate(system, scenario, seed);
  // A safety map needs only the verdict, so do not copy the large per-second list.
  parentPort.postMessage(verdictOnly ? { verdict: result.verdict } : result);
});
