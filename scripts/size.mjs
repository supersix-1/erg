// Load-size check: the whole built game must stay under the budget in docs/SPEC.md
// ("Keep the first load under about 10 MB") so the link opens in a few seconds.
// Run with `npm run size` after `npm run build`.
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const BUDGET_MB = 10;

async function folderSize(dir) {
  let total = 0;
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = await folderSize(path);
      total += sub.total;
      files.push(...sub.files);
    } else {
      const { size } = await stat(path);
      total += size;
      files.push({ path, size });
    }
  }
  return { total, files };
}

let result;
try {
  result = await folderSize('dist');
} catch {
  console.error('dist/ is missing. Run `npm run build` first.');
  process.exit(1);
}
const mb = (bytes) => (bytes / 1024 / 1024).toFixed(2);
for (const f of result.files.sort((a, b) => b.size - a.size).slice(0, 8)) console.log(`  ${mb(f.size).padStart(6)} MB  ${f.path}`);
console.log(`Total: ${mb(result.total)} MB of ${BUDGET_MB} MB budget`);
if (result.total > BUDGET_MB * 1024 * 1024) {
  console.error('OVER BUDGET. Shrink or lazy-load something before merging.');
  process.exit(1);
}
