import { serviceClientFromEnv } from '../_shared/db.ts';
import { senderFromEnv } from '../_shared/webpush.ts';
import { createTickJobHandler } from './handler.ts';

Deno.serve(
  createTickJobHandler({
    db: serviceClientFromEnv(),
    cronSecret: Deno.env.get('CRON_SECRET') ?? '',
    send: senderFromEnv(),
  }),
);
