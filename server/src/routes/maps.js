import { Router } from 'express';

export function createMapRoutes(maps) {
  const routes = Router();

  routes.get('/', async (request, response) => {
    response.json(await maps.findMaps(request.query.runId));
  });

  routes.get('/:id', async (request, response) => {
    response.json(await maps.getMap(request.params.id));
  });

  return routes;
}
