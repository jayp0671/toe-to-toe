/**
 * Production smoke test (docs/PLAN.md Appendix A3 layer 9).
 *
 *   pnpm smoke --env staging|prod
 *
 * Needs <ENV>_APP_URL, <ENV>_SUPABASE_URL and SMOKE_SYNC_KEY (STAGING_... or PROD_...). The key
 * belongs to the hidden Smoke Crew user and is only ever sent as a request header.
 * jobs-tick, the push dry run, database size and invariants are added with those features (P2, P4).
 */
import { systemClock } from '../packages/engine/src/clock.ts';

function fail(message: string): never {
  console.error(`smoke: FAIL: ${message}`);
  process.exit(1);
}

const env = process.argv[process.argv.indexOf('--env') + 1];
if (env !== 'staging' && env !== 'prod') fail('usage: pnpm smoke --env staging|prod');
const prefix = env.toUpperCase();

function need(name: string): string {
  return process.env[name] || fail(`${name} is not set`);
}
const app = need(`${prefix}_APP_URL`).replace(/\/$/, '');
const api = need(`${prefix}_SUPABASE_URL`).replace(/\/$/, '');
const key = need(`${prefix === 'PROD' ? 'PROD' : 'STAGING'}_SMOKE_SYNC_KEY`);

async function check(name: string, url: string, expect: string, init?: RequestInit) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) }).catch(() =>
    fail(`${name}: no answer`),
  );
  const text = await res.text();
  if (!res.ok) fail(`${name}: HTTP ${res.status}`);
  if (!text.includes(expect)) fail(`${name}: unexpected response`);
  console.log(`smoke: ok: ${name}`);
}

await check('app loads', `${app}/`, 'id="root"');
await check('privacy page', `${app}/privacy`, 'id="root"');
await check('service worker', `${app}/sw.js`, 'workbox');
await check('manifest', `${app}/manifest.webmanifest`, 'Toe to Toe');
await check('health function', `${api}/functions/v1/health`, '"ok":true');
await check('sync', `${api}/functions/v1/sync`, '"ok":true', {
  method: 'POST',
  headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    v: 1,
    kind: 'samples',
    sent_at: systemClock.now().toISO(),
    device_tz: 'America/New_York',
    shortcut_version: '1.0',
    metrics: {},
  }),
});

// Production must never run on the fake test clock (launch checklist, D2). app_now() follows it.
const anon = process.env[`${prefix}_SUPABASE_ANON_KEY`];
if (env === 'prod' && anon) {
  const res = await fetch(`${api}/rest/v1/rpc/app_now`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(20_000),
  }).catch(() => fail('clock: no answer'));
  if (!res.ok) fail(`clock: HTTP ${res.status}`);
  const drift = Math.abs(systemClock.now().toMillis() - Date.parse((await res.json()) as string));
  if (!(drift < 10 * 60_000)) fail('clock: the database is not on real time (is test mode on?)');
  console.log('smoke: ok: clock is real');
} else if (env === 'prod') {
  console.log('smoke: skipped: clock check (PROD_SUPABASE_ANON_KEY not set)');
}
