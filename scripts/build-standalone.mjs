import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const outPath = process.argv[2];
if (!outPath) {
  console.error('Usage: node scripts/build-standalone.mjs <output.html>');
  process.exit(1);
}

const root = process.cwd();
const esbuildBin = path.join(root, 'node_modules/@esbuild/linux-x64/bin/esbuild');
const tmpJs = path.join(root, '.tmp_bundle.min.js');

execFileSync(
  esbuildBin,
  ['src/main.ts', '--bundle', '--minify', '--format=iife', '--target=es2020', `--outfile=${tmpJs}`],
  { stdio: 'inherit' }
);

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
const js = fs.readFileSync(tmpJs, 'utf8').replace(/<\/script/gi, '<\\/script');
fs.unlinkSync(tmpJs);

const bundled = html
  .replace(/<link\s+rel="stylesheet"\s+href="\.?\/src\/styles\.css"\s*\/?>/, () => `<style>\n${css}\n</style>`)
  .replace(/<script\s+type="module"\s+src="\.?\/src\/main\.ts"><\/script>/, () => `<script>\n${js}\n</script>`);

if (bundled.includes('/src/main.ts') || bundled.includes('/src/styles.css')) {
  throw new Error('Failed to inline CSS or JS into standalone HTML');
}

fs.writeFileSync(outPath, bundled, 'utf8');
console.log(`Built standalone artifact: ${outPath} (${(bundled.length / 1024).toFixed(1)} KB)`);
