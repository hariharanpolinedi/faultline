// Runs in its own thread, so a long simulation never holds up the API.
import { simulate } from '@faultline/engine';
import { parentPort } from 'node:worker_threads';

parentPort.on('message', ({ system, scenario, seed }) => {
  parentPort.postMessage(simulate(system, scenario, seed));
});
