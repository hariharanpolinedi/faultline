// Starts a real MongoDB for development, with nothing to install.
// The first start downloads MongoDB, which can take a few minutes.
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';

const PORT = 27017;
const folder = fileURLToPath(new URL('../../.data/db', import.meta.url));

await mkdir(folder, { recursive: true });
console.log('Starting MongoDB. The first time, it is downloaded first.');

let database;
try {
  database = await MongoMemoryServer.create({
    // Despite the library's name, this keeps the data on disk between starts.
    instance: { port: PORT, portGeneration: false, dbPath: folder, storageEngine: 'wiredTiger' },
  });
} catch (error) {
  console.error(`MongoDB did not start: ${error.message}`);
  console.error(`If something already uses port ${PORT}, you may have a database running already.`);
  process.exit(1);
}
console.log(`MongoDB is ready at mongodb://127.0.0.1:${PORT}/faultline`);
console.log('Data is kept in .data/db. Press Ctrl+C to stop.');

async function stop() {
  await database.stop({ doCleanup: false });
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
