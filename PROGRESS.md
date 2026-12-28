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

## Overnight run (Jay, 2026-12-28)

Jay: finish all the code unattended; skip manual/phone checks; Claude picks sensible rules where unclear
and records them; keep a list of what's needed from Jay (`NEEDS_FROM_JAY.md`). No spending, deploys,
pushes to main or PRs. One session per phase, in order: `claude/p2-engine` (running) -> p3-playoffs ->
p4-engagement -> p5-journey -> p6-launch. The main session checks every 2 hours (scheduled task
`trig_01N6vmhsnsouazB37aTkdVop`).
