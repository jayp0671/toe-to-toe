/**
 * Restore drill (docs/PLAN.md Appendix A4): decrypt a backup and restore it into the LOCAL stack.
 *
 *   AGE_PRIVATE_KEY=AGE-SECRET-KEY-... pnpm restore-drill path/to/t2t-prod-YYYY-MM-DD.sql.age
 *
 * Needs the `age` tool and a running local Supabase. It wipes the local database. The key is passed
 * to age on stdin and never written anywhere. The full invariant checks arrive with the invariants
 * job (P2); until then this checks that players and crews came back consistent.
 */
import { execFileSync } from 'node:child_process';

const file = process.argv.slice(2).find((a) => a !== '--');
const key = process.env['AGE_PRIVATE_KEY'];
if (!file || !key) {
  console.error('usage: AGE_PRIVATE_KEY=... pnpm restore-drill <backup.sql.age>');
  process.exit(2);
}

const data = execFileSync('age', ['--decrypt', '--identity', '-', file], {
  input: `${key}\n`,
  maxBuffer: 1024 ** 3,
});

execFileSync('pnpm', ['exec', 'supabase', 'db', 'reset', '--no-seed'], { stdio: 'inherit' });

const psql = (input: string | Buffer, ...args: string[]) =>
  execFileSync(
    'docker',
    [
      'exec',
      '-i',
      'supabase_db_toe-to-toe',
      'psql',
      '-U',
      'supabase_admin',
      '-d',
      'postgres',
    ].concat(['-v', 'ON_ERROR_STOP=1', '-q'], args),
    { input, encoding: 'utf8' },
  );

// Migrations seed app_config, which the dump also holds. Replica role skips triggers and FK order.
psql(
  Buffer.concat([
    Buffer.from('truncate public.app_config;\nset session_replication_role = replica;\n'),
    data,
  ]),
  '--single-transaction',
);

const result = psql(
  `select
     (select count(*) from public.users),
     (select count(*) from public.users u where not exists
        (select 1 from auth.users a where a.id = u.id)),
     (select count(*) from public.crews c where not exists
        (select 1 from public.crew_members m where m.crew_id = c.id
           and m.user_id = c.commissioner_id and m.role = 'commissioner'));`,
  '-t',
  '-A',
);
const [players, orphanUsers, brokenCrews] = result.trim().split('|').map(Number);
if (!players || orphanUsers || brokenCrews) {
  console.error(
    `restore-drill: FAIL: players=${players} orphans=${orphanUsers} crews=${brokenCrews}`,
  );
  process.exit(1);
}
console.log(`restore-drill: OK: ${players} players restored, crews consistent`);
