import { serviceClientFromEnv } from '../_shared/db.ts';
import { createTickJobHandler } from './handler.ts';

Deno.serve(
  createTickJobHandler({
    db: serviceClientFromEnv(),
    cronSecret: Deno.env.get('CRON_SECRET') ?? '',
  }),
);
