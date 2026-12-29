import { fail } from './http.ts';

/** Jobs are cron only (docs/PLAN.md A6): POST with the CRON_SECRET header. Null when allowed. */
export function refuseCron(req: Request, secret: string): Response | null {
  if (req.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
  if (!secret || req.headers.get('CRON_SECRET') !== secret) {
    return fail(401, 'unauthorized', 'Cron only.');
  }
  return null;
}
