// The paper grain of the page as a CSS background. It is built from 02_inputs/paper_texture.json — the very
// parameters 02_inputs/scenes/make_scenes.mjs writes into every scene SVG — so the standalone files and frames of
// any aspect ratio sit on the same sheet. Returns `url("data:image/svg+xml,…")`; no network request is made.
import texture from '../../../02_inputs/paper_texture.json';

export function paperBackground(t: typeof texture = texture): string {
  const rgb = [1, 3, 5].map((i) => parseInt(t.grain.slice(i, i + 2), 16) / 255);
  const matrix = `0 0 0 0 ${rgb[0].toFixed(3)} 0 0 0 0 ${rgb[1].toFixed(3)} 0 0 0 0 ${rgb[2].toFixed(3)} 0 0 0 ${t.alpha} 0`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='1600' height='900'><filter id='p' x='0' y='0' width='100%' height='100%'>`
    + `<feTurbulence type='${t.type}' baseFrequency='${t.baseFrequency}' numOctaves='${t.numOctaves}' seed='${t.seed}'/>`
    + `<feColorMatrix type='matrix' values='${matrix}'/></filter><rect width='1600' height='900' filter='url(#p)'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
