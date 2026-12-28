import { z } from 'zod';
import { IANAZone } from 'luxon';

/** An IANA Area/Location time zone name (golden rule 3). */
export const zoneSchema = z
  .string()
  .refine((tz) => tz.includes('/') && IANAZone.isValidZone(tz), 'Pick a time zone from the list.');

/** Matches the database checks in migration 20261127000000. */
export const profileSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(1, 'Enter your name.')
    .max(40, 'Keep it under 40 characters.'),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,20}$/, '3–20 letters, numbers or _.'),
  default_tz: zoneSchema,
});

export type ProfileInput = z.infer<typeof profileSchema>;
