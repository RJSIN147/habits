// Runs the migrations and their tests in an in-memory Postgres. Nothing leaves this machine.
import { PGlite } from '@electric-sql/pglite';
import { readdir, readFile } from 'node:fs/promises';

const here = new URL('.', import.meta.url);
const read = (path) => readFile(new URL(path, here), 'utf8');
const db = new PGlite();
await db.exec(await read('setup.sql'));
for (const file of (await readdir(new URL('../migrations/', here))).sort()) {
  await db.exec(await read(`../migrations/${file}`));
}
let passed = 0;
try {
  for (const result of await db.exec(await read('social.sql'))) {
    for (const row of result.rows) {
      const text = Object.values(row)[0];
      if (typeof text === 'string' && text.startsWith('ok  ')) {
        passed += 1;
        console.log(text);
      }
    }
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
const expected = ((await read('social.sql')).match(/^\s*(select act\(\d\);\s*)?select (ok|fails)\(/gm) ?? []).length;
console.log(`${passed} checks passed`);
// A check that returned no row would otherwise vanish without a trace.
if (passed < expected) {
  console.error(`Expected at least ${expected}. Some checks did not run.`);
  process.exit(1);
}
