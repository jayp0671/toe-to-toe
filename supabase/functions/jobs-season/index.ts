import { serviceClientFromEnv } from '../_shared/db.ts';
import { createSeasonJobHandler } from './handler.ts';

Deno.serve(
  createSeasonJobHandler({
    db: serviceClientFromEnv(),
    cronSecret: Deno.env.get('CRON_SECRET') ?? '',
  }),
);
