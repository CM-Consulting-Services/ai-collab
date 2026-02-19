import { z } from 'zod';
import { NonEmptyString, IsoDateTime, SessionState } from './common.js';

export const Session = z.object({
  sessionId: NonEmptyString,
  state: SessionState,
  createdAt: IsoDateTime,
  closedAt: IsoDateTime.optional(),
  metadata: z.record(z.string(), z.unknown()).optional()
}).strict()
  .superRefine((val, ctx) => {
    if (val.state === 'closed' && !val.closedAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'closedAt is required when state is closed',
        path: ['closedAt']
      });
    }
    if (val.state === 'open' && val.closedAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'closedAt must be absent when state is open',
        path: ['closedAt']
      });
    }
  });

export type Session = z.infer<typeof Session>;
