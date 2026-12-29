import { serviceClientFromEnv } from '../_shared/db.ts';
import { senderFromEnv } from '../_shared/webpush.ts';
import { createPushHandler } from './handler.ts';

Deno.serve(
  createPushHandler({
    db: serviceClientFromEnv(),
    cronSecret: Deno.env.get('CRON_SECRET') ?? '',
    send: senderFromEnv(),
  }),
);
