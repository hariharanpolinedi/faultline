import express from 'express';
import { notFound } from './errors.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createRunRoutes } from './routes/runs.js';
import { systemRoutes } from './routes/systems.js';
import { createRunService } from './services/runs.js';

/** Builds the app without starting it, so the tests can use it directly. */
export function createApp({ jobs }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/systems', systemRoutes);
  app.use('/api/runs', createRunRoutes(createRunService(jobs)));

  app.use(() => {
    throw notFound('address');
  });
  app.use(errorHandler);
  return app;
}
