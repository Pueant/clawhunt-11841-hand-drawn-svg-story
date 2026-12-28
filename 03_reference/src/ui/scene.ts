// One scene of the narrative: mounts its SVG, draws the strokes from the timeline, moves the parallax layers,
// runs the 8 fps "boil" and the replay. Everything that decides *what* to show lives in src/timeline (pure,
// tested in Node); this class only touches the DOM.
import { STORY_END } from '../timeline/storyboard.js';
import { beatAt, drawAt, lag, parallax, pointerOffset } from '../timeline/timeline.js';

export type Beat = { beat: number; title: string; start: number; dur: number; caption: string };
export type SceneConfig = { id: string; name: string; file: string; accent: string; summary: string; product: string; beats: Beat[] };

/** Hand-drawn "boil": near and front strokes cycle through three slightly different frames at 8 fps. */
export const BOIL_INTERVAL_MS = 125;
export const BOIL_FRAMES = 3;
const BOIL_AMPLITUDE = 0.7;                       // user units (px at the native 1600×900 size)
const BOIL_LAYERS = new Set(['near', 'front']);
/** Replay draws a whole scene in 4.3 s: 4 beats × 1.075 s, the storyboard's timing. */
export const REPLAY_MS = 4300;
const DRIFT = 60;                                 // user units of horizontal travel between scene start and end
const POINTER = 12;                               // user units of pointer parallax for the nearest layer
const LAG = 120;                                  // user units the farthest layer trails while the stage travels

type Stroke = {
  el: SVGPathElement; beat: number; start: number; dur: number; delay: number;
  stroked: boolean; fillTarget: number; progress: number; boil: string[] | null;
};
type Layer = { el: SVGGElement; depth: number; x: number; y: number };

