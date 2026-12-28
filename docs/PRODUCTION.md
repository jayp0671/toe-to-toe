# Production, smoke tests and backups (P1.7)

Do staging first (docs/STAGING.md). Everything here is free. Never paste a secret into this repo.

## 1. Production project

1. Supabase: create `t2t-prod` (Free plan, same region as staging) and set it up like
   docs/STAGING.md §1 steps 2–6, with Site URL `https://<pages-project>.pages.dev`. Set up the same
   custom SMTP as staging.
2. Cloudflare Pages → your project → Settings → check the **production branch** is `main`.

## 2. GitHub environments (repo → Settings → Environments)

Create `production` with the same secrets and variables as `staging` (docs/STAGING.md §3), using the
prod values. Then add:

| Where                | Name                    | Value                                                  |
| -------------------- | ----------------------- | ------------------------------------------------------ |
| both, secret         | `SMOKE_SYNC_KEY`        | a different long random string each (`openssl rand -hex 32`) |
| both, variable       | `VAPID_PUBLIC_KEY`      | from `npx web-push generate-vapid-keys` (one pair each) |
| both, variable       | `SHORTCUT_URL`          | the Shortcut's iCloud link                             |
| production, secret   | `PROD_DB_URL`           | Supabase → Connect → Session pooler URI, with password |
| production, secret   | `BACKUP_AGE_PUBLIC_KEY` | the `age1…` line from step 4                           |
| production, secret   | `BACKUPS_REPO_TOKEN`    | the token from step 3                                  |

Keep the VAPID private keys in your password manager; P4 needs them.

## 3. Backups repo

1. Create a **private** repo `toe-to-toe-backups` with a README.
2. GitHub → Settings → Developer settings → Fine-grained tokens: access to only that repo,
   permission **Contents: read and write**.

## 4. Backup key

On your computer: install `age`, run `age-keygen`. Save the `AGE-SECRET-KEY-…` line in your password
manager and nowhere else. The `age1…` public key goes in `BACKUP_AGE_PUBLIC_KEY`.

## 5. Smoke user (run once in each project's SQL Editor)

First create the auth user: Authentication → Users → Add user → `smoke@<your domain>`, auto-confirm.
Then, with that email and the environment's `SMOKE_SYNC_KEY`:

```sql
with u as (
  insert into public.users (id, email, display_name, username, default_tz, onboarding_step)
  select id, email, 'Smoke', 'smoke', 'America/New_York', 'done'
  from auth.users where email = 'smoke@<your domain>'
  returning id
), k as (
  insert into public.sync_keys (user_id, key_hash)
  select id, encode(extensions.digest('<SMOKE_SYNC_KEY>', 'sha256'), 'hex') from u
)
select public.crew_create(id, 'Smoke Crew', encode(extensions.gen_random_bytes(6), 'hex')) from u;
```

## 6. Failure emails

GitHub → your Settings → Notifications → **Actions**: keep **Email** on, "failed workflows only".

## 7. Release and check (checkpoint P1.7)

1. Merge to `main`, then `git tag v0.1.0 && git push origin v0.1.0`.
2. Watch both `deploy` runs and their smoke steps.
3. Actions → backup → Run workflow. A `.sql.age` file appears in the backups repo.
4. Download it, then `AGE_PRIVATE_KEY=AGE-SECRET-KEY-… pnpm restore-drill <file>` (wipes your local
   database).
