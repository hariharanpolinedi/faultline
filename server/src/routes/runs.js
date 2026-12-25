import { Router } from 'express';
import { readBody } from '../validators/readBody.js';
import { newRun, newVariant } from '../validators/run.js';

export function createRunRoutes(runs) {
  const routes = Router();

  routes.get('/', async (request, response) => {
    response.json(await runs.listRuns(request.query));
  });

  routes.post('/', async (request, response) => {
    response.status(201).json(await runs.createRun(readBody(newRun, request)));
  });

  routes.get('/:id', async (request, response) => {
    response.json(await runs.getRun(request.params.id));
  });

  routes.post('/:id/variants', async (request, response) => {
    const { change } = readBody(newVariant, request);
    response.status(201).json(await runs.createVariant(request.params.id, change));
  });

  return routes;
}
