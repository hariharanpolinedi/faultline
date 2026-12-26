import mongoose from 'mongoose';

const cellSchema = new mongoose.Schema(
  {
    traffic: { type: Number, required: true },
    faultSeconds: { type: Number, required: true },
    recovered: { type: Number, required: true },
    // Runs that were already failing before the fault, so there was nothing to recover.
    overloaded: { type: Number, required: true },
  },
  { _id: false },
);

/** How often a run's system recovers at different traffic levels and fault lengths. */
const safetyMapSchema = new mongoose.Schema(
  {
    // A run never changes, so it needs only one map.
    runId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
    engineVersion: { type: String, required: true },
    status: { type: String, enum: ['running', 'done', 'failed'], default: 'running' },
    trafficLevels: { type: [Number], required: true },
    faultLengths: { type: [Number], required: true },
    seeds: { type: [Number], required: true },
    // Each finished cell is saved at once, so a restarted server can continue.
    cells: { type: [cellSchema], default: [] },
  },
  { timestamps: true, versionKey: false },
);

export const SafetyMap = mongoose.model('SafetyMap', safetyMapSchema);
