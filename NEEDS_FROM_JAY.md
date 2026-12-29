# Needs from Jay

Append, don't overwrite. Never paste a secret into this repo.

## Accounts, keys and secrets

- [ ] Phase 1 production setup: follow `docs/PRODUCTION.md` (prod Supabase project, GitHub
      `production` environment, backups repo and token, age key, smoke user, failure emails).
- [ ] GitHub variables `VAPID_PUBLIC_KEY` and `SHORTCUT_URL` (staging and production). Keep the VAPID
      private keys in your password manager.
- [ ] `CRON_SECRET` function secret plus Vault `project_url` and `cron_secret`, per project
      (`docs/STAGING.md`, "Cron jobs"). Without them no season opens, locks or scores.

## Manual tests

- [ ] On-iPhone parts of checkpoints P1.1–P1.7; the Phase 0 7-day phone test (skipped).
- [ ] P2.7: 3-day run on staging with 4 accounts on real phones.

## Check before launch: Vancouver time zone

The local Edge Functions runtime has old time zone data (Vancouver shows as UTC-8 in January; it
should be UTC-7). Game scoring now takes the local hour from Postgres, so results are right. `/sync`
still splits days with the runtime's data, so a Vancouver player's steps between 11 PM and midnight
could land on the wrong day if the hosted runtime is also old. Check this on staging.

## Decisions I made (please review)

| Question                                         | What the code does                                               |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| 10K Jackpot when the bonus was changed           | Always +10.00                                                    |
| Pure Steps and flight points                     | Flights don't score                                              |
| Half-hour zones: an hour straddling 8 PM or 9 AM | The hour's local start time decides                              |
| Streak                                           | Head-to-head games only                                          |
| Forfeit and Points Against                       | Adds nothing                                                     |
| Game between two players who both left           | No result                                                        |
| Leaving mid-season                               | Days already ended in your zone stand; today onward is forfeited |
| Repeat modifier types in a season                | Allowed                                                          |
| 5 players with exactly 7 regular days left       | No short season; starts on the 1st                               |

## Not built

- How a mid-month first season starts (who triggers it, when sign-ups lock). The plan doesn't say.
- Commissioner settings screen (the `/api/admin/settings` endpoint exists), remove player, cancel
  season.
- I added a small Join / Withdraw card on the Fantasy tab so people can sign up.

## Phase 3 decisions (please review)

| Question                                                    | What the code does                                                                 |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Someone leaves during the rest day(s)                       | Next eligible player takes the seed                                                |
| Leaving during playoffs, game days already ended            | Those games stand; then the opponent advances                                      |
| Both players in a series leave                              | Nobody advances; the other semifinal winner is champion, or no champion            |
| Modifiers in playoffs (when the commissioner turns them on) | Drawn from the same per-season count, over regular + playoff days                  |
| Consolation Race tie                                        | More steps, then better regular-season rank; leavers can't win                     |
| When a season is "final"                                    | Once the champion is decided and every Consolation Race day is locked              |
| Remove player                                               | Removes from the season only, not the crew; before the lock they can sign up again |
| Cancel season                                               | Allowed until a champion is decided; sign-ups for that month don't reopen          |
| "Short-season start" setting                                | Not on the commissioner screen (mid-month first season still not built)            |
| Career "all-time record"                                    | Regular season; playoff record is shown separately. Cancelled seasons don't count  |
| Average, best and worst game                                | Head-to-head games only (not byes)                                                 |
| Crew Game MVP                                               | Best Crew record of a finished season, then more points; active players only       |
| 7-day 10K streak badge                                      | Once per player, dated on the seventh day; season days only                        |
| Tied record                                                 | The earliest holder keeps it                                                       |
| P3.4 snapshot test                                          | Uses two hand-built seasons in pgTAP, not a sim seed                               |
| Admin flag                                                  | A separate `app_admins` table that no client can write                             |
| Nightly check of a season with a deleted account            | Skipped: the deleted hours make a recompute impossible                             |
| Admin "sync errors" column                                  | Not shown: rejected syncs aren't stored                                            |

## Phase 3 setup and manual tests

- [ ] Make yourself admin, per project, in the Supabase SQL editor:
      `insert into public.app_admins select id from public.users where username = '<yours>';`
      Then open `/admin`. It should show recent cron runs and, after one night, "all pass".
- [ ] Checkpoint P3.2 on an iPhone: the Bracket tab, champion banner and confetti.
- [ ] No new dependencies were added in Phase 3.

