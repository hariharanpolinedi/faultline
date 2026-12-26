import { checkScenario, checkSystem, ENGINE_VERSION } from '@faultline/engine';
import mongoose from 'mongoose';
import { ApiError, changedElsewhere, notFound } from '../errors.js';
import { Run } from '../models/Run.js';
import { applyChange } from './applyChange.js';
import { getSystem } from './systems.js';

const LIST_LIMIT = 50;

export function createRunService(jobs) {
  /** Runs a scenario on the exact revision the person was looking at. */
  async function createRun({ systemId, revision, scenario, seed }) {
    const { id, revision: latest, name, services, calls } = await getSystem(systemId);
    if (revision !== latest) throw changedElsewhere(revision, latest);

    return simulateAndSave({
      systemId: id,
      systemRevision: revision,
      system: { name, services, calls },
      scenario,
      seed,
    });
  }

  /**
   * Repeats a run with exactly one setting changed. Everything else, traffic
   * included, stays the same, so the change explains any difference.
   */
  async function createVariant(baselineId, requestedChange) {
    const baseline = await getRun(baselineId);
    requireCurrentEngine(baseline);

    const { system, change } = applyChange(baseline.system, requestedChange);
    return simulateAndSave({
      systemId: baseline.systemId,
      systemRevision: baseline.systemRevision,
      system,
      scenario: baseline.scenario,
      seed: baseline.seed,
      baselineRunId: baseline.id,
      change,
    });
  }

  async function simulateAndSave(input) {
    // Check first, so wrong input gets a clear answer and never reaches the worker.
    checkSystem(input.system);
    checkScenario(input.scenario, input.system.services);

    const { system, scenario, seed } = input;
    const result = await jobs.run({ system, scenario, seed });
    const run = await Run.create({ ...input, ...result, engineVersion: ENGINE_VERSION });
    return present(run.toObject());
  }

  return { createRun, createVariant, getRun, listRuns };
}

/** Results from different versions of the engine cannot be compared fairly. */
export function requireCurrentEngine(run) {
  if (run.engineVersion === ENGINE_VERSION) return;
  throw new ApiError(
    409,
    'old-engine',
    'This run was made by an older version of the engine. Run it again first.',
  );
}

export async function getRun(id) {
  const run = mongoose.isValidObjectId(id) && (await Run.findById(id).lean());
  if (!run) throw notFound('run');
  return present(run);
}

/** Lists the newest runs, without the per-second numbers, which are large. */
async function listRuns({ systemId, baselineRunId }) {
  const filter = {};
  for (const [field, id] of Object.entries({ systemId, baselineRunId })) {
    if (id === undefined) continue;
    if (!mongoose.isValidObjectId(id)) return [];
    filter[field] = id;
  }
  const runs = await Run.find(filter)
    .select('-perSecond')
    .sort({ createdAt: -1 })
    .limit(LIST_LIMIT)
    .lean();
  return runs.map(present);
}

const present = ({ _id, systemId, baselineRunId, ...run }) => ({
  id: String(_id),
  systemId: String(systemId),
  ...(baselineRunId && { baselineRunId: String(baselineRunId) }),
  ...run,
});
