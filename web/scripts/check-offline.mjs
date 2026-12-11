// Fails the build if the built dashboard would load anything from the internet.
// The office LAN has no internet: fonts, icons and scripts must all come from web/dist.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dist = new URL('../dist/', import.meta.url);
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
})(dist.pathname.replace(/^\/([A-Za-z]:)/, '$1'));

const problems = [];
const remoteLoad = [
  /<(?:script|link|img|iframe|source)\b[^>]*\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\//gi, // HTML tags
  /url\(\s*["']?(?:https?:)?\/\//gi, // CSS url()
  /@import\s+(?:url\()?["']?(?:https?:)?\/\//gi, // CSS @import
  /fonts\.(?:googleapis|gstatic)\.com|cdn\.jsdelivr|unpkg\.com|cdnjs\./gi, // known CDNs anywhere
];
for (const file of files) {
  if (!/\.(html|css|js|mjs)$/.test(file)) continue;
  const text = readFileSync(file, 'utf8');
  for (const re of remoteLoad) {
    for (const m of text.matchAll(re)) problems.push(`${file}: ${m[0].slice(0, 80)}`);
  }
}
if (problems.length) {
  console.error('Offline check FAILED: the build loads remote resources:\n' + problems.join('\n'));
  process.exit(1);
}
console.log(`Offline check passed: ${files.length} files in dist, no remote loads.`);
