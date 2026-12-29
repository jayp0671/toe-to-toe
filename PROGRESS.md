# Progress

Read this first. Plan: `docs/PLAN.md`. Build prompts and checkpoints: `docs/PROMPTS.md`.

## Where we are (2026-12-28)

- Done in code: Phase 0 (P0.1–P0.8): scaffold, clock, sync schema + RLS, de-dup engine, `/sync`,
  Shortcut guide, `/debug` page, staging deploy workflow, sync report.
- Jay decided (2026-12-28): finish the Phase 0 phone test before any Phase 1 work.
- Staging deployed 2026-12-28 (https://staging.toe-to-toe.pages.dev), custom Gmail SMTP for codes.
- First real sync worked 2026-12-28 (Jay, Shortcut built by `shortcut/generate.py`, signed at
  sign.shortcuty.app). Phone had `device_tz` typed by hand; the generator now sends "unknown".
- Jay's automation works. Jay decided (2026-12-28) to skip the 7-day real-phone test for now and use
  simulated data. Phase 0 exit is NOT proven on friends' phones; only the seeded local report passes.
- Next: P2 in its own session (from `claude/p1-foundation`). Friends' Shortcut: `shortcut/generate.py`.
- Jay (2026-12-28): each new phase (P1 onward) runs in its own new session, not the main chat.

## Phase 1 (branch claude/p1-foundation)

- Jay asked (2026-12-28) to build Phase 1 while the phone test runs.
- P1.1 done: tokens, shell, tabs, components, `/dev/components`, PWA, `pnpm gen:icons`.
  Added jsdom (needed by Testing Library).
- P1.2 done: email-code sign-in, profile, avatar, home zone, E2E.
- P1.3 done: crews (create/preview/join/leave, commissioner transfer), Crew screen.
- P1.4 done: onboarding (saved in users.onboarding_step), push subscription storage, sync setup.
  Jay to add GitHub staging variables `VAPID_PUBLIC_KEY` and `SHORTCUT_URL`.
  Existing staging testers will see onboarding from the crew step once.
- P1.5 done: Home, live leaderboard. P1.6 done: settings, delete account, /privacy.
- P1.7 code done (smoke, deploy/smoke/backup workflows, restore drill). Jay: follow
  `docs/PRODUCTION.md`, then checkpoint P1.7. Not yet covered by smoke: jobs-tick, push dry run,
  DB size, invariants (arrive with P2/P4). No check yet that prod has the fake clock off.
  CI now runs the real e2e on WebKit; not tried yet (cloud containers only have Chromium).
- Checkpoints P1.1–P1.6 still need the on-iPhone parts.
- P2 note: deleting an account removes the users row, so game tables must not cascade from it.
- Also confirmed: week starts Monday; equal steps share a rank; deleting the only member
  of a crew removes that crew.
- Confirmed by Jay (2026-12-28): username 3-20 of a-z 0-9 _; photo avatars have public (unguessable)
  URLs; a member who left can rejoin (tenure restarts); "removed" can't; the only member can't leave.
- E2E in cloud containers: `E2E_BROWSER=chromium` (no WebKit). If local functions fail with
  `UnknownIssuer`, copy the host Deno npm cache (plus each package's registry.json) into the
  edge runtime container at `/root/.cache/deno/npm` and restart it.

## Facts

- The app is a web app (PWA) + Apple Shortcut, not native Swift (PLAN §10). The Swift skills in
  `.claude/skills` only matter for the optional native upgrade ($99/yr).
- Cloud sessions are Linux: no iOS builds.
- Superpowers is vendored as plain skills, without its session-start hook.
- PLAN §16 dates have slipped; per the plan, the first season then moves to February.

## Milestones left

1. P1 Foundation: shell, auth, crews, onboarding, home, settings, production pipeline
2. P2 Fantasy engine: scoring, standings, scheduler, locks, simulator, UI
3. P3 Playoffs and history
4. P4 Push, modifiers, flags, social, e2e
5. P5 Challenges and Journey
6. Beta and launch (rest of PROMPTS.md)

## Phase 2 (branch claude/p2-engine)

- P2.1 done: `scoring.ts` (`scoreDay`, `scoreTotals`), scoring config schema; /sync and the
  leaderboard use real scoring.
- Ask Jay (current reading in brackets): 10K Jackpot when the commissioner changed the bonus
  [always 10.00]; does Pure Steps drop flight points [yes]; half-hour zones, where an hour row
  straddles 8 PM / 9 AM [the row's local start time decides].
- P2.2 done: `crew-game.ts`, `standings.ts`, `random.ts`.
- Ask Jay (P2.2): streak counts head-to-head only? [yes]; a forfeit adds nothing to PA [yes]; a
  game between two Inactive players has no result [yes].
- P2.3 done: `scheduler.ts` (added fast-check, named by the plan).
- Ask Jay (P2.3): a 5-player crew with exactly 7 regular days left (start 11 days before month
  end) can't avoid back-to-back byes, so no short season there; it starts on the 1st [current].
- P2.4 done: season tables + RLS, `jobs-season`, `/api/season/signup|leave`,
  `/api/admin/settings`, modifier draw. Jay: add `CRON_SECRET` (docs/STAGING.md). Not built:
  `/api/admin/remove-player`, `/cancel-season`; the mid-month first season.
- Ask Jay (P2.4): how does a mid-month first season start (who triggers it, when do sign-ups
  lock)? Leaving mid-season: does yesterday's not-yet-locked game stand [yes]? May a modifier
  type repeat in a season [yes]?
- P2.5 done: `jobs-tick`, `season-results.ts`; seasons move to `rest` when the regular season is
  decided. Flags/review come in P4.4.
- P2.6 done: `invariants.ts`, `pnpm sim` (9 players passes). Local functions need the Deno cache
  workaround above, and a restart after adding engine files.
- P2.7 done: Fantasy tab (matchup, schedule, standings, game detail), sign-up card, E2E. Don't run
  `pnpm sim` and `pnpm check` at once: they share the local database.
- Open items and decisions for Jay: `NEEDS_FROM_JAY.md`.

## Phase 3 (branch claude/p3-playoffs)

- P3.1 done: `playoffs.ts`, `season_apply_playoffs`, champion, Consolation Race entry list. Sim
  (8 players, ET+PT, seed 7) passes with semis Jan 26-28 and final Jan 29-31.
- Cloud setup: `npm i -g deno@2`; after adding engine files restart Supabase (stop/start).
- P3.2 done: Bracket sub-tab (projected bracket, series dots, champion, confetti).
- P3.3 done: remove-player, cancel-season, commissioner screen (gear), season audit log (view
  `season_audit_log`), `--chaos` dropout in sim (9 players ET+AT seed 3 passes).
- P3.4 done: history views, careers, head-to-head, record book, trophies, season archive.
- P3.5 done: `jobs-invariants` (nightly), `/admin` page. **Phase 3 code is complete**: `pnpm check`,
  e2e (Chromium) and sims for 8, 9 and 10 players to a champion pass. Next: Phase 4 (new session).

## Phase 4 (branch claude/p4-engagement)

- P4.1: `push` function, `notification_queue`, `_shared/notify.ts` (queued by jobs-tick and /sync),
  `public/push-sw.js`. Needs VAPID secrets (NEEDS_FROM_JAY.md).
- P4.2: `notifications.ts` (engine, pure); the sim checks matchup, modifier, sync_final and
  final_result counts. P4.3: modifier badge and sheet. P4.4: `flags.ts`, `day_flags`, Reviews tab.
- P4.5: comments, reactions, nudges. P4.6: `season.spec.ts`, `/api/test/clock` (test mode only).
- Local functions: after `db reset`, adding engine files or a new JSR/npm import, copy both `npm`
  and `remote` from the host Deno cache into the edge runtime container and restart it. A season sim
  now takes 8-12 minutes, so run it in the background.
- Next: Phase 5 (challenges and Journey), in a new session.

## Phase 5 (branch claude/p5-journey)

- P5.1: `challenges.ts` (engine), migration `..._challenges.sql`, `/api/challenge/*`,
  `_shared/challenges_job.ts`. P5.2: Challenges tab, create flow, detail, Home cards.
- P5.3: `routes.ts` + `journey.ts`, `pnpm gen:routes`, migration `..._journey.sql`,
  `/api/journey/start`, Journey screen (MapLibre, SVG fallback). Added `maplibre-gl`.
- Next: Phase 6 (launch hardening), in a new session.
- Cloud setup: `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io`; the Deno cache copy also needs each
  npm package's `registry.json`.

## Phase 6 (branch claude/p6-launch)

- P6.1 code done. Fixed: one jobs-tick run now catches up a whole bracket (the "playoff games differ"
  report was that plus e2e seasons left behind; e2e now deletes them). Added: RLS audit pgTAP,
  invite-code limit, plain 500 errors, error boundary, lazy screens, prod fake-clock smoke check.
  Shortcut guide now matches `generate.py`. Lighthouse (sign-in page): 96 / 100.
- What's left is Jay's: `NEEDS_FROM_JAY.md` (accounts, secrets, merge, deploy, phone tests).

## Phase 7 (branch claude/p7-polish)

- P7.1 design pass: Stats tab (was "coming soon"), Home matchup and Crew Game cards, sticky top bar
  with your avatar, tab badges, pull to refresh, offline time, the B5 reaction set, today's steps and
  record on the Crew screen.
- P7.2: First to X, Personal Best, Team Battle, Survival (engine, `..._challenge_types.sql`, UI).
- Mid-month first season: `..._short_season.sql`, `/api/admin/short-season`, commissioner screen.
- Not built (reasons in NEEDS_FROM_JAY.md): Watch metrics, hourly Shortcut mode, native app (P7.3).
- Cloud setup: if workers fail to boot on `deno.lock`, every npm package in the host Deno cache
  needs a `registry.json` (curl it) before copying the cache into the edge runtime container.
