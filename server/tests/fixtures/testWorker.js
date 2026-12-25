// A worker that does what the test asks, including crashing.
import { parentPort } from 'node:worker_threads';

parentPort.on('message', (input) => {
  if (input === 'crash') throw new Error('crashed on purpose');
  if (input === 'exit') process.exit(1);
  setTimeout(() => parentPort.postMessage(`done ${input}`), 20);
});
