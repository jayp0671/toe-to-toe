# Needs from Jay

All the code is written. Work through this in order. Never paste a secret into this repo.

**Deadline:** the January season needs production live and at least 4 sign-ups before **Dec 31,
8 PM** (crew time). If you miss it, the commissioner can still start a short January season (gear
icon on Fantasy) with a first game day by Jan 21 (Jan 18 for 6 or more players), or wait for February.

## 1. Accounts

Staging (Supabase, Cloudflare Pages, GitHub `staging` environment, Gmail SMTP) is already set up.

- [ ] Supabase project `t2t-prod`, free plan (`docs/PRODUCTION.md` §1). Same email templates and SMTP
      as staging.
- [ ] GitHub environment `production` (`docs/PRODUCTION.md` §2).
- [ ] Private repo `toe-to-toe-backups` and a fine-grained token for it (§3).

## 2. Keys and secrets

Do each for **both** staging and production, with different values.

| What                                          | How to make it                        | Where it goes                                                                                                    |
| --------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_ACCESS_TOKEN`                       | supabase.com/dashboard/account/tokens | GitHub secret                                                                                                    |
| `SUPABASE_DB_PASSWORD`                        | set when you create the project       | GitHub secret                                                                                                    |
| `CLOUDFLARE_API_TOKEN`                        | Cloudflare token, "Pages: Edit" only  | GitHub secret                                                                                                    |
| `SUPABASE_PROJECT_REF`, `SUPABASE_ANON_KEY`   | Project Settings                      | GitHub variables                                                                                                 |
| `CLOUDFLARE_ACCOUNT_ID`, `..._PAGES_PROJECT`  | Cloudflare dashboard                  | GitHub variables                                                                                                 |
| VAPID key pair                                | `npx web-push generate-vapid-keys`    | Public: GitHub variable `VAPID_PUBLIC_KEY`. Both, plus `VAPID_SUBJECT` (`mailto:you`): Supabase function secrets |
| `CRON_SECRET`                                 | `openssl rand -hex 32`                | Supabase function secret, and Vault (`docs/STAGING.md`, "Cron jobs")                                             |
| `SMOKE_SYNC_KEY`                              | `openssl rand -hex 32`                | GitHub secret, then the smoke user SQL (`docs/PRODUCTION.md` §5)                                                 |
| `SHORTCUT_URL`                                | the Shortcut's iCloud link (step 3)   | GitHub variable and Supabase function secret                                                                     |
| `PROD_DB_URL` (production only)               | Supabase → Connect → Session pooler   | GitHub secret                                                                                                    |
| `BACKUP_AGE_PUBLIC_KEY`, `BACKUPS_REPO_TOKEN` | `age-keygen`; the token from step 1   | GitHub secrets (keep the age private key in your password manager)                                               |

Without `CRON_SECRET` and the two Vault values, no season opens, locks or scores.

## 3. Merge, deploy, Shortcut

- [ ] Merge the `claude/p7-polish` PR when CI is green. That deploys staging.
- [ ] `git tag v1.0.0 && git push origin v1.0.0`. That deploys production.
- [ ] Production Shortcut: `python3 shortcut/generate.py toe.plist --server https://<prod ref>.supabase.co`,
      sign it as before, import it, share its iCloud link. Set `SHORTCUT_URL`, then re-run the deploy.
      Never share a copy built with `--key`.
- [ ] Make yourself admin in the prod SQL editor:
      `insert into public.app_admins select id from public.users where username = '<yours>';`
- [ ] Turn on GitHub failure emails (§6). Run Actions → backup once, then `pnpm restore-drill <file>`.

## 4. Manual tests (skipped so far)

- [ ] **Vancouver time zone (do this first).** The local functions runtime has old time zone data
      (UTC-8 in January instead of UTC-7). Scoring is right, but `/sync` could put a Vancouver
      player's 11 PM to midnight steps on the wrong day if the hosted runtime is also old.
- [ ] Phones: sign in, onboarding, install to Home Screen, one sync, steps match Health.
- [ ] Test push:
      `curl -X POST https://<ref>.supabase.co/functions/v1/push -H "CRON_SECRET: <secret>" -d '{"test_user_id":"<id>"}'`
- [ ] 3-day season on staging with 4 accounts; Bracket tab; reactions and a nudge between two phones.
- [ ] A 3-day Race challenge; the Journey map loads tiles and the marker sits on the route.
- [ ] `/admin` shows cron runs, and "all pass" the next day. Prod smoke green for 24 h.
- [ ] Home tab loads in under 2 s on a phone over 4G. (Only the sign-in page was measured:
      Lighthouse performance 96, accessibility 100.)
