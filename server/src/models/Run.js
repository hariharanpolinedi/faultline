import mongoose from 'mongoose';

const { Mixed, ObjectId } = mongoose.Schema.Types;

/**
 * One finished simulation. A run is never edited, and it holds its own copy of
 * the system, so changing or deleting the system cannot change an old result.
 *
 * The fields marked Mixed are written only by our own code, after the input has
 * been checked, so their inner shape is not repeated here.
 */
const runSchema = new mongoose.Schema(
  {
    systemId: { type: ObjectId, required: true },
    systemRevision: { type: Number, required: true },
    system: { type: Mixed, required: true },
    scenario: { type: Mixed, required: true },
    seed: { type: Number, required: true },
    engineVersion: { type: String, required: true },

    verdict: { type: Mixed, required: true },
    summary: { type: Mixed, required: true },
    perSecond: { type: [Mixed], required: true },

    // Only for a run made by changing one setting of an earlier run.
    baselineRunId: { type: ObjectId },
    change: { type: Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

runSchema.index({ systemId: 1, createdAt: -1 });
runSchema.index({ baselineRunId: 1, createdAt: -1 });

export const Run = mongoose.model('Run', runSchema);
