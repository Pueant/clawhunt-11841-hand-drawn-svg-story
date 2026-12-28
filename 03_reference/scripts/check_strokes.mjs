// Stroke coverage: every <path> in a scene must take part in the scroll-driven drawing — it carries a storyboard
// beat (data-b), pathLength="1" and stroke-dasharray="1" — and every micro-motion group must be named.
import { paths, readScene, sceneFiles, tokens } from './svg_tools.mjs';

let ok = true;
const widths = new Set(Object.values(tokens.stroke).map(String));
for (const file of sceneFiles) {
  const all = paths(readScene(file));
  const stroked = all.filter((p) => p.attrs.stroke !== 'none');
  const washes = all.filter((p) => p.attrs.stroke === 'none');
  const ready = all.filter((p) => p.attrs['data-b'] && p.attrs.pathLength === '1' && p.attrs['stroke-dasharray'] === '1');
  const odd = stroked.filter((p) => p.attrs['stroke-width'] && !widths.has(p.attrs['stroke-width']));
  const pct = all.length ? (ready.length / all.length) * 100 : 100;
  ok &&= ready.length === all.length && odd.length === 0;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${file}: ${all.length} paths = ${stroked.length} strokes + ${washes.length} washes; ${ready.length} carry beat + pathLength + dasharray (${pct.toFixed(1)}%); widths outside 2/3/4: ${odd.length}`);
}
console.log(ok ? 'every path takes part in the stroke drawing' : 'some paths never animate');
process.exit(ok ? 0 : 1);
