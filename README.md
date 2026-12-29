# Toe to Toe

Private step-competition app for one friend crew. Apple Health steps become Fantasy points.
Product rules, data model and build plan: [docs/PLAN.md](docs/PLAN.md) (source: `docs/Toe_to_Toe_Plan.pdf`).
Build prompts: [docs/PROMPTS.md](docs/PROMPTS.md). Working rules for Claude Code: [CLAUDE.md](CLAUDE.md).

## Setup

1. Install: Node (current LTS), pnpm (`corepack enable`), Docker Desktop, Deno 2, GitHub CLI and age.
   The Supabase CLI is installed as a dev dependency (`pnpm exec supabase`).
2. `pnpm install` (also installs the lefthook pre-push hook that runs `pnpm check`).
3. `cp .env.example .env.local` and fill in values as later phases need them.
4. Start Docker Desktop, then `pnpm dev` to run local Supabase and the web app at http://localhost:5173.

## Scripts

| Command                                                    | What it does                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------- |
| `pnpm dev`                                                 | Local Supabase + web app with hot reload                      |
| `pnpm db:reset`                                            | Rebuild the local database from migrations and seed           |
| `pnpm test` / `pnpm test:engine`                           | Vitest unit tests                                             |
| `pnpm test:db`                                             | pgTAP database tests (needs local Supabase running)           |
| `pnpm test:functions`                                      | Deno tests for Edge Functions                                 |
| `pnpm check`                                               | lint + typecheck + test + test:db + test:functions (pre-push) |
| `pnpm gen:types`                                           | Regenerate DB types after a migration                         |
| `pnpm sim` / `pnpm e2e`                                    | Simulated season and browser tests                            |
| `pnpm smoke`, `sync-report`, `restore-drill`, `gen:routes` | Deployed checks, sync report, backup drill, map routes        |

## Layout

See the repo map in [CLAUDE.md](CLAUDE.md).
