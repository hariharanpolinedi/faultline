import mongoose from 'mongoose';
import { createApp } from './app.js';
import { config } from './config.js';
import { addExampleSystem } from './seed.js';
import { createMapService } from './services/maps.js';
import { createRunService } from './services/runs.js';
import { createJobQueue } from './worker/jobQueue.js';

try {
  await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 15000 });
} catch (error) {
  // Do not print the address: it can contain a password.
  console.error(`Could not connect to MongoDB: ${error.name}`);
  console.error('Start one with "npm run db" in another terminal, or set MONGODB_URI in .env.');
  process.exit(1);
}
await addExampleSystem();

const jobs = createJobQueue();
const maps = createMapService(jobs);
const server = createApp({ runs: createRunService(jobs), maps }).listen(config.port, (error) => {
  if (error) {
    console.error(`Could not use port ${config.port}: ${error.code}`);
    process.exit(1);
  }
  console.log(`Faultline API is ready at http://localhost:${config.port}/api/systems`);
});

maps.resumeMaps().catch((error) => console.error('Could not continue the safety maps:', error));

async function stop() {
  server.close();
  await jobs.close();
  await mongoose.disconnect();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
