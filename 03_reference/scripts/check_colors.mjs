// Token colours only: every fill / stroke colour in the scenes must come from 02_inputs/tokens.json.
import { colors, palette, readScene, sceneFiles, tokens } from './svg_tools.mjs';

const allowed = new Set([...palette(), 'none']);
let ok = true;
for (const file of sceneFiles) {
  const used = colors(readScene(file));
  const stray = used.filter((c) => !allowed.has(c));
  ok &&= stray.length === 0;
  console.log(`${stray.length ? 'FAIL' : 'ok  '} ${file}: ${used.length} colours, outside tokens: ${stray.length ? stray.join(', ') : 'none'}`);
}
console.log(`tokens: ink ${tokens.ink}, paper ${tokens.paper}, accents ${Object.values(tokens.accent).join(' / ')}, neutrals ${Object.values(tokens.neutral).join(' / ')}`);
console.log(ok ? 'only token colours used' : 'colours outside tokens.json found');
process.exit(ok ? 0 : 1);
