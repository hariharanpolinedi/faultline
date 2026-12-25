import { Router } from 'express';
import * as systems from '../services/systems.js';
import { readBody } from '../validators/readBody.js';
import { editedSystem, newSystem } from '../validators/system.js';

export const systemRoutes = Router();

systemRoutes.get('/', async (request, response) => {
  response.json(await systems.listSystems());
});

systemRoutes.post('/', async (request, response) => {
  response.status(201).json(await systems.createSystem(readBody(newSystem, request)));
});

systemRoutes.get('/:id', async (request, response) => {
  response.json(await systems.getSystem(request.params.id));
});

systemRoutes.put('/:id', async (request, response) => {
  const input = readBody(editedSystem, request);
  response.json(await systems.updateSystem(request.params.id, input));
});

systemRoutes.delete('/:id', async (request, response) => {
  await systems.deleteSystem(request.params.id);
  response.status(204).end();
});
