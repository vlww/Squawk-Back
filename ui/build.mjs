// Bundles the Custom UI apps into static/<app>/ (HTML, JS, CSS, fonts, logo: all local, no CDNs).
import { build } from 'esbuild';
import { mkdirSync, writeFileSync, rmSync, copyFileSync } from 'node:fs';

const apps = { home: 'Squawk Back', panel: 'Squawk Trail' };
const watch = process.argv.includes('--watch');

for (const [app, title] of Object.entries(apps)) {
  const out = `static/${app}`;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  await build({
    entryPoints: { main: `ui/${app}/main.tsx` },
    bundle: true,
    minify: !watch,
    sourcemap: false,
    format: 'iife',
    target: ['chrome110', 'firefox110', 'safari16'],
    outdir: out,
    assetNames: 'assets/[name]',
    jsx: 'automatic',
    // Fonts and the logo are emitted as files next to the bundle and referenced by relative URL.
    loader: { '.svg': 'file', '.woff2': 'file' },
    publicPath: '.',
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'warning',
  });
  copyFileSync('assets/brand/favicon-32.png', `${out}/favicon.png`);
  writeFileSync(
    `${out}/index.html`,
    `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="icon" href="./favicon.png">
<link rel="stylesheet" href="./main.css">
</head>
<body>
<div id="root"></div>
<script src="./main.js"></script>
</body>
</html>
`,
  );
  console.log(`built ${out}`);
}
