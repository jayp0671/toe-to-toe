import { serviceClientFromEnv } from '../_shared/db.ts';
import { createInvariantsJobHandler } from './handler.ts';

Deno.serve(
  createInvariantsJobHandler({
    db: serviceClientFromEnv(),
    cronSecret: Deno.env.get('CRON_SECRET') ?? '',
  }),
);
