import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { notFound } from './errors.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createMapRoutes } from './routes/maps.js';
import { createRunRoutes } from './routes/runs.js';
import { systemRoutes } from './routes/systems.js';

const CLIENT_FOLDER = fileURLToPath(new URL('../../client/dist', import.meta.url));

/** Builds the app without starting it, so the tests can use it directly. */
export function createApp({ runs, maps }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/systems', systemRoutes);
  app.use('/api/runs', createRunRoutes(runs, maps));
  app.use('/api/maps', createMapRoutes(maps));

  // After "npm run build", Express serves the screens as well, so one server is enough.
  if (existsSync(CLIENT_FOLDER)) app.use(express.static(CLIENT_FOLDER));

  app.use(() => {
    throw notFound('address');
  });
  app.use(errorHandler);
  return app;
}
