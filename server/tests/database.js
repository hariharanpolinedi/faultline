import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach } from 'vitest';

// The first run downloads MongoDB, so give it time.
const TEN_MINUTES = 600000;

/** Gives a test file its own real MongoDB, emptied before each test. */
export function useDatabase() {
  let server;

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    await mongoose.connect(server.getUri('faultline-test'));
  }, TEN_MINUTES);

  beforeEach(async () => {
    await mongoose.connection.db.dropDatabase();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await server?.stop();
  });
}
