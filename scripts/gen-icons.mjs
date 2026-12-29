// Generates app icons and Apple splash images from apps/web/brand/icon.svg (docs/PLAN.md B6).
// Run: pnpm gen:icons. Set PUPPETEER_EXECUTABLE_PATH if Chrome is not found.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const web = 'apps/web';
const out = `${web}/public/icons`;
mkdirSync(out, { recursive: true });
const icon = `${web}/brand/icon.svg`;
const run = (...args) =>
  execFileSync('pnpm', ['exec', 'pwa-asset-generator', ...args], {
    stdio: ['ignore', 'pipe', 'inherit'],
  }).toString();

// Icons are full-bleed squares: iOS rounds the corners itself.
const square = `${out}/icon-square.svg`;
writeFileSync(square, readFileSync(icon, 'utf8').replace(' rx="112"', ''));
run(square, out, '--icon-only', '--type', 'png', '--padding', '0', '--opaque', 'true');

// Splash: the bg color with the icon centered, dark and light.
let links = '';
for (const [scheme, background, dark] of [
  ['dark', '#0a0d12', true],
  ['light', '#f6f7f9', false],
]) {
  const stdout = run(
    icon,
    `${out}/splash`,
    '--splash-only',
    '--portrait-only',
    '--background',
    background,
    '--padding',
    'calc(50vh - 10%) calc(50vw - 20%)',
    '--type',
    'png',
    '--path',
    '/icons/splash',
    ...(dark ? ['--dark-mode'] : []),
  );
  links += stdout.match(/<link[^>]*apple-touch-startup-image[^>]*>/g)?.join('\n') ?? '';
  console.log(`splash: ${scheme}`);
}
// The tool writes file-system paths; the built app serves public/ from the root.
writeFileSync(
  `${web}/brand/splash-links.html`,
  links.replace(/href="[^"]*\/splash\//g, 'href="/icons/splash/'),
);
copyFileSync(icon, `${out}/icon.svg`);
rmSync(square);
