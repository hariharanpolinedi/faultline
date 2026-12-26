import { checkoutSystem } from '@faultline/engine';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { System } from '../src/models/System.js';
import { addExampleSystem } from '../src/seed.js';
import { useDatabase } from './database.js';

useDatabase();

// These routes never run a simulation, so they need no job queue.
const api = request(createApp({ jobs: null }));
const example = () => ({ name: 'Shop', ...structuredClone(checkoutSystem) });
const create = async () => (await api.post('/api/systems').send(example()).expect(201)).body;

describe('creating and opening systems', () => {
  it('saves a system that can be opened and listed', async () => {
    const created = await create();
    expect(created).toMatchObject({ ...example(), revision: 1 });

    const opened = await api.get(`/api/systems/${created.id}`).expect(200);
    expect(opened.body).toEqual(created);

    const list = await api.get('/api/systems').expect(200);
    expect(list.body).toEqual([created]);
  });

  it('really stores it in MongoDB', async () => {
    const { id } = await create();
    const stored = await System.findById(id).lean();
    expect(stored.services.map((service) => service.key)).toEqual(['website', 'orders', 'payments']);
  });

  it('adds the example only to an empty database', async () => {
    await addExampleSystem();
    await addExampleSystem();
    expect(await System.countDocuments()).toBe(1);
  });
});

describe('saving changes', () => {
  it('keeps the change and raises the revision', async () => {
    const { id } = await create();
    const change = { ...example(), name: 'New name', revision: 1 };
    const { body } = await api.put(`/api/systems/${id}`).send(change).expect(200);
    expect(body).toMatchObject({ name: 'New name', revision: 2 });
  });

  it('refuses an old revision and keeps the newer change', async () => {
    const { id } = await create();
    await api.put(`/api/systems/${id}`).send({ ...example(), name: 'First', revision: 1 }).expect(200);
    const late = await api.put(`/api/systems/${id}`)
      .send({ ...example(), name: 'Second', revision: 1 }).expect(409);

    expect(late.body.error.code).toBe('changed-elsewhere');
    expect((await api.get(`/api/systems/${id}`)).body.name).toBe('First');
  });

  it('lets only one of many simultaneous saves succeed', async () => {
    const { id } = await create();
    const answers = await Promise.all(Array.from({ length: 8 }, (_, i) =>
      api.put(`/api/systems/${id}`).send({ ...example(), name: `Save ${i}`, revision: 1 })));

    const statuses = answers.map((answer) => answer.status).sort();
    expect(statuses).toEqual([200, ...Array(7).fill(409)]);
    expect((await api.get(`/api/systems/${id}`)).body.revision).toBe(2);
  });

  /** Lets something else happen just before the save reaches MongoDB. */
  function justBeforeSaving(action) {
    const save = System.findOneAndUpdate.bind(System);
    vi.spyOn(System, 'findOneAndUpdate').mockImplementationOnce((...args) => ({
      lean: async () => {
        await action();
        return save(...args).lean();
      },
    }));
  }

  it('answers 404 when the system is deleted during the save', async () => {
    const { id } = await create();
    justBeforeSaving(() => System.deleteOne({ _id: id }));
    await api.put(`/api/systems/${id}`).send({ ...example(), revision: 1 }).expect(404);
    expect(await System.countDocuments()).toBe(0);
  });

  it('names the latest revision when someone else saves first', async () => {
    const { id } = await create();
    justBeforeSaving(() => System.updateOne({ _id: id }, { revision: 5 }));
    const { body } = await api.put(`/api/systems/${id}`).send({ ...example(), revision: 1 }).expect(409);
    expect(body.error.message).toContain('the latest is 5');
  });

  it('deletes a system', async () => {
    const { id } = await create();
    await api.delete(`/api/systems/${id}`).expect(204);
    await api.get(`/api/systems/${id}`).expect(404);
  });
});

describe('errors', () => {
  it('names every field that is wrong', async () => {
    const system = example();
    system.services[0].workers = 0;
    system.calls[1].retries = 'many';
    system.surprise = true;
    const { body } = await api.post('/api/systems').send(system).expect(400);

    expect(Object.keys(body.error.fields).sort()).toEqual(['body', 'calls.1.retries', 'services.0.workers']);
    expect(body.error.fields['services.0.workers']).toBe('Enter 1 or more.');
    expect(body.error.fields['calls.1.retries']).toBe('Enter a number.');
    expect(await System.countDocuments()).toBe(0);
  });

  it('explains calls that go in a circle', async () => {
    const system = example();
    system.calls.push({ from: 'payments', to: 'orders', timeoutMs: 1000, retries: 0 });
    const { body } = await api.post('/api/systems').send(system).expect(400);
    expect(body.error.message).toContain('orders -> payments -> orders');
  });

  it('refuses to save an edit that breaks the system', async () => {
    const { id } = await create();
    const broken = { ...example(), revision: 1 };
    broken.calls.pop();
    await api.put(`/api/systems/${id}`).send(broken).expect(400);
    expect((await api.get(`/api/systems/${id}`)).body.revision).toBe(1);
  });

  it.each(['not-an-id', '64b7f0c2a1b2c3d4e5f60718'])('answers 404 for the unknown id %s', async (id) => {
    await api.get(`/api/systems/${id}`).expect(404);
    await api.put(`/api/systems/${id}`).send({ ...example(), revision: 1 }).expect(404);
    await api.delete(`/api/systems/${id}`).expect(404);
  });

  it('answers 400 for broken JSON and 404 for an unknown address', async () => {
    const broken = await api.post('/api/systems').type('json').send('{"name":').expect(400);
    expect(broken.body.error.code).toBe('invalid-json');
    await api.get('/api/nothing-here').expect(404);
  });

  it('hides the details of an unexpected error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const find = vi.spyOn(System, 'find').mockImplementation(() => { throw new Error('secret detail'); });
    const { body } = await api.get('/api/systems').expect(500);
    find.mockRestore();

    expect(JSON.stringify(body)).not.toContain('secret');
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('says so when the database cannot be reached', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const lost = Object.assign(new Error('no server'), { name: 'MongoServerSelectionError' });
    const find = vi.spyOn(System, 'find').mockImplementation(() => { throw lost; });
    const { body } = await api.get('/api/systems').expect(503);
    find.mockRestore();
    log.mockRestore();
    expect(body.error.code).toBe('database-unavailable');
  });
});
