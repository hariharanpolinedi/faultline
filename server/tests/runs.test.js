import { checkoutSystem, simulate, slowPayments } from '@faultline/engine';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Run } from '../src/models/Run.js';
import { createRunService } from '../src/services/runs.js';
import { createJobQueue } from '../src/worker/jobQueue.js';
import { useDatabase } from './database.js';

useDatabase();

const jobs = createJobQueue();
const api = request(createApp({ runs: createRunService(jobs) }));
afterAll(() => jobs.close());

let system;
beforeEach(async () => {
  system = (await api.post('/api/systems').send({ name: 'Shop', ...checkoutSystem }).expect(201)).body;
});

const post = (change = {}) => api.post('/api/runs')
  .send({ systemId: system.id, revision: system.revision, scenario: slowPayments, seed: 3, ...change });
const run = async () => (await post().expect(201)).body;
const vary = (id, change) => api.post(`/api/runs/${id}/variants`).send({ change });
const shorterQueue = { kind: 'service', service: 'payments', field: 'queueLimit', value: 50 };

describe('running a scenario', () => {
  it('saves exactly what the engine returns', async () => {
    const saved = await run();
    const direct = simulate(checkoutSystem, slowPayments, 3);
    expect(saved).toMatchObject({ systemId: system.id, systemRevision: 1, seed: 3 });
    expect(saved.verdict).toEqual(direct.verdict);
    expect(saved.summary).toEqual(direct.summary);
    expect(saved.perSecond).toEqual(direct.perSecond);

    expect((await api.get(`/api/runs/${saved.id}`).expect(200)).body).toEqual(saved);
  });

  it('keeps an old run unchanged when its system is edited and deleted', async () => {
    const before = await run();
    const edited = structuredClone(checkoutSystem);
    edited.services[2].workers = 99;
    await api.put(`/api/systems/${system.id}`).send({ name: 'Edited', ...edited, revision: 1 }).expect(200);
    await api.delete(`/api/systems/${system.id}`).expect(204);

    expect((await api.get(`/api/runs/${before.id}`).expect(200)).body).toEqual(before);
  });

  it('still answers other requests while simulations are running', async () => {
    const order = [];
    const simulations = Promise.all(Array.from({ length: 10 }, () => post().expect(201)))
      .then(() => order.push('simulations'));
    await api.get('/api/systems').expect(200);
    order.push('list');
    await simulations;
    expect(order).toEqual(['list', 'simulations']);
  });

  it('lists runs without the large per-second numbers', async () => {
    const saved = await run();
    const { body } = await api.get(`/api/runs?systemId=${system.id}`).expect(200);
    expect(body.map((item) => item.id)).toEqual([saved.id]);
    expect(body[0].verdict).toEqual(saved.verdict);
    expect(body[0]).not.toHaveProperty('perSecond');
    expect((await api.get('/api/runs?systemId=wrong').expect(200)).body).toEqual([]);
  });
});

describe('changing one setting', () => {
  it('shows the change that brings the system back, with identical traffic', async () => {
    const baseline = await run();
    const variant = (await vary(baseline.id, shorterQueue).expect(201)).body;

    expect(baseline.verdict.status).toBe('not-recovered');
    expect(variant.verdict.status).toBe('recovered');
    expect(variant.baselineRunId).toBe(baseline.id);
    expect(variant.change).toEqual({ ...shorterQueue, before: 10000 });

    const traffic = (item) => item.perSecond.map((second) => second.arrived);
    expect(traffic(variant)).toEqual(traffic(baseline));
  });

  it('changes that setting and nothing else', async () => {
    const baseline = await run();
    const change = { kind: 'call', from: 'customer', to: 'website', field: 'retries', value: 0 };
    const variant = (await vary(baseline.id, change).expect(201)).body;

    const expected = structuredClone(baseline.system);
    expected.calls[0].retries = 0;
    expect(variant.system).toEqual(expected);
    expect(variant.scenario).toEqual(baseline.scenario);
    expect(variant.seed).toBe(baseline.seed);
  });

  it('lists the variants of a run', async () => {
    const baseline = await run();
    const variant = (await vary(baseline.id, shorterQueue).expect(201)).body;
    const { body } = await api.get(`/api/runs?baselineRunId=${baseline.id}`).expect(200);
    expect(body.map((item) => item.id)).toEqual([variant.id]);
  });

  it.each([
    ['an unknown service', { ...shorterQueue, service: 'missing' }],
    ['a value that changes nothing', { ...shorterQueue, value: 10000 }],
    ['a value out of range', { ...shorterQueue, value: 0 }],
    ['a field that is not a setting', { ...shorterQueue, field: 'key' }],
  ])('refuses %s', async (_, change) => {
    const baseline = await run();
    await vary(baseline.id, change).expect(400);
    expect(await Run.countDocuments()).toBe(1);
  });

  it('refuses to compare with a run from an older engine', async () => {
    const baseline = await run();
    await Run.updateOne({ _id: baseline.id }, { engineVersion: '0.9.0' });
    const { body } = await vary(baseline.id, shorterQueue).expect(409);
    expect(body.error.code).toBe('old-engine');
  });
});

describe('errors', () => {
  it('refuses a system revision that is no longer the latest', async () => {
    await api.put(`/api/systems/${system.id}`).send({ name: 'New', ...checkoutSystem, revision: 1 }).expect(200);
    const { body } = await post().expect(409);
    expect(body.error.code).toBe('changed-elsewhere');
  });

  it.each([
    ['an unknown service', { service: 'missing' }],
    ['a start that is too early', { startMs: 5000 }],
    ['an end after the run', { durationMs: 290000 }],
    ['a factor that is not a number', { slowFactor: 'very' }],
  ])('refuses a fault with %s', async (_, change) => {
    const scenario = { ...slowPayments, fault: { ...slowPayments.fault, ...change } };
    await post({ scenario }).expect(400);
    expect(await Run.countDocuments()).toBe(0);
  });

  it('answers 404 for unknown systems and runs', async () => {
    await post({ systemId: '64b7f0c2a1b2c3d4e5f60718' }).expect(404);
    await api.get('/api/runs/wrong').expect(404);
    await vary('64b7f0c2a1b2c3d4e5f60718', shorterQueue).expect(404);
  });
});
