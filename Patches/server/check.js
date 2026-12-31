// npm run check            tries out every patch
// npm run check -- tide    tries out one
import { files } from './patches.js';
import { job } from './job.js';
const want = process.argv.slice(2), list = files().filter(f => !want.length || want.includes(f.replace('.js', ''))); let bad = 0;
if (!list.length) { console.log('No patch file by that name'); process.exit(1); }
for (const r of await Promise.all(list.map(file => job({ task: 'check', file }).catch(e => ({ file, ok: false, errors: [e.message], warnings: [] }))))) {
  if (!r.ok) bad++; console.log(`${r.ok ? 'ok   ' : 'WRONG'} ${r.file}`); for (const e of r.errors) console.log(`        ${e}`); for (const w of r.warnings) console.log(`        note: ${w}`);
}
process.exit(bad ? 1 : 0);