/** Deterministic pseudo-random 0..1 from two integers — the same path always boils the same way. */
function hash(k: number, i: number): number {
  const v = Math.sin(k * 12.9898 + i * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** The three frames of a path: the original and two jittered copies (every coordinate moves by ±amplitude). */
export function boilVariants(d: string, amplitude = BOIL_AMPLITUDE): string[] {
  const out = [d];
  for (let k = 1; k < BOIL_FRAMES; k++) {
    let i = 0;
    out.push(d.replace(/-?\d*\.?\d+/g, (num) => {
      const jitter = (hash(k, i++) - 0.5) * 2 * amplitude;
      return String(Number((Number(num) + jitter).toFixed(1)));
    }));
  }
  return out;
}

export class Scene {
  readonly index: number;
  readonly config: SceneConfig;
  readonly section: HTMLElement;
  readonly stage: HTMLElement;
  readonly frame: HTMLElement;
  private readonly beatBox: HTMLElement;
  private readonly countEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly textEl: HTMLElement;

  mounted = false;
  active = false;                     // the stage is on screen: loops run and the boil ticks
  reduced = false;
  override: number | null = null;     // a pinned story progress (capture script, finished replay) until the next scroll
  top = 0;                            // section offset, refreshed by measure()
  height = 0;

  replaying = false;
  private replayStart = 0;
  private progress = NaN;
  private beatIndex = -1;
  private travel = NaN;
  private pointer = { x: 0, y: 0 };
  private nextBoil = 0;                       // when the boil may advance next (keeps a steady 125 ms cadence)
  private mounting: Promise<void> | null = null;
  private boilFrame = 0;
  private listRendered = false;
  private strokes: Stroke[] = [];
  private layers: Layer[] = [];

  constructor(index: number, config: SceneConfig, section: HTMLElement) {
    this.index = index;
    this.config = config;
    this.section = section;
    this.stage = section.querySelector<HTMLElement>('.stage')!;
    this.frame = section.querySelector<HTMLElement>('.frame')!;
    this.beatBox = section.querySelector<HTMLElement>('.beat')!;
    this.countEl = section.querySelector<HTMLElement>('[data-count]')!;
    this.titleEl = section.querySelector<HTMLElement>('[data-beat-title]')!;
    this.textEl = section.querySelector<HTMLElement>('[data-beat-text]')!;
  }

  /** Fetch the scene file and inline it; collect the layers and strokes the timeline drives. */
  mount(base: string): Promise<void> {
    if (this.mounted) return Promise.resolve();
    this.mounting ??= this.load(base).finally(() => { this.mounting = null; });
    return this.mounting;
  }

  private async load(base: string): Promise<void> {
    const res = await fetch(`${base}scenes/${this.config.file}`);
    if (!res.ok) throw new Error(`scene ${this.config.file}: HTTP ${res.status}`);
    const svg = new DOMParser().parseFromString(await res.text(), 'image/svg+xml').documentElement as unknown as SVGSVGElement;
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    // The page paints the paper grain itself (body::before), so the sheet continues outside every frame shape.
    svg.querySelectorAll('.paper').forEach((n) => n.remove());
    // The illustration is described in words next to it (captions / static list); keep it out of the tab and AT flow.
    svg.setAttribute('aria-hidden', 'true');
    svg.removeAttribute('tabindex');
    this.frame.replaceChildren(svg);
    for (const g of svg.querySelectorAll<SVGGElement>('[data-layer]')) {
      this.layers.push({ el: g, depth: Number(g.dataset.depth) || 0, x: NaN, y: NaN });
    }
    for (const el of svg.querySelectorAll<SVGPathElement>('path[data-b]')) {
      const beat = this.config.beats.find((b) => b.beat === Number(el.dataset.b));
      if (!beat) throw new Error(`${this.config.file}: a path names beat ${el.dataset.b}, which is not in this scene`);
      const fill = el.getAttribute('fill');
      const layer = (el.closest('[data-layer]') as HTMLElement | null)?.dataset.layer ?? '';
      const d = el.getAttribute('d') ?? '';
      this.strokes.push({
        el, beat: beat.beat, start: beat.start, dur: beat.dur, delay: Number(el.dataset.d ?? 0),
        stroked: el.getAttribute('stroke') !== 'none',
        fillTarget: fill && fill !== 'none' ? Number(el.getAttribute('fill-opacity') ?? 1) : 0,
        progress: NaN,
        boil: BOIL_LAYERS.has(layer) ? boilVariants(d) : null,
      });
    }
    this.mounted = true;
    this.section.setAttribute('data-mounted', '');
  }

  /** Apply what the scroll says: story progress 0..1 and how far the stage still travels in or out (0..1). */
  update(progress: number, travel: number, reduced: boolean): void {
    if (!this.mounted) return;
    if (reduced !== this.reduced) {
      this.reduced = reduced;
      this.progress = NaN;
      this.travel = NaN;
    }
    if (this.replaying) return;
    const p = reduced ? 1 : this.override ?? progress;
    if (p !== this.progress) {
      this.progress = p;
      this.applyDraw(p);
      this.applyCaption(p);
    }
    if (travel !== this.travel) {
      this.travel = travel;
      this.applyParallax();
    }
  }

  /** Time-based work: the replay tween and the boil. Called from a timer / rAF with performance.now(). */
  tick(now: number): void {
    if (!this.mounted) return;
    if (this.replaying) {
      const t = Math.min(1, (now - this.replayStart) / REPLAY_MS);
      this.progress = t * STORY_END;
      this.applyDraw(this.progress);
      this.applyCaption(this.progress);
      if (t >= 1) {
        this.replaying = false;
        this.override = STORY_END;               // stay complete until the viewer scrolls
        this.stage.classList.remove('is-replaying');
      }
    }
    // Timers fire a little early or late (119–130 ms for a 125 ms interval); advance on a fixed cadence instead.
    if (!this.active || this.reduced || now < this.nextBoil) return;
    this.nextBoil = Math.max(this.nextBoil + BOIL_INTERVAL_MS, now + BOIL_INTERVAL_MS * 0.85);
    this.boilFrame = (this.boilFrame + 1) % BOIL_FRAMES;
    for (const s of this.strokes) if (s.boil && s.progress > 0) s.el.setAttribute('d', s.boil[this.boilFrame]);
  }

  /** Draw the whole scene again, from the first stroke, in REPLAY_MS. Instant under reduced motion. */
  replay(): void {
    if (!this.mounted) return;
    if (this.reduced) {
      this.override = STORY_END;
      this.progress = NaN;
      return;
    }
    this.replaying = true;
    this.override = 0;
    this.replayStart = performance.now();
    this.stage.classList.add('is-replaying');
    const step = (now: number) => {
      this.tick(now);
      if (this.replaying) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** Pointer position in -1..1 relative to the stage centre. */
  setPointer(x: number, y: number): void {
    if (x === this.pointer.x && y === this.pointer.y) return;
    this.pointer = { x, y };
    this.applyParallax();
  }

  /** Pin the story progress (used by the verification scripts to capture a given beat). */
  setOverride(p: number | null): void {
    this.override = p;
    this.progress = NaN;
  }

  /** Plain-data snapshot for the verification scripts. */
  describe() {
    const b = beatAt(this.config, Number.isNaN(this.progress) ? 0 : this.progress, this.reduced);
    const drawn = this.strokes.filter((s) => s.progress > 0).length;
    const complete = this.strokes.filter((s) => s.progress >= 0.999).length;
    return {
      id: this.config.id,
      mounted: this.mounted,
      active: this.active,
      reduced: this.reduced,
      replaying: this.replaying,
      override: this.override,
      progress: Number.isNaN(this.progress) ? null : Number(this.progress.toFixed(4)),
      beat: b.beat,
      beatTitle: this.config.beats[b.index].title,
      travel: Number.isNaN(this.travel) ? null : Number(this.travel.toFixed(4)),
      strokes: this.strokes.length,
      drawn,
      complete,
      partial: drawn - complete,
      layers: this.layers.map((l) => ({ layer: l.el.dataset.layer, depth: l.depth, x: l.x, y: l.y })),
      animations: this.stage.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
      boilFrame: this.boilFrame,
    };
  }

  private applyDraw(p: number): void {
    for (const s of this.strokes) {
      const raw = drawAt(p, s.start, s.dur, s.delay, this.reduced);
      const q = raw > 0.999 ? 1 : raw < 0.001 ? 0 : raw;          // snap the float residue at both ends
      if (q === s.progress) continue;
      s.progress = q;
      if (s.stroked) {
        s.el.style.strokeDashoffset = String(1 - q);
        s.el.style.visibility = q <= 0 ? 'hidden' : 'visible';
      }
      if (s.fillTarget > 0) s.el.style.fillOpacity = String(s.fillTarget * q);
    }
  }

  private applyParallax(): void {
    const reduced = this.reduced;
    const p = Number.isNaN(this.progress) ? 0 : this.progress;
    for (const l of this.layers) {
      const drift = parallax(p, l.depth, DRIFT, reduced);
      const pointer = pointerOffset(this.pointer.x, this.pointer.y, l.depth, POINTER, reduced);
      const x = drift.x + pointer.x;
      const y = lag(this.travel, l.depth, LAG, reduced) + pointer.y;
      if (x === l.x && y === l.y) continue;
      l.x = x;
      l.y = y;
      l.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
    }
  }

  private applyCaption(p: number): void {
    if (this.reduced) {
      if (!this.listRendered) {
        this.listRendered = true;
        this.titleEl.textContent = '静态叙事版';
        this.textEl.replaceChildren();
        const ol = document.createElement('ol');
        ol.className = 'beats';
        for (const beat of this.config.beats) {
          const li = document.createElement('li');
          const title = document.createElement('b');
          title.textContent = beat.title;
          li.append(title, beat.caption);
          ol.append(li);
        }
        this.textEl.append(ol);
      }
      return;
    }
    const b = beatAt(this.config, p);
    if (b.index === this.beatIndex) return;
    const first = this.beatIndex === -1;
    this.beatIndex = b.index;
    const beat = this.config.beats[b.index];
    const swap = () => {
      this.countEl.textContent = String(beat.beat);
      this.titleEl.textContent = beat.title;
      this.textEl.textContent = beat.caption;
      this.stage.dataset.beat = String(beat.beat);
      this.beatBox.classList.remove('is-out');
    };
    if (first) swap();
    else {
      this.beatBox.classList.add('is-out');
      setTimeout(swap, 320);
    }
  }
}
