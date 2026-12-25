import { LIMITS } from '@faultline/engine';
import { z } from 'zod';

const scenario = z.strictObject({
  requestsPerSecond: z.number().min(0).max(LIMITS.requestsPerSecond),
  durationMs: z.int().min(1000).max(LIMITS.durationMs),
  fault: z.strictObject({
    service: z.string(),
    startMs: z.number(),
    durationMs: z.number(),
    slowFactor: z.number().min(1).max(LIMITS.slowFactor),
  }).nullable(),
});

export const newRun = z.strictObject({
  systemId: z.string(),
  revision: z.int().min(1),
  scenario,
  seed: z.int().min(0).max(2 ** 31).default(1),
});

export const newVariant = z.strictObject({
  change: z.discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('service'),
      service: z.string(),
      field: z.enum(['workers', 'workMs', 'queueLimit']),
      value: z.number(),
    }),
    z.strictObject({
      kind: z.literal('call'),
      from: z.string(),
      to: z.string(),
      field: z.enum(['timeoutMs', 'retries']),
      value: z.number(),
    }),
  ]),
});
