import { serviceClientFromEnv } from '../_shared/db.ts';
import { senderFromEnv } from '../_shared/webpush.ts';
import { createApiHandler } from './handler.ts';

Deno.serve(createApiHandler({ db: serviceClientFromEnv(), send: senderFromEnv() }));
