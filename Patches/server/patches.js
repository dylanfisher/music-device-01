// Finds every patch in the patches folder. Dropping a file in is all it takes to add one.
import { readdirSync, statSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const FOLDER = process.env.VISOR_PATCHES || fileURLToPath(new URL('../patches/', import.meta.url)); // the setting is for tests
export const files = (dir = FOLDER) => readdirSync(dir).filter(f => f.endsWith('.js') && !f.startsWith('_')).sort();
/** Loads one patch file fresh from disk. */
export async function loadFile(file, dir = FOLDER) {
  const path = join(dir, file), mod = await import(pathToFileURL(path).href + '?v=' + statSync(path).mtimeMs);
  if (!mod.default) throw new Error(`${file} has no "export default"`);
  return mod.default;
}
export async function loadAll(dir = FOLDER) {
  const good = [], bad = [];
  for (const f of files(dir)) try { good.push(await loadFile(f, dir)); } catch (e) { bad.push({ file: f, message: e.message }); }
  good.sort((a, b) => a.order - b.order);
  return { good, bad };
}
