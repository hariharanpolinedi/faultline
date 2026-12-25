import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    name: { type: String, required: true },
    workers: { type: Number, required: true },
    workMs: { type: Number, required: true },
    queueLimit: { type: Number, required: true },
  },
  { _id: false },
);

// The order of the calls matters: a service makes its calls from first to last.
const callSchema = new mongoose.Schema(
  {
    from: { type: String, required: true },
    to: { type: String, required: true },
    timeoutMs: { type: Number, required: true },
    retries: { type: Number, required: true },
  },
  { _id: false },
);

const systemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    revision: { type: Number, required: true, default: 1 },
    services: { type: [serviceSchema], required: true },
    calls: { type: [callSchema], required: true },
  },
  { timestamps: true, versionKey: false },
);

export const System = mongoose.model('System', systemSchema);
