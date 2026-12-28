import { z } from 'zod';

/** PushSubscription.toJSON() from the browser. */
export const pushSubscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.url({ protocol: /^https$/ }).max(1000),
    keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
  }),
});
