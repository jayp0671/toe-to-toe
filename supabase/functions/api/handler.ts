/**
 * /functions/v1/api/* (docs/PLAN.md Appendix A6). Every route needs a signed-in user.
 *
 *   POST /api/sync-key/rotate  Issue a new sync key. The old one stops working.
 *                              Returns the plaintext key once; only its SHA-256 is stored (A9).
 *   POST /api/crew/create      {name}: new crew, caller is commissioner.
 *   POST /api/crew/preview     {invite_code}: crew name and size, before joining.
 *   POST /api/crew/join        {invite_code}
 *   POST /api/crew/leave       {crew_id}
 *   POST /api/push/subscribe   {subscription}: save this device's Web Push subscription.
 *   POST /api/push/prefs       {prefs}: notification types, on all of the caller's devices.
 *   POST /api/season/signup    {season_id, home_tz}: join next season (sign-ups only).
 *   POST /api/season/leave     {season_id}: withdraw, or become Inactive after the lock.
 *   POST /api/admin/settings   {season_id, scoring, modifiers, crew_game_on}: commissioner, before
 *                              the roster lock.
 *   POST /api/admin/short-season   {crew_id, start_date}: commissioner, a first season mid-month.
 *   POST /api/admin/remove-player  {season_id, user_id, confirm: "REMOVE"}: commissioner.
 *   POST /api/admin/cancel-season  {season_id, confirm: "CANCEL"}: commissioner.
 *   POST /api/review/vote      {day_id, vote}: "void" or "stand" on another player's flagged day.
 *   POST /api/day/note         {day_id, text}: explain your own flagged day.
 *   POST /api/react            {game_id, emoji or text}: a reaction or one line on a game card.
 *   POST /api/nudge            {to}: a push to a crew member, one per pair per day.
 *   POST /api/challenge/create  {crew_id, type, invitees, start_date, days, scoring}
 *   POST /api/challenge/respond {challenge_id, accept}
 *   POST /api/journey/start     {crew_id, route_id}: commissioner, when no route is under way.
 *   POST /api/test/clock       {now}: move the fake clock. 404 unless test mode is already on, which it
 *                              never is in production.
 *   POST /api/account/delete   {confirm: "DELETE"}
 */
import {
  createCrewSchema,
  inviteCodeSchema,
  leaveCrewSchema,
} from '../../../packages/engine/src/schemas/crew.ts';
import {
  deleteAccountSchema,
  pushPrefsSchema,
} from '../../../packages/engine/src/schemas/account.ts';
import {
  challengeCreateSchema,
  challengeRespondSchema,
} from '../../../packages/engine/src/schemas/challenge.ts';
import { journeyStartSchema } from '../../../packages/engine/src/schemas/journey.ts';
import { pushSubscribeSchema } from '../../../packages/engine/src/schemas/push.ts';
import {
  cancelSeasonSchema,
  removePlayerSchema,
  seasonLeaveSchema,
  seasonSettingsSchema,
  seasonSignupSchema,
  shortSeasonSchema,
} from '../../../packages/engine/src/schemas/season.ts';
import {
  dayNoteSchema,
  nudgeSchema,
  reactSchema,
  reviewVoteSchema,
} from '../../../packages/engine/src/schemas/social.ts';
import { z } from 'zod';
import type { Db } from '../_shared/db.ts';
import { dispatchDue, type PushSender } from '../_shared/notify.ts';
import {
  CORS_HEADERS,
  bearerToken,
  fail,
  json,
  readTextLimited,
  serverError,
  sha256Hex,
  withCors,
} from '../_shared/http.ts';

export interface ApiDeps {
  db: Db;
  /** Sends a nudge at once instead of at the next tick. */
  send?: PushSender | null;
}

type Route = (ctx: {
  db: Db;
  userId: string;
  req: Request;
  send: PushSender | null;
}) => Promise<Response>;

