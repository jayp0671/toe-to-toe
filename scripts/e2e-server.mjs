// Builds the web app against the local Supabase stack and serves it on :4173 for Playwright.
import { execSync } from 'node:child_process';

const status = execSync('pnpm exec supabase status -o env', { encoding: 'utf8' });
const read = (name) => status.match(new RegExp(`^${name}="?([^"\\n]*)`, 'm'))?.[1] ?? '';
const env = {
  ...process.env,
  VITE_SUPABASE_URL: read('API_URL'),
  VITE_SUPABASE_ANON_KEY: read('ANON_KEY'),
};
execSync('pnpm --filter @t2t/web exec vite build', { stdio: 'inherit', env });
execSync('pnpm --filter @t2t/web exec vite preview --port 4173 --strictPort', {
  stdio: 'inherit',
  env,
});
