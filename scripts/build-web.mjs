// Builds the web app into dist/ and stamps it with a build id, so an open copy of the app
// (e.g. on a phone's home screen) can tell when a newer version has been deployed.
// Used by Netlify (netlify.toml) and `npm run build:web`.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

// Netlify sets COMMIT_REF to the git commit it is building; locally we use the time.
const build = (process.env.COMMIT_REF || `local-${Date.now()}`).slice(0, 12);
const builtAt = new Date().toISOString();

const result = spawnSync('npx', ['expo', 'export', '--platform', 'web'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, EXPO_PUBLIC_BUILD_ID: build, EXPO_PUBLIC_BUILT_AT: builtAt },
});
if (result.status !== 0) process.exit(result.status ?? 1);

writeFileSync('dist/version.json', JSON.stringify({ build, builtAt }));
console.log(`Stamped build ${build}`);