const ROUTES: Record<string, Partial<Record<string, Route>>> = {
  '/sync-key/rotate': { POST: rotateSyncKey },
  '/crew/create': { POST: createCrew },
  '/crew/preview': { POST: previewCrew },
  '/crew/join': { POST: joinCrew },
  '/crew/leave': { POST: leaveCrew },
  '/push/subscribe': { POST: subscribePush },
  '/push/prefs': { POST: savePrefs },
  '/season/signup': { POST: seasonSignup },
  '/season/leave': { POST: seasonLeave },
  '/admin/settings': { POST: seasonSettings },
  '/admin/short-season': { POST: shortSeason },
  '/admin/remove-player': { POST: removePlayer },
  '/admin/cancel-season': { POST: cancelSeason },
  '/review/vote': { POST: reviewVote },
  '/day/note': { POST: dayNote },
  '/react': { POST: react },
  '/nudge': { POST: nudge },
  '/challenge/create': { POST: createChallenge },
  '/challenge/respond': { POST: respondChallenge },
  '/journey/start': { POST: startJourney },
  '/test/clock': { POST: testClock },
  '/account/delete': { POST: deleteAccount },
};

/** The route part of the path: /functions/v1/api/sync-key/rotate and /api/sync-key/rotate both give /sync-key/rotate. */
function routeOf(url: string): string {
  const path = new URL(url).pathname.replace(/\/+$/, '');
  return path.replace(/^(?:\/functions\/v1)?\/api(?=\/|$)/, '') || '/';
}

export function createApiHandler({
  db,
  send = null,
}: ApiDeps): (req: Request) => Promise<Response> {
  // The web app calls /api from the browser. Auth is a bearer token (never a cookie), so any
  // origin may call; the preflight needs no auth (the gateway lets OPTIONS through).
  const handle = async (req: Request): Promise<Response> => {
    const methods = ROUTES[routeOf(req.url)];
    if (!methods) return fail(404, 'not_found', 'No such endpoint.');
    const route = methods[req.method];
    if (!route) return fail(405, 'method_not_allowed', `Use ${Object.keys(methods).join(', ')}.`);

    const token = bearerToken(req);
    if (!token) return fail(401, 'unauthorized', 'Sign in first.');
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return fail(401, 'unauthorized', 'Sign in first.');

    return route({ db, userId: data.user.id, req, send });
  };
  return async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
    try {
      return withCors(await handle(req));
    } catch (error) {
      // The details go to the function log only, never to the client.
      console.error('api failed', error);
      return withCors(serverError());
    }
  };
}

/** 32 random bytes as base64url without padding (43 characters). */
function newSyncKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function rotateSyncKey({ db, userId }: { db: Db; userId: string }): Promise<Response> {
  const key = newSyncKey();
  const { error } = await db.rpc('sync_key_rotate', {
    p_user_id: userId,
    p_key_hash: await sha256Hex(key),
  });
  if (error) {
    // 23503: the signed-in user has no profile row yet.
    if (error.code === '23503')
      return fail(409, 'no_profile', 'Finish setting up your profile first.');
    throw new Error(error.message);
  }
  return json(200, { ok: true, key });
}

/** The request body checked against a shared schema, or undefined. */
async function body<T>(req: Request, schema: z.ZodType<T>): Promise<T | undefined> {
  const text = await readTextLimited(req, 2048);
  if (text === undefined) return undefined;
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    return undefined;
  }
}

const badRequest = () => fail(400, 'bad_request', 'Check what you entered.');

const JOIN_ERRORS: Record<string, [number, string]> = {
  bad_code: [404, 'That invite code does not match a crew.'],
  already_member: [409, 'You are already in this crew.'],
  full: [409, 'This crew is full (12 members).'],
  removed: [403, 'You were removed from this crew.'],
};

/** 8 characters without 0/O or 1/I, so a code can be read aloud. */
function newInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => alphabet[b % 32]).join('');
}

const testClockSchema = z.object({ now: z.iso.datetime() });

