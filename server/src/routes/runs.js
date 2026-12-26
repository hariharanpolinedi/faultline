import { Router } from 'express';
import { readBody } from '../validators/readBody.js';
import { newRun, newVariant } from '../validators/run.js';

export function createRunRoutes(runs, maps) {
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

  // 202 means "accepted, not finished". The map is worked out in the background.
  routes.post('/:id/maps', async (request, response) => {
    response.status(202).json(await maps.startMap(request.params.id));
  });

  return routes;
}