- [ ] Each player: iOS 17+, notifications allowed, 2+ Shortcut automations, right home zone, synced
      before the season starts. Share "How scoring works" and tell one person how to report a problem.
- [ ] Never done: the 7-day phone test and the WebKit run of this branch (CI runs WebKit on the PR).

## 5. Decisions to review

I chose these where the plan didn't say. Tell me any you want changed.

**New in Phase 6**

- 10 wrong invite codes in an hour blocks that account's code entry for an hour.
- One jobs run now plays through everything that's due, including a whole missed playoff.
- Some light-theme colors from the plan (win, warning, opponent) are slightly under the AA contrast
  the plan also asks for when used as small text. I left the plan's colors.

**Scoring and seasons**

- A changed bonus still leaves the 10K Jackpot at +10.00. Pure Steps: flights don't score.
- Half-hour zones: an hour crossing 8 PM or 9 AM counts by its local start time.
- Streaks count head-to-head only. A forfeit adds nothing to Points Against. A game between two
  players who left has no result.
- Leaving mid-season: days already ended stand, today onward is forfeited.
- Modifier types may repeat in a season. In playoffs they come from the same per-season count.
- 5 players with exactly 7 regular days left: no short season, start on the 1st.

**Playoffs and history**

- Someone leaving during rest days: the next eligible player takes the seed. During playoffs, ended
  days stand, then the opponent advances. Both leave: nobody advances.
- Consolation tie: more steps, then regular-season rank. A season is final once the champion is
  decided and every Consolation day is locked.
- Remove player removes from the season only. Cancel is allowed until there is a champion; sign-ups
  don't reopen.
- Career record is the regular season; cancelled seasons don't count. Best/average/worst use
  head-to-head games. Crew MVP: best Crew record, then points. 7-day 10K badge: once. Tied record:
  earliest holder.
- Seasons with a deleted account skip the nightly check. Admin table has no "sync errors" column.

**Alerts, reviews, social**

- Matchup alert may send until 8 PM, 9 AM reminder until noon, evening ones until midnight. "Took the
  lead" only on a real lead change. Clinched/eliminated only when certain. Copy uses names, not
  pronouns.
- 30-day average ignores voided days. No flags outside a season. Votes can change until the window
  closes (24 h after noon lock). Two crews, one flagged day: one review. A voided day is 0 steps
  everywhere.
- One nudge per friend per day. Reactions: 👏 🔥 😂 😤 👀 💀. You delete only your own comments.

**Challenges and Journey**

- Start today to 30 days ahead, 1 to 14 days. Answer until the start date ends.
- No data or voided day scores 0. Race tie: more steps, then co-winners. King of the Hill: crowns,
  points, steps. A player who leaves can't win. Nobody accepts: no winner. No cancel button.
- Commissioner picks every route. Locked days move the marker; miles stay if someone leaves; a later
  void removes miles but keeps announced milestones; one push for the furthest city passed.
- Route mileages are rounded figures I typed in. Check any that look off.

**Added in Phase 7**

- All new challenge types run 1 to 14 days and count locked days only.
- First to X ends on the first day someone reaches the target; two on that day: higher total. Targets
  1,000–500,000 steps or 1–10,000 points. Nobody reaches it: no winner.
- Personal Best: average of days with data in the 30 before the start (voided left out), at least
  1,000; no history counts as 10,000. Steps are capped at 30,000 a day; no bonuses or penalties.
- Team Battle: you pick the teams, you are on Team 1. Sizes may differ; the totals are simply added,
  so penalties count once per person. A leaver's finished days stay with the team.
- Survival: 3 lives and 5,000 steps unless changed (1–5 lives, 1,000–30,000). A voided or unsynced
  day misses. Several left at the end: most lives, then points. All out the same day: most points.
- Mid-month first season: only the commissioner, only if no season has been played; first game later
  this month with at least 11 days left (14 for 6+ players); sign-ups lock 8 PM the night before.
  If it can't be scheduled it is cancelled.
- Reactions are now the plan's set (🔥 😤 👀 💀 👏 🐢); 😂 is gone.

**Left out**

- Watch metrics in challenges. The plan says challenges "can use" them but gives no scoring rule or
  challenge type for them, and §14 says workouts and the like never leave the phone. The Shortcut is
  unchanged. Say how they should score if you want them.
- Hourly Shortcut mode (A10 "v1.1 ... if slow"): the server accepts it; build it only if phones are slow.
- Admin "sync errors" column; native app (P7.3: $99 and a Mac).
- The design pass was checked against the written Appendix B, not on an iPhone. Look through every
  screen on a phone, including pull to refresh.
