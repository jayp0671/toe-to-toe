/**
 * POST /functions/v1/push (cron secret). Sends whatever is due. With {"test_user_id"} it also sends
 * that player a test message (checkpoint P4.1).
 */
import { z } from 'zod';
import { refuseCron } from '../_shared/cron.ts';
import type { Db } from '../_shared/db.ts';
import { fail, json, readTextLimited } from '../_shared/http.ts';
import { dispatchDue, type PushSender } from '../_shared/notify.ts';

const bodySchema = z.object({ test_user_id: z.uuid().optional() });

export function createPushHandler({
  db,
  cronSecret,
  send,
}: {
  db: Db;
  cronSecret: string;
  send: PushSender | null;
}) {
  return async (req: Request): Promise<Response> => {
    const refused = refuseCron(req, cronSecret);
    if (refused) return refused;
    let input: z.infer<typeof bodySchema>;
    try {
      input = bodySchema.parse(JSON.parse((await readTextLimited(req, 1024)) || '{}'));
    } catch {
      return fail(400, 'bad_request', 'Send {} or {"test_user_id"}.');
    }
    if (input.test_user_id) {
      const now = await db.rpc('app_now');
      if (now.error) throw new Error(now.error.message);
      const { error } = await db.from('notification_queue').insert({
        user_id: input.test_user_id,
        type: 'test',
        dedupe_key: `test:${crypto.randomUUID()}`,
        title: 'Toe to Toe',
        body: 'Test notification. Tap to open your matchup.',
        url: '/fantasy',
        due_at_utc: now.data,
      });
      if (error) return fail(404, 'not_found', 'No such player.');
    }
    await dispatchDue(db, send);
    return json(200, { ok: true, configured: send !== null });
  };
}
