import { ENGINE_VERSION, LIMITS } from '@faultline/engine';
import mongoose from 'mongoose';
import { ApiError, notFound } from '../errors.js';
import { SafetyMap } from '../models/SafetyMap.js';
import { getRun, requireCurrentEngine } from './runs.js';

const DEFAULT_SIZE = {
  // Shares of the run's own traffic, so the map always surrounds that run.
  trafficShares: [0.5, 0.625, 0.75, 0.875, 1, 1.125],
  faultLengths: [1, 2, 5, 10, 20, 40],
  // One run can be lucky, so each cell repeats the outage with five traffic patterns.
  seeds: [1, 2, 3, 4, 5],
};
const DUPLICATE_KEY = 11000;

export function createMapService(jobs, size = DEFAULT_SIZE) {
  /** Returns the run's map, starting it first if there is none. Does not wait for it to finish. */
  async function startMap(runId) {
    const run = await getRun(runId);
    requireCurrentEngine(run);
    if (!run.scenario.fault) {
      throw new ApiError(400, 'invalid-input', 'This run has no fault, so there is nothing to recover from.');
    }

    await SafetyMap.deleteOne({ runId, status: 'failed' });
    const existing = await SafetyMap.findOne({ runId }).lean();
    if (existing) return present(existing);

    const levels = size.trafficShares.map((share) =>
      Math.min(LIMITS.requestsPerSecond, Math.max(1, Math.round(run.scenario.requestsPerSecond * share))));
    try {
      const map = await SafetyMap.create({
        runId,
        engineVersion: ENGINE_VERSION,
        trafficLevels: [...new Set(levels)],
        faultLengths: size.faultLengths,
        seeds: size.seeds,
      });
      calculate(map.toObject(), run);
      return present(map.toObject());
    } catch (error) {
      // Someone else started the same map a moment ago. Use theirs.
      if (error.code === DUPLICATE_KEY) return present(await SafetyMap.findOne({ runId }).lean());
      throw error;
    }
  }

  /** Works through the cells that are still missing. Never throws: a problem marks the map as failed. */
  async function calculate(map, run) {
    try {
      const finished = new Set(map.cells.map((cell) => cellName(cell)));
      for (const traffic of map.trafficLevels) {
        for (const faultSeconds of map.faultLengths) {
          if (finished.has(cellName({ traffic, faultSeconds }))) continue;
          const cell = await calculateCell(run, { traffic, faultSeconds, seeds: map.seeds });
          await SafetyMap.updateOne({ _id: map._id }, { $push: { cells: cell } });
        }
      }
      await SafetyMap.updateOne({ _id: map._id }, { status: 'done' });
    } catch (error) {
      console.error('A safety map failed:', error);
      await SafetyMap.updateOne({ _id: map._id }, { status: 'failed' }).catch(() => {});
    }
  }

  async function calculateCell({ system, scenario }, { traffic, faultSeconds, seeds }) {
    const cell = { traffic, faultSeconds, recovered: 0, overloaded: 0 };
    const changed = {
      ...scenario,
      requestsPerSecond: traffic,
      fault: { ...scenario.fault, durationMs: faultSeconds * 1000 },
    };
    for (const seed of seeds) {
      const { verdict } = await jobs.run(
        { system, scenario: changed, seed, verdictOnly: true },
        { background: true },
      );
      if (verdict.status === 'recovered') cell.recovered += 1;
      if (verdict.status === 'unhealthy-before-fault') cell.overloaded += 1;
    }
    return cell;
  }

  /** Continues maps that were cut off when the server stopped. */
  async function resumeMaps() {
    for (const map of await SafetyMap.find({ status: 'running' }).lean()) {
      if (map.engineVersion === ENGINE_VERSION) {
        await calculate(map, await getRun(map.runId));
      } else {
        // Half the cells would come from another engine, so they could not be compared.
        await SafetyMap.updateOne({ _id: map._id }, { status: 'failed' });
      }
    }
  }

  return { findMaps, getMap, resumeMaps, startMap };
}

async function getMap(id) {
  const map = mongoose.isValidObjectId(id) && (await SafetyMap.findById(id).lean());
  if (!map) throw notFound('safety map');
  return present(map);
}

/** A list with the run's map, or an empty list if it has none. */
async function findMaps(runId) {
  if (!mongoose.isValidObjectId(runId)) return [];
  return (await SafetyMap.find({ runId }).lean()).map(present);
}

const cellName = ({ traffic, faultSeconds }) => `${traffic} ${faultSeconds}`;

const present = ({ _id, runId, ...map }) => ({ id: String(_id), runId: String(runId), ...map });
