import { checkoutSystem, ENGINE_VERSION, simulate, slowPayments } from '@faultline/engine';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { SafetyMap } from '../src/models/SafetyMap.js';
import { createMapService } from '../src/services/maps.js';
import { createRunService } from '../src/services/runs.js';
import { createJobQueue } from '../src/worker/jobQueue.js';
import { useDatabase } from './database.js';

useDatabase();

const jobs = createJobQueue();
afterAll(() => jobs.close());

const size = { trafficShares: [0.5, 1], faultLengths: [1, 20], seeds: [1, 2] };
const maps = createMapService(jobs, size);
const api = request(createApp({ runs: createRunService(jobs), maps }));

let run;
beforeEach(async () => {
  await SafetyMap.syncIndexes(); // emptying the database also removed the indexes
  const system = (await api.post('/api/systems').send({ name: 'Shop', ...checkoutSystem })).body;
  run = (await api.post('/api/runs')
    .send({ systemId: system.id, revision: 1, scenario: slowPayments }).expect(201)).body;
});

const start = async () => (await api.post(`/api/runs/${run.id}/maps`).expect(202)).body;
const finished = (id, status = 'done') => vi.waitFor(async () => {
  const { body } = await api.get(`/api/maps/${id}`).expect(200);
  expect(body.status).toBe(status);
  return body;
}, { timeout: 20000, interval: 50 });

describe('safety map', () => {
  it('counts recoveries exactly as separate runs would', async () => {
    const started = await start();
    expect(started).toMatchObject({ status: 'running', trafficLevels: [40, 80], faultLengths: [1, 20] });
    const map = await finished(started.id);

    expect(map.cells).toHaveLength(4);
    for (const { traffic, faultSeconds, recovered } of map.cells) {
      const scenario = {
        ...slowPayments,
        requestsPerSecond: traffic,
        fault: { ...slowPayments.fault, durationMs: faultSeconds * 1000 },
      };
      const expected = size.seeds
        .filter((seed) => simulate(checkoutSystem, scenario, seed).verdict.status === 'recovered').length;
      expect(recovered).toBe(expected);
    }
  });

  it('makes one map per run, even when it is asked for several times at once', async () => {
    const answers = await Promise.all([start(), start(), start()]);
    expect(new Set(answers.map((map) => map.id)).size).toBe(1);
    await finished(answers[0].id);
    expect(await SafetyMap.countDocuments()).toBe(1);
    expect((await api.get(`/api/maps?runId=${run.id}`)).body).toHaveLength(1);
  });

  it('continues after a restart without repeating finished cells', async () => {
    // This cell could not come from a simulation, so it shows whether it was kept.
    const kept = { traffic: 40, faultSeconds: 1, recovered: 99, overloaded: 0 };
    const map = await SafetyMap.create({
      runId: run.id, engineVersion: ENGINE_VERSION, trafficLevels: [40, 80], faultLengths: [1, 20], seeds: [1], cells: [kept],
    });
    await maps.resumeMaps();
    const { status, cells } = (await api.get(`/api/maps/${map.id}`)).body;
    expect(status).toBe('done');
    expect(cells).toHaveLength(4);
    expect(cells[0]).toEqual(kept);
  });

  it('does not continue a map from another version of the engine', async () => {
    const map = await SafetyMap.create({
      runId: run.id, engineVersion: '0.9.0', trafficLevels: [40], faultLengths: [1], seeds: [1],
    });
    await maps.resumeMaps();
    expect((await api.get(`/api/maps/${map.id}`)).body).toMatchObject({ status: 'failed', cells: [] });
  });

  it('marks a map as failed when the worker breaks, and lets it be started again', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = vi.spyOn(jobs, 'run').mockRejectedValueOnce(new Error('worker broke'));
    const first = await start();
    await finished(first.id, 'failed');
    broken.mockRestore();
    log.mockRestore();

    const second = await start();
    expect(second.id).not.toBe(first.id);
    await finished(second.id);
  });

  it('refuses a run without a fault', async () => {
    const calm = (await api.post('/api/runs')
      .send({ systemId: run.systemId, revision: 1, scenario: { ...slowPayments, fault: null } }).expect(201)).body;
    await api.post(`/api/runs/${calm.id}/maps`).expect(400);
  });

  it('answers 404 for unknown runs and maps', async () => {
    await api.post('/api/runs/wrong/maps').expect(404);
    await api.get('/api/maps/wrong').expect(404);
    expect((await api.get('/api/maps?runId=wrong').expect(200)).body).toEqual([]);
  });
});
