// Copy the three scene SVGs from 02_inputs into the site folder and make sure the two stay identical.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { sceneFiles, sourceUrl, syncedUrl } from './svg_tools.mjs';

mkdirSync(new URL('../public/scenes/', import.meta.url), { recursive: true });
let ok = true;
for (const file of sceneFiles) {
  copyFileSync(sourceUrl(file), syncedUrl(file));
  const same = readFileSync(sourceUrl(file)).equals(readFileSync(syncedUrl(file)));
  ok &&= same;
  console.log(`${same ? 'ok  ' : 'FAIL'} public/scenes/${file} copied from 02_inputs (${readFileSync(syncedUrl(file)).length} bytes)`);
}
process.exit(ok ? 0 : 1);
