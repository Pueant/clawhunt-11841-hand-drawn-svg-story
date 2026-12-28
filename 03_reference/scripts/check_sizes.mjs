// Size budget: every scene SVG must be at most 40 KB (40960 bytes).
import { readScene, sceneFiles } from './svg_tools.mjs';

const LIMIT = 40 * 1024;
let ok = true;
for (const file of sceneFiles) {
  const bytes = Buffer.byteLength(readScene(file), 'utf8');
  const pass = bytes <= LIMIT;
  ok &&= pass;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${file} ${bytes} bytes (limit ${LIMIT})`);
}
console.log(ok ? 'all scenes within the 40 KB budget' : 'size budget exceeded');
process.exit(ok ? 0 : 1);