## Phase 4 keys and secrets

- [ ] VAPID keys, one pair per project: `npx web-push generate-vapid-keys`. Then
      Supabase → Edge Functions → Secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
      `VAPID_SUBJECT` (`mailto:<your email>`). Put the same public key in the GitHub variable
      `VAPID_PUBLIC_KEY`. Until the secrets are set, notifications are queued and marked sent
      without sending.
- [ ] `CRON_SECRET` (above) also guards the new `push` function. No new cron job is needed.
- [ ] Phone that subscribed before the keys existed: turn notifications on again in Profile.

## Phase 4 manual tests

- [ ] P4.1: test push to your iPhone (Home Screen app, notifications allowed). Tapping opens Fantasy.
      `curl -X POST https://<ref>.supabase.co/functions/v1/push -H "CRON_SECRET: <secret>" -d '{"test_user_id":"<your user id>"}'`
- [ ] P4.5: two phones trade reactions live, and a nudge arrives.
- [x] CI is green on this branch (includes the e2e suite on WebKit).

## Phase 4 decisions (please review)

| Question                               | What the code does                                                        |
| -------------------------------------- | ------------------------------------------------------------------------- |
| "Priya. She's 6-2" copy                | Uses the name instead of a pronoun; the record is head-to-head            |
| How late a timed alert may still send  | Matchup until 8 PM, 9 AM reminder until noon, evening ones until midnight |
| "Opponent took the lead"               | Only when the lead changes hands; the day's first lead is silent          |
| Clinched / eliminated                  | Sent once, only when certain; a possible tie at the line stays undecided  |
| Challenge and Journey notifications    | Arrive with Phase 5                                                       |
| 30-day average                         | Days with data in the 30 days before, voided ones excluded                |
| Flags outside a season                 | None: only days that count in a season go to review                       |
| Vote changes; "stand" vs no vote       | Can change until close; only void votes count                             |
| Review window                          | Closes 24 h after the noon lock, even if everyone voted earlier           |
| Player in two crews with a flagged day | One review, in the earlier season                                         |
| Voided day elsewhere                   | 0 steps on the leaderboard and in the matchup                             |
| Nudge limit                            | One per sender and friend per day (sender's zone)                         |
| Reaction emoji                         | 👏 🔥 😂 😤 👀 💀                                                         |
| Deleting comments                      | Only your own; no commissioner moderation                                 |

No paid services. One new dependency, from the plan's list: `@negrel/webpush` 0.5.0 (JSR).

Fixed on the way: opening a game page could crash (two live-update channels with one name).

## Phase 5 decisions (please review)

| Question                                  | What the code does                                                                       |
| ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| Watch metrics in challenges (§7.2 vs §14) | Not built: the Shortcut never sends workouts or calories (§14). Steps and flights only   |
| Start date                                | Today up to 30 days ahead; 1 to 14 days (both types)                                     |
| Accepting an invite                       | Until the start date ends in your zone; you can change your answer until then            |
| Day with no data / voided day             | No data scores 0 steps (penalties apply); a voided day scores 0                          |
| Race tie                                  | More steps; a full tie means co-winners                                                  |
| King of the Hill                          | Most crowns, then points, then steps; a fully tied day crowns both; no steps, no crown   |
| A player leaves the crew                  | Listed last, can't win; crowns already won stay in the history                           |
| Nobody accepts                            | The challenge ends with no winner                                                        |
| Commissioner or creator cancelling        | Not built (the plan doesn't ask)                                                         |
| First Journey route                       | The commissioner picks it, like later ones                                               |
| Which days move the marker                | Locked days of members, from the start date or join date; miles stay when someone leaves |
| Next route's start                        | The day the last one finished, so no distance is lost or counted twice                   |
| A day voided after it moved the marker    | The miles come off; milestones already announced stay                                    |
| Several cities passed at once             | One push, for the furthest                                                               |
| Period filters                            | Current members, including today's live distance                                         |
| Route mileage and city positions          | Rounded road distances I typed in; check any that look off                               |

## Phase 5 manual tests

- [ ] P5.2: create a 3-day Race on your phone; a friend accepts it.
- [ ] P5.3: on an iPhone, check the Journey map loads OpenFreeMap tiles (they were blocked here, so
      only the drawn fallback was seen) and the marker sits on the route.
- [ ] No new keys, secrets or cron jobs. New free dependency from the plan's stack: `maplibre-gl`.
- [ ] `pnpm e2e` ran on Chromium only here; WebKit runs in CI.
