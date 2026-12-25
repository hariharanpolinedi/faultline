import express from 'express';
import { notFound } from './errors.js';
import { errorHandler } from './middleware/errorHandler.js';
import { systemRoutes } from './routes/systems.js';

/** Builds the app without starting it, so the tests can use it directly. */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/systems', systemRoutes);

  app.use(() => {
    throw notFound('address');
  });
  app.use(errorHandler);
  return app;
}
