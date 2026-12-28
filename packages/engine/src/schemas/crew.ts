import { z } from 'zod';

export const createCrewSchema = z.object({ name: z.string().trim().min(1).max(40) });

export const inviteCodeSchema = z.object({
  invite_code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{4,12}$/),
});

export const leaveCrewSchema = z.object({ crew_id: z.guid() });
