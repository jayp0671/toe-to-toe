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