interface Ctx {
  db: Db;
  userId: string;
  req: Request;
}

async function createCrew({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, createCrewSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('crew_create', {
    p_user_id: userId,
    p_name: input.name,
    p_invite_code: newInviteCode(),
  });
  if (error) {
    if (error.code === '23503')
      return fail(409, 'no_profile', 'Finish setting up your profile first.');
    throw new Error(error.message);
  }
  return json(200, { ok: true, crew_id: data });
}

/** Stops one account from guessing invite codes. Undefined means go ahead. */
async function inviteLimit(db: Db, userId: string): Promise<Response | undefined> {
  const { data, error } = await db.rpc('invite_blocked', { p_user_id: userId });
  if (error) throw new Error(error.message);
  return data
    ? fail(429, 'rate_limited', 'Too many wrong codes. Try again in an hour.')
    : undefined;
}

async function inviteMiss(db: Db, userId: string): Promise<void> {
  const { error } = await db.rpc('invite_miss', { p_user_id: userId });
  if (error) throw new Error(error.message);
}

async function previewCrew({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, inviteCodeSchema);
  if (!input) return badRequest();
  const limited = await inviteLimit(db, userId);
  if (limited) return limited;
  const crew = await db
    .from('crews')
    .select('name, crew_members(status)')
    .eq('invite_code', input.invite_code)
    .maybeSingle();
  if (crew.error) throw new Error(crew.error.message);
  if (!crew.data) {
    await inviteMiss(db, userId);
    return fail(404, 'bad_code', 'That invite code does not match a crew.');
  }
  const members = crew.data.crew_members.filter((m) => m.status === 'active').length;
  return json(200, { ok: true, name: crew.data.name, members });
}

async function joinCrew({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, inviteCodeSchema);
  if (!input) return badRequest();
  const limited = await inviteLimit(db, userId);
  if (limited) return limited;
  const { data, error } = await db.rpc('crew_join', {
    p_user_id: userId,
    p_invite_code: input.invite_code,
  });
  if (error) {
    if (error.code === '23503')
      return fail(409, 'no_profile', 'Finish setting up your profile first.');
    throw new Error(error.message);
  }
  const row = data[0];
  if (!row) throw new Error('crew_join returned nothing');
  if (row.result === 'joined') return json(200, { ok: true, crew_id: row.crew_id });
  if (row.result === 'bad_code') await inviteMiss(db, userId);
  const [status, message] = JOIN_ERRORS[row.result] ?? [500, 'Could not join.'];
  return fail(status, row.result, message);
}

async function leaveCrew({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, leaveCrewSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('crew_leave', {
    p_user_id: userId,
    p_crew_id: input.crew_id,
  });
  if (error) throw new Error(error.message);
  if (data === 'left') return json(200, { ok: true });
  return data === 'last_member'
    ? fail(409, 'last_member', 'You are the only member, so you cannot leave.')
    : fail(404, 'not_member', 'You are not in that crew.');
}

async function subscribePush({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, pushSubscribeSchema);
  if (!input) return badRequest();
  const { endpoint, keys } = input.subscription;
  // Keyed by device: a phone that changes account moves to the new one.
  // A new device starts with the preferences already chosen on another.
  const other = await db.from('push_subscriptions').select('prefs').eq('user_id', userId).limit(1);
  if (other.error) throw new Error(other.error.message);
  const prefs = other.data[0]?.prefs ?? {};
  const { error } = await db
    .from('push_subscriptions')
    .upsert({ endpoint, keys, prefs, user_id: userId }, { onConflict: 'endpoint' });
  if (error) {
    if (error.code === '23503')
      return fail(409, 'no_profile', 'Finish setting up your profile first.');
    throw new Error(error.message);
  }
  return json(200, { ok: true });
}

async function savePrefs({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, pushPrefsSchema);
  if (!input) return badRequest();
  const { error } = await db
    .from('push_subscriptions')
    .update({ prefs: input.prefs })
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  return json(200, { ok: true });
}

const SEASON_ERRORS: Record<string, [number, string]> = {
  not_found: [404, 'That season was not found.'],
  closed: [409, 'That can no longer be changed for this season.'],
  forbidden: [403, 'Only the commissioner can do that.'],
};

function seasonResult(data: unknown, error: { message: string } | null): Response {
  if (error) throw new Error(error.message);
  if (data === 'ok') return json(200, { ok: true });
  const [status, message] = SEASON_ERRORS[String(data)] ?? [500, 'Could not save.'];
  return fail(status, String(data), message);
}

async function seasonSignup({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, seasonSignupSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('season_signup', {
    p_user_id: userId,
    p_season_id: input.season_id,
    p_home_tz: input.home_tz,
  });
  return seasonResult(data, error);
}

async function seasonLeave({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, seasonLeaveSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('season_leave', {
    p_user_id: userId,
    p_season_id: input.season_id,
  });
  return seasonResult(data, error);
}

async function seasonSettings({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, seasonSettingsSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('season_settings', {
    p_user_id: userId,
    p_season_id: input.season_id,
    p_scoring: input.scoring,
    p_modifiers: input.modifiers,
    p_crew_game: input.crew_game_on,
  });
  return seasonResult(data, error);
}

const SHORT_SEASON_ERRORS: Record<string, [number, string]> = {
  forbidden: [403, 'Only the commissioner can start a season.'],
  bad_date: [400, 'Pick a later day this month, with at least 11 days left.'],
  not_first: [409, 'Only a first season can start mid-month.'],
};

async function shortSeason({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, shortSeasonSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('season_start_short', {
    p_user_id: userId,
    p_crew_id: input.crew_id,
    p_start: input.start_date,
  });
  if (error) throw new Error(error.message);
  if (data === 'ok') return json(200, { ok: true });
  const [status, message] = SHORT_SEASON_ERRORS[data] ?? [500, 'Could not save.'];
  return fail(status, data, message);
}

async function removePlayer({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, removePlayerSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('season_remove_player', {
    p_actor: userId,
    p_season_id: input.season_id,
    p_user_id: input.user_id,
  });
  return seasonResult(data, error);
}

async function cancelSeason({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, cancelSeasonSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('season_cancel', {
    p_actor: userId,
    p_season_id: input.season_id,
  });
  return seasonResult(data, error);
}

const REVIEW_ERRORS: Record<string, [number, string]> = {
  not_found: [404, 'That day was not found.'],
  forbidden: [403, 'You cannot vote on that day.'],
  closed: [409, 'That review has closed.'],
};

function reviewResult(data: unknown, error: { message: string } | null): Response {
  if (error) throw new Error(error.message);
  if (data === 'ok') return json(200, { ok: true });
  const [status, message] = REVIEW_ERRORS[String(data)] ?? [500, 'Could not save.'];
  return fail(status, String(data), message);
}

async function reviewVote({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, reviewVoteSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('review_vote', {
    p_user_id: userId,
    p_flag_id: input.day_id,
    p_vote: input.vote,
  });
  return reviewResult(data, error);
}

async function dayNote({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, dayNoteSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('day_note', {
    p_user_id: userId,
    p_flag_id: input.day_id,
    p_text: input.text,
  });
  return reviewResult(data, error);
}

async function react({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, reactSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('comment_add', {
    p_user_id: userId,
    p_game_id: input.game_id,
    p_kind: 'emoji' in input ? 'reaction' : 'text',
    p_body: 'emoji' in input ? input.emoji : input.text,
  });
  if (error) throw new Error(error.message);
  return data === 'ok' ? json(200, { ok: true }) : fail(404, 'not_found', 'No such game.');
}

async function nudge({
  db,
  userId,
  req,
  send,
}: Ctx & { send: PushSender | null }): Promise<Response> {
  const input = await body(req, nudgeSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('nudge_send', { p_from: userId, p_to: input.to });
  if (error) throw new Error(error.message);
  if (data === 'already')
    return fail(409, 'already', 'You already nudged them today. Try again tomorrow.');
  if (data !== 'ok') return fail(404, 'not_found', 'They are not in your crew.');
  await dispatchDue(db, send);
  return json(200, { ok: true });
}

const CHALLENGE_ERRORS: Record<string, [number, string]> = {
  forbidden: [403, 'You are not in that crew.'],
  bad_dates: [400, 'Pick a start date from today to 30 days ahead, for 1 to 14 days.'],
  bad_invitees: [400, 'Invite at least one person from your crew.'],
  bad_rules: [400, 'Set a target, or put at least one invited person on the other team.'],
  not_found: [404, 'That challenge was not found.'],
  closed: [409, 'It is too late to change your answer.'],
};

function challengeError(result: string): Response {
  const [status, message] = CHALLENGE_ERRORS[result] ?? [500, 'Could not save.'];
  return fail(status, result, message);
}

async function createChallenge({
  db,
  userId,
  req,
  send,
}: Ctx & { send: PushSender | null }): Promise<Response> {
  const input = await body(req, challengeCreateSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('challenge_create', {
    p_user_id: userId,
    p_crew_id: input.crew_id,
    p_type: input.type,
    p_invitees: input.invitees,
    p_start: input.start_date,
    p_days: input.days,
    p_config: input.scoring,
    p_rules: input.rules,
    p_team_two: input.team_two,
  });
  if (error) throw new Error(error.message);
  const row = data[0];
  if (!row) throw new Error('challenge_create returned nothing');
  if (row.result !== 'ok') return challengeError(row.result);
  await dispatchDue(db, send);
  return json(200, { ok: true, challenge_id: row.challenge_id });
}

async function respondChallenge({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, challengeRespondSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('challenge_respond', {
    p_user_id: userId,
    p_challenge_id: input.challenge_id,
    p_accept: input.accept,
  });
  if (error) throw new Error(error.message);
  return data === 'ok' ? json(200, { ok: true }) : challengeError(String(data));
}

async function startJourney({ db, userId, req }: Ctx): Promise<Response> {
  const input = await body(req, journeyStartSchema);
  if (!input) return badRequest();
  const { data, error } = await db.rpc('journey_start', {
    p_user_id: userId,
    p_crew_id: input.crew_id,
    p_route_id: input.route_id,
  });
  if (error) throw new Error(error.message);
  if (data === 'ok') return json(200, { ok: true });
  return data === 'active'
    ? fail(409, 'active', 'A route is already under way.')
    : fail(403, 'forbidden', 'Only the commissioner can do that.');
}

async function testClock({ db, req }: Ctx): Promise<Response> {
  const config = await db.from('app_config').select('test_mode').eq('id', true).single();
  if (config.error) throw new Error(config.error.message);
  if (!config.data.test_mode) return fail(404, 'not_found', 'No such endpoint.');
  const input = await body(req, testClockSchema);
  if (!input) return badRequest();
  const { error } = await db.from('app_config').update({ fake_now: input.now }).eq('id', true);
  if (error) throw new Error(error.message);
  return json(200, { ok: true });
}

async function deleteAccount({ db, userId, req }: Ctx): Promise<Response> {
  if (!(await body(req, deleteAccountSchema))) return badRequest();
  const avatars = db.storage.from('avatars');
  const files = await avatars.list(userId);
  if (files.error) throw new Error(files.error.message);
  if (files.data.length > 0) {
    const removed = await avatars.remove(files.data.map((f) => `${userId}/${f.name}`));
    if (removed.error) throw new Error(removed.error.message);
  }
  const prepared = await db.rpc('account_prepare_delete', { p_user_id: userId });
  if (prepared.error) throw new Error(prepared.error.message);
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw new Error(error.message);
  return json(200, { ok: true });
}
