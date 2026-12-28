# Progress

Read this first. Plan: `docs/PLAN.md`. Build prompts and checkpoints: `docs/PROMPTS.md`.

## Where we are (2026-12-28)

- Done in code: Phase 0 (P0.1–P0.8): scaffold, clock, sync schema + RLS, de-dup engine, `/sync`,
  Shortcut guide, `/debug` page, staging deploy workflow, sync report.
- Jay decided (2026-12-28): finish the Phase 0 phone test before any Phase 1 work.
- Staging deployed 2026-12-28 (https://staging.toe-to-toe.pages.dev), custom Gmail SMTP for codes.
- Not done: tester profiles, Shortcut on phones, 7-day sync report (PLAN §16).
- Next: finish the 7-day phone test (`docs/STAGING.md` 6-7, `shortcut/`). Then P1.1.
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
- Choices to confirm with Jay: username 3-20 of a-z 0-9 _; photo avatars have public (unguessable)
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
