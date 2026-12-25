import { checkSystem } from '@faultline/engine';
import mongoose from 'mongoose';
import { ApiError, notFound } from '../errors.js';
import { System } from '../models/System.js';

export async function listSystems() {
  const systems = await System.find().sort({ updatedAt: -1 }).lean();
  return systems.map(present);
}

export async function getSystem(id) {
  const system = mongoose.isValidObjectId(id) && (await System.findById(id).lean());
  if (!system) throw notFound('system');
  return present(system);
}

export async function createSystem(input) {
  checkSystem(input);
  const system = await System.create(input);
  return present(system.toObject());
}

/**
 * Saves a change only if nobody else has saved since `revision` was read.
 * MongoDB checks the revision and writes in one step, so two people saving at
 * the same moment cannot both succeed.
 */
export async function updateSystem(id, { revision, ...input }) {
  checkSystem(input);
  const current = await getSystem(id);

  const saved = await System.findOneAndUpdate(
    { _id: id, revision },
    { $set: input, $inc: { revision: 1 } },
    { returnDocument: 'after' },
  ).lean();

  if (!saved) {
    throw new ApiError(
      409,
      'changed-elsewhere',
      `This system was changed since you opened it. You have revision ${revision}, and the latest is ${current.revision}.`,
    );
  }
  return present(saved);
}

export async function deleteSystem(id) {
  await getSystem(id);
  await System.deleteOne({ _id: id });
}

const present = ({ _id, ...system }) => ({ id: String(_id), ...system });
