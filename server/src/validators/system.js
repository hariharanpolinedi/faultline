import { CUSTOMER, LIMITS } from '@faultline/engine';
import { z } from 'zod';

const key = z.string().regex(
  /^[a-z][a-z0-9-]{0,29}$/,
  'Use up to 30 small letters, digits and dashes, starting with a letter.',
);
const name = z.string().trim().min(1, 'Enter a name.').max(60);

const service = z.strictObject({
  key,
  name,
  workers: z.int().min(1).max(LIMITS.workers),
  workMs: z.number().min(1).max(LIMITS.workMs),
  queueLimit: z.int().min(1).max(LIMITS.queueLimit),
});

const call = z.strictObject({
  from: z.union([z.literal(CUSTOMER), key]),
  to: key,
  timeoutMs: z.number().min(10).max(LIMITS.timeoutMs),
  retries: z.int().min(0).max(LIMITS.retries),
});

// These schemas check one field at a time. The engine's checkSystem then checks
// that the services and calls make sense together.
export const newSystem = z.strictObject({
  name,
  services: z.array(service).min(1).max(LIMITS.services),
  calls: z.array(call).min(1).max(LIMITS.services * LIMITS.services),
});

export const editedSystem = newSystem.extend({
  revision: z.int().min(1),
});
