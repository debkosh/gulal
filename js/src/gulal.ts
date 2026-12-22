// gulal: colours made for where they sit.
//
// An environment (a seed, light or dark, a background, an accent) narrows what can be drawn;
// colours come from a seeded stream or from text, and any background gives a swatch: the
// border and the inks that read on it. spec.md is the contract; this file and the Go package
// give the same output for the same input, checked by vectors/vectors.json.

export type Hex = string;
export type Scheme = 'light' | 'dark';
export type Measure = 'apca' | 'wcag2';

export interface EnvOptions {
  /** One seed for all of this environment's randomness. Picked and shown when not given. */
  seed?: string;
  /** The app's overall scheme. Stands in for a background when there is none. */
  scheme?: Scheme;
  /** The surface the colours sit on. */
  background?: Hex;
  /** The primary colour they live beside: sets their strength and leans their hues. */
  accent?: Hex;
  /** How readability is measured. */
  contrast?: Measure;
  /** The contrast text reads at: Lc 60 for APCA, 4.5 for WCAG 2, unless given. */
  text?: number;
  /** Bands, in degrees, that hues may fall in. */
  hues?: [number, number][];
  /** Colours or hues to keep away from. */
  avoid?: (Hex | number)[];
  /** Degrees of hue to keep clear either side of each `avoid`. */
  spread?: number;
  /** The inks a swatch picks its plain ink from: white and near-black unless given. */
  inks?: Hex[];
}

export interface RandomOptions {
  avoid?: (Hex | number)[];
  spread?: number;
  independent?: boolean;
}
export interface FluentOptions {
  arc?: number;
  /** 'accent', 'random', 'zero' (hue 0), or any other text to hash for the first hue. */
  from?: string;
}
export interface DistinctOptions {
  /** 'accent', 'random', 'zero' (hue 0), or any other text to hash for the first hue. */
  from?: string;
  avoid?: (Hex | number)[];
  spread?: number;
}
export interface SceneOptions {
  /** Up to two chosen colours (hex) or hues (numbers); the others are made around them. */
  picks?: (Hex | number)[];
  /** Draw the others' spacing from the seed, so each call gives new companions for the picks. */
  shuffle?: boolean;
  /** Vivid: companions round the whole wheel at chroma 0.24, and shade keeps their strength. */
  radiant?: boolean;
  /** Soft and airy: chroma 0.07, hues kept out of the muddy olive band, shades that grey rather than brown. */
  soft?: boolean;
}

export interface AdaptOptions {
  /** Keep the colour's own strength too, whatever the accent's or the background's. */
  keep?: boolean;
}

export interface SwatchOptions {
  /** What the background sits on: the border shows against it. */
  around?: Hex;
  /** The inks to choose the plain ink from. */
  inks?: Hex[];
}

export interface ShadeOptions {
  /** The colour it steps away from; the environment's page by default (white with none). */
  from?: Hex;
  /** Step lighter (a sun, a moon, stars) instead of darker (land below the sky). */
  up?: boolean;
}

export interface Harmony {
  analogous: Hex[];
  complementary: Hex[];
  split: Hex[];
  triadic: Hex[];
  square: Hex[];
}

export type Palette = Colour[] & { replay?: string };

// ---------------------------------------------------------------------------------------
// Colour maths. A colour is kept as 8-bit sRGB; OKLCH is worked out from it when needed.

type RGB8 = [number, number, number];

const WHITE: RGB8 = [255, 255, 255];
const NEAR_BLACK: RGB8 = [31, 31, 31];

function parse(hex: Hex): RGB8 {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) throw new Error(`gulal: not a colour: ${hex}`);
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function hexOf(c: RGB8): Hex {
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function toLinear(v8: number): number {
  const v = v8 / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function fromLinear(v: number): number {
  const x = Math.min(1, Math.max(0, v));
  const s = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  return Math.floor(s * 255 + 0.5);
}

/** OKLCH of an 8-bit colour: [L, C, H]. A colour with almost no chroma has hue 0. */
function lch(c: RGB8): [number, number, number] {
  const r = toLinear(c[0]), g = toLinear(c[1]), b = toLinear(c[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720420 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.sqrt(A * A + B * B);
  if (C < 1e-4) return [L, C, 0];
  let H = (Math.atan2(B, A) * 180) / Math.PI;
  if (H < 0) H += 360;
  return [L, C, H];
}

function linear(L: number, C: number, H: number): [number, number, number] {
  const hr = (H * Math.PI) / 180;
  const a = C * Math.cos(hr), b = C * Math.sin(hr);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (v: [number, number, number]) => v.every((x) => x >= -1e-4 && x <= 1 + 1e-4);

/** An OKLCH colour as 8-bit sRGB: lightness and hue kept, chroma lowered until it fits. */
function rgb(L: number, C: number, H: number): RGB8 {
  L = Math.min(1, Math.max(0, L));
  C = Math.max(0, C);
  let v = linear(L, C, H);
  if (!inGamut(v)) {
    let lo = 0, hi = C;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(linear(L, mid, H))) lo = mid;
      else hi = mid;
    }
    v = linear(L, lo, H);
  }
  return [fromLinear(v[0]), fromLinear(v[1]), fromLinear(v[2])];
}

/** OKLab distance of two colours. */
function apart(x: RGB8, y: RGB8): number {
  const p = lch(x), q = lch(y);
  const pa = p[1] * Math.cos((p[2] * Math.PI) / 180), pb = p[1] * Math.sin((p[2] * Math.PI) / 180);
  const qa = q[1] * Math.cos((q[2] * Math.PI) / 180), qb = q[1] * Math.sin((q[2] * Math.PI) / 180);
  const d0 = p[0] - q[0], d1 = pa - qa, d2 = pb - qb;
  return Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2);
}

// ---------------------------------------------------------------------------------------
// Contrast: APCA 0.0.98G's lightness contrast (a magnitude), or WCAG 2's ratio.

function apcaY(c: RGB8): number {
  let y =
    0.2126729 * Math.pow(c[0] / 255, 2.4) +
    0.7151522 * Math.pow(c[1] / 255, 2.4) +
    0.072175 * Math.pow(c[2] / 255, 2.4);
  if (y < 0.022) y += Math.pow(0.022 - y, 1.414);
  return y;
}

function apca(text: RGB8, bg: RGB8): number {
  const t = apcaY(text), b = apcaY(bg);
  if (b > t) {
    const s = (Math.pow(b, 0.56) - Math.pow(t, 0.57)) * 1.14;
    return s < 0.1 ? 0 : (s - 0.027) * 100;
  }
  const s = (Math.pow(b, 0.65) - Math.pow(t, 0.62)) * 1.14;
  return s > -0.1 ? 0 : -(s + 0.027) * 100;
}

function wcag(a: RGB8, b: RGB8): number {
  const y = (c: RGB8) => 0.2126 * toLinear(c[0]) + 0.7152 * toLinear(c[1]) + 0.0722 * toLinear(c[2]);
  const x = y(a), z = y(b);
  return (Math.max(x, z) + 0.05) / (Math.min(x, z) + 0.05);
}

const LEVELS = {
  apca: { ink: 60, border: 15, mark: 30 },
  wcag2: { ink: 4.5, border: 1.3, mark: 3 },
};

// ---------------------------------------------------------------------------------------
// Hashing and the seeded stream.

function utf8(s: string): number[] {
  return Array.from(new TextEncoder().encode(s));
}

/** FNV-1a over the UTF-8 bytes, then murmur3's finaliser. */
export function hash(text: string, extra?: number): number {
  let h = 0x811c9dc5;
  const bytes = utf8(text);
  if (extra !== undefined) bytes.push(extra);
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

const unit = (n: number) => n / 4294967296;
const GOLDEN = 0x9e3779b9;

/** SplitMix32: state steps by the golden ratio, output is murmur3's finaliser of the state. */
function splitmix(state: number): number {
  let z = state >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  return (z ^ (z >>> 16)) >>> 0;
}

function pickSeed(): string {
  const b = new Uint8Array(4);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------------------------
// Hues: bands, less what is avoided, laid end to end.

type Interval = [number, number];

function wrap(h: number): number {
  h %= 360;
  return h < 0 ? h + 360 : h;
}

function circular(a: number, b: number): number {
  const d = Math.abs(wrap(a) - wrap(b));
  return Math.min(d, 360 - d);
}

function bandsOf(hues: [number, number][] | undefined): Interval[] {
  const out: Interval[] = [];
  for (const [a0, b0] of hues ?? [[0, 360]]) {
    if (b0 - a0 >= 360) return [[0, 360]];
    const a = wrap(a0), b = wrap(b0);
    if (a < b) out.push([a, b]);
    else if (a > b) out.push([a, 360], [0, b]);
  }
  return out;
}

function subtract(set: Interval[], [a, b]: Interval): Interval[] {
  const out: Interval[] = [];
  for (const [x, y] of set) {
    if (b <= x || a >= y) out.push([x, y]);
    else {
      if (a > x) out.push([x, a]);
      if (b < y) out.push([b, y]);
    }
  }
  return out;
}

function allowed(bands: Interval[], avoid: number[], spread: number): Interval[] {
  let set = bands.slice();
  for (const h of avoid) {
    const a = h - spread, b = h + spread;
    for (const piece of [[a, b], [a - 360, b - 360], [a + 360, b + 360]] as Interval[]) set = subtract(set, piece);
  }
  const total = set.reduce((n, [x, y]) => n + y - x, 0);
  return total > 0 ? set : bands;
}

/** The wheel less the band where soft colours go olive and mustard. */
const SOFT_HUES: Interval[] = [[0, 75], [125, 360]];
/** A soft companion's chroma and its free lightness. */
const SOFT_C = 0.07, SOFT_L = 0.78;
/** A soft colour's shade cap: grey at the dark end, as calm at the light end. */
const SOFT_K = [0.2, 0.35] as const;
/** A radiant companion's chroma. */
const RADIANT_C = 0.24;

function along(set: Interval[], u: number): number {
  const total = set.reduce((n, [x, y]) => n + y - x, 0);
  let x = u * total;
  for (const [a, b] of set) {
    if (x < b - a) return a + x;
    x -= b - a;
  }
  return set[set.length - 1][1] - 1e-9;
}

function inSet(set: Interval[], h: number): boolean {
  return set.some(([a, b]) => h >= a && h < b);
}

/** The hue farthest from every hue in `from`, on a 0.5° grid of the allowed hues. */
function farthest(set: Interval[], from: number[]): number {
  let best = -1, bestScore = -1;
  for (let k = 0; k < 720; k++) {
    const h = k * 0.5;
    if (!inSet(set, h)) continue;
    let score = 360;
    for (const f of from) score = Math.min(score, circular(h, f));
    if (score > bestScore) {
      bestScore = score;
      best = h;
    }
  }
  return best < 0 ? 0 : best;
}

/**
 * The step between the hues of `n` colours spread over an arc: the whole wheel shared out
 * when the arc closes it, else the arc from end to end.
 */
function arcStep(arc: number, n: number): number {
  return arc >= 360 ? 360 / n : n > 1 ? arc / (n - 1) : 0;
}

function hueOf(x: Hex | number): number | undefined {
  if (typeof x === 'number') return wrap(x);
  const [, C, H] = lch(parse(x));
  return C < 0.02 ? undefined : H;
}

// ---------------------------------------------------------------------------------------
// The environment.

interface Resolved {
  scheme?: Scheme;
  page?: RGB8; // the background, or the scheme's own
  pageL: number;
  pageC: number;
  pageDark: boolean;
  accent?: RGB8;
  accentH?: number; // only when the accent has a hue
  chroma?: number; // when the accent sets it
  measure: Measure;
  text: number; // the level text reads at
  bands: Interval[];
  avoid: number[];
  spread: number;
  inks: RGB8[];
}

const SCHEME_BG = { light: [255, 255, 255] as RGB8, dark: [28, 29, 32] as RGB8 };

function resolve(o: EnvOptions): Resolved {
  const page = o.background ? parse(o.background) : o.scheme ? SCHEME_BG[o.scheme] : undefined;
  const [pageL, pageC] = page ? lch(page) : [1, 0];
  const pageDark = page ? pageL < 0.45 || (pageL < 0.8 && o.scheme === 'dark') : o.scheme === 'dark';
  let chroma: number | undefined, accentH: number | undefined;
  const accent = o.accent ? parse(o.accent) : undefined;
  if (accent) {
    const [, aC, aH] = lch(accent);
    if (aC < 0.03) chroma = 0.06;
    else {
      chroma = Math.min(0.15, Math.max(0.04, 0.8 * aC));
      accentH = aH;
    }
  }
  if (o.text !== undefined && !(o.text > 0)) throw new Error(`gulal: not a contrast level: ${o.text}`);
  const avoid: number[] = [];
  for (const a of o.avoid ?? []) {
    const h = hueOf(a);
    if (h !== undefined) avoid.push(h);
  }
  return {
    scheme: o.scheme,
    page,
    pageL,
    pageC,
    pageDark,
    accent,
    accentH,
    chroma,
    measure: o.contrast ?? 'apca',
    text: o.text ?? LEVELS[o.contrast ?? 'apca'].ink,
    bands: bandsOf(o.hues),
    avoid,
    spread: o.spread ?? 25,
    inks: (o.inks ?? []).map(parse),
  };
}

/** Make an environment. Everything else is a method on it. */
export function env(options: EnvOptions = {}): Gulal {
  return new Gulal(options);
}

export class Gulal {
  readonly seed: string;
  readonly options: Readonly<EnvOptions>;
  private readonly r: Resolved;
  private at = 0;

  constructor(options: EnvOptions = {}) {
    this.seed = options.seed ?? pickSeed();
    this.options = Object.freeze({ ...options, seed: this.seed });
    this.r = resolve(options);
  }

  // ---- the stream

  private draw(): number {
    this.at++;
    return unit(splitmix((hash(this.seed) + Math.imul(this.at, GOLDEN)) >>> 0));
  }

  private replayOf(method: string, args: Record<string, string | number | boolean | undefined>, at: number): string {
    const o = this.options;
    const parts: string[] = ['gulal1', method];
    const put = (k: string, v: unknown) => {
      if (v === undefined || v === false) return;
      // only what would break the string is escaped: %, ; and =
      parts.push(`${k}=${(v === true ? '1' : String(v)).replace(/[%;=]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`);
    };
    for (const [k, v] of Object.entries(args)) put(k, v);
    put('scheme', o.scheme);
    put('bg', o.background);
    put('accent', o.accent);
    put('contrast', o.contrast);
    put('text', o.text);
    put('hues', o.hues?.map(([a, b]) => `${a}..${b}`).join(','));
    put('eavoid', avoidList(o.avoid));
    put('espread', o.spread);
    put('inks', o.inks?.join(','));
    put('seed', this.seed);
    put('at', at);
    return parts.join(';');
  }

  // ---- making colours

  /** The strength of a colour: the accent's, or drawn; never below the background's own. */
  private chromaFor(u = 0.5): number {
    let C = this.r.chroma ?? 0.06 + u * 0.09;
    if (this.r.page) C = Math.max(C, 0.9 * this.r.pageC);
    return Math.min(0.16, C);
  }

  private lean(H: number): number {
    const a = this.r.accentH;
    if (a === undefined) return H;
    const d = wrap(a - H);
    const diff = d > 180 ? 360 - d : d;
    const turn = Math.min(diff / 2, 15);
    return wrap(H + (d > 180 ? -turn : turn));
  }

  private colour(H: number, C: number, L: number | undefined, replay?: string): Colour {
    return new Colour(this.r, H, C, L, replay);
  }

  /** A colour at the lightness the palettes share: 0.6 with no page, else worked out from the page. */
  private fixed(H: number, C: number): Colour {
    return this.colour(H, C, this.r.page ? undefined : 0.6);
  }

  /** One colour, or a palette of `n` kept apart, from the environment's seed. */
  random(): Colour;
  random(n: number, options?: RandomOptions): Palette;
  random(n?: number, options: RandomOptions = {}): Colour | Palette {
    const at = this.at;
    if (n === undefined) {
      const c = this.drawn(this.r.bands);
      c.replay = this.replayOf('random', {}, at);
      return c;
    }
    const { set, extra } = this.narrowed(options);
    const out: Colour[] = [];
    if (options.independent) {
      for (let i = 0; i < n; i++) out.push(this.drawn(set));
    } else {
      const taken: number[] = [];
      for (let i = 0; i < n; i++) {
        const H = i === 0 ? along(set, this.draw()) : farthest(set, [...taken, ...extra]);
        taken.push(H);
        out.push(this.drawnAt(H));
      }
    }
    const replay = this.replayOf('random', { n, avoid: avoidList(options.avoid), spread: options.spread, independent: options.independent }, at);
    return Object.assign(out, { replay });
  }

  /** The allowed hues, less a call's own avoid list; and that list's hues. */
  private narrowed(o: { avoid?: (Hex | number)[]; spread?: number }): { set: Interval[]; extra: number[] } {
    const extra = (o.avoid ?? []).map(hueOf).filter((h): h is number => h !== undefined);
    return { set: allowed(allowed(this.r.bands, this.r.avoid, this.r.spread), extra, o.spread ?? this.r.spread), extra };
  }

  private drawn(bands: Interval[]): Colour {
    const set = allowed(bands, this.r.avoid, this.r.spread);
    return this.drawnAt(along(set, this.draw()));
  }

  /** A colour at hue H, leaned to the accent, with its chroma and lightness drawn. */
  private drawnAt(H: number): Colour {
    const C = this.chromaFor(this.r.chroma === undefined ? this.draw() : undefined);
    const L = this.r.page ? undefined : 0.45 + this.draw() * 0.3;
    return this.colour(this.lean(H), C, L);
  }

  /** The same colour for the same text, every time, in every language gulal has. */
  fromText(text: string): Colour {
    const set = allowed(this.r.bands, this.r.avoid, this.r.spread);
    const H = along(set, unit(hash(text)));
    const C = this.chromaFor(unit(hash(text, 1)));
    const L = this.r.page ? undefined : 0.45 + unit(hash(text, 2)) * 0.3;
    return this.colour(this.lean(H), C, L);
  }

  private start(from: string | undefined, fallback: 'accent' | 'zero' | 'random'): { H: number; drew: boolean } {
    const f = from ?? (this.r.accentH !== undefined ? 'accent' : fallback);
    if (f === 'accent') return { H: this.r.accentH ?? 0, drew: false };
    if (f === 'zero') return { H: 0, drew: false };
    if (f === 'random') return { H: this.draw() * 360, drew: true };
    return { H: unit(hash(f)) * 360, drew: false };
  }

  /** `n` colours that sit well side by side: one strength and lightness, hues in even steps. */
  fluent(n: number, options: FluentOptions = {}): Palette {
    const at = this.at;
    const { H: s, drew } = this.start(options.from, 'random');
    let arc = options.arc ?? Math.min(360, 40 * n);
    let step = arcStep(arc, n);
    if (n > 1 && step < 18) {
      arc = Math.min(360, 18 * n);
      step = arcStep(arc, n);
    }
    const alternate = n > 1 && step < 18;
    const C = this.chromaFor();
    const out: Colour[] = [];
    for (let i = 0; i < n; i++) {
      const c = this.fixed(wrap(s + i * step), C);
      if (alternate) c.shift = i % 2 === 0 ? 0.06 : -0.06;
      out.push(c);
    }
    const replay = drew ? this.replayOf('fluent', { n, arc: options.arc, from: options.from }, at) : undefined;
    return Object.assign(out, { replay });
  }

  /**
   * `n` colours for a scene, made from up to two picks: the picks first (a hex pick exactly),
   * then the others in harmony with them. With no picks, fluent(n), or with `radiant` or
   * `soft` a palette drawn in that mood.
   */
  scene(n: number, options: SceneOptions = {}): Palette {
    const picks = options.picks ?? [];
    if (!Number.isInteger(n) || n < 1) throw new Error(`gulal: not a number of colours: ${n}`);
    if (picks.length > 2) throw new Error(`gulal: at most two picks: ${picks.length}`);
    if (options.radiant && options.soft) throw new Error('gulal: a scene is radiant or soft, not both');
    if (!picks.length && options.soft) return this.softNoPicks(n);
    if (!picks.length && !options.radiant) return this.fluent(n);
    const made = picks.map((p) => {
      if (typeof p === 'number') return this.hue(p);
      const [, C, H] = lch(parse(p));
      const c = this.colour(H, C, undefined);
      c.exact = hexOf(parse(p));
      return c;
    });
    if (options.radiant) return this.radiant(n, picks, made, !!options.shuffle);
    const C = made.reduce((sum, c) => sum + c.chroma, 0) / made.length;
    const a = made[0].hue, b = made[made.length - 1].hue;
    let d = wrap(b - a);
    if (d > 180) d -= 360;
    const out = made.slice(0, n);
    const between = made.length === 2 && Math.abs(d) >= 18 * (n - 1);
    let s = d < 0 ? -30 : 30, shift = 0, replay: string | undefined;
    if (options.shuffle) {
      const at = this.at;
      const u1 = this.draw(), u2 = this.draw();
      if (between) shift = (u1 - 0.5) * (d / (n - 1));
      else s = (20 + u1 * 25) * (d < 0 ? -1 : 1) * (u2 >= 0.5 ? -1 : 1);
      replay = this.replayOf('scene', { n, picks: avoidList(picks), shuffle: true, soft: options.soft }, at);
    }
    for (let j = 0; out.length < n; j++) {
      const m = Math.floor(j / 2) + 1;
      let H = wrap(between ? a + (d * (j + 1)) / (n - 1) + shift : j % 2 === 0 ? b + m * s : a - m * s);
      if (options.soft && H > 75 && H < 125) H = H < 100 ? 75 : 125;
      out.push(options.soft ? this.colour(H, SOFT_C, SOFT_L) : this.fixed(H, C));
    }
    if (options.soft) for (const c of out) c.shadeK = [...SOFT_K];
    return Object.assign(out, { replay });
  }

  /** scene's soft palette with no picks (§3.9): fluent's even steps over the wheel less the muddy band. */
  private softNoPicks(n: number): Palette {
    const at = this.at;
    const start = this.draw() * 360;
    const step = arcStep(Math.min(360, 22 * n), n);
    const out: Colour[] = [];
    for (let i = 0; i < n; i++) {
      const c = this.colour(along(SOFT_HUES, wrap(start + i * step) / 360), SOFT_C, SOFT_L);
      c.shadeK = [...SOFT_K];
      out.push(c);
    }
    return Object.assign(out, { replay: this.replayOf('scene', { n, soft: true }, at) });
  }

  /** scene's radiant palette (§3.9): companions round the whole wheel at chroma 0.24. */
  private radiant(n: number, picks: (Hex | number)[], made: Colour[], shuffle: boolean): Palette {
    const at = this.at;
    let out: Colour[], replay: string | undefined;
    if (!made.length) {
      const start = this.draw() * 360, step = 360 / n;
      const order: number[] = [];
      for (let i = 0; i < n; i += 2) order.push(i);
      for (let i = 1; i < n; i += 2) order.push(i);
      out = order.map((i) => this.fixed(wrap(start + i * step), RADIANT_C));
      replay = this.replayOf('scene', { n, radiant: true }, at);
    } else {
      const taken = made.map((c) => c.hue), phantom: number[] = [];
      if (shuffle) {
        phantom.push(wrap(taken[0] + this.draw() * 360));
        this.draw();
        replay = this.replayOf('scene', { n, picks: avoidList(picks), shuffle: true, radiant: true }, at);
      }
      out = made.slice(0, n);
      const wheel = bandsOf(undefined);
      while (out.length < n) {
        const H = farthest(wheel, [...taken, ...phantom]);
        taken.push(H);
        out.push(this.fixed(H, RADIANT_C));
      }
    }
    for (const c of out) c.shadeK = [0.6, 0.6];
    return Object.assign(out, { replay });
  }

  /** The `n` most different colours in this environment, the same every time. */
  distinct(n: number, options: DistinctOptions = {}): Palette {
    const at = this.at;
    const { set, extra } = this.narrowed(options);
    const { H: s, drew } = this.start(options.from, 'zero');
    const first = inSet(set, wrap(s)) ? wrap(s) : farthest(set, extra.length ? extra : [wrap(s) + 180]);
    const taken: number[] = [first];
    for (let i = 1; i < n; i++) taken.push(farthest(set, [...taken, ...extra]));
    const C = this.chromaFor();
    const out = taken.map((H) => this.fixed(H, C));
    const replay = drew ? this.replayOf('distinct', { n, from: options.from, avoid: avoidList(options.avoid), spread: options.spread }, at) : undefined;
    return Object.assign(out, { replay });
  }

  /** The one colour most different from those in use. */
  next(existing: (Hex | Colour)[]): Colour {
    const hues = existing.map((e) => hueOf(typeof e === 'string' ? e : e.hex)).filter((h): h is number => h !== undefined);
    const set = allowed(this.r.bands, this.r.avoid, this.r.spread);
    const H = hues.length ? farthest(set, [...hues, ...this.r.avoid]) : along(set, 0);
    return this.fixed(H, this.chromaFor());
  }

  /** A colour at this hue, as distinct's and next's are made: for a hue kept from one of them. */
  hue(h: number): Colour {
    if (!Number.isFinite(h)) throw new Error(`gulal: not a hue: ${h}`);
    return this.fixed(wrap(h), this.chromaFor());
  }

  /**
   * A colour you already have, its hue kept, made at home in this environment. With `keep`,
   * its own strength is kept too: a vivid colour stays vivid and a near-grey stays near-grey.
   */
  adapt(hex: Hex, options: AdaptOptions = {}): Colour {
    const [, C0, H0] = lch(parse(hex));
    if (options.keep) {
      const c = this.fixed(this.lean(H0), C0);
      c.keep = true;
      return c;
    }
    let C = this.r.chroma ?? Math.min(0.15, Math.max(0.04, C0));
    if (this.r.page) C = Math.min(0.16, Math.max(C, 0.9 * this.r.pageC));
    return this.fixed(this.lean(H0), C);
  }

  // ---- swatches and contrast

  /** Any background: its border, and the inks that read on it. */
  swatch(background: Hex, options: SwatchOptions = {}): Swatch {
    const around = options.around ? parse(options.around) : this.r.page;
    const inks = options.inks ? options.inks.map(parse) : this.r.inks;
    return new Swatch(this.r, parse(background), around, inks);
  }

  /** The contrast of an ink on a background, by this environment's measure. */
  contrast(ink: Hex, background: Hex): number {
    return measureOf(this.r.measure)(parse(ink), parse(background));
  }

  /** The colours a replay string made, again. */
  static replay(s: string): Colour | Palette {
    const [tag, method, ...rest] = s.split(';');
    if (tag !== 'gulal1') throw new Error(`gulal: a replay from another version: ${tag}`);
    const kv: Record<string, string> = {};
    for (const p of rest) {
      const i = p.indexOf('=');
      kv[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1));
    }
    // a colour is written with its #, a hue as a plain number
    const list = (v?: string) => (v ? v.split(',').map((x) => (x.startsWith('#') ? x : Number(x))) : undefined);
    const e = new Gulal({
      seed: kv.seed,
      scheme: kv.scheme as Scheme | undefined,
      background: kv.bg,
      accent: kv.accent,
      contrast: kv.contrast as Measure | undefined,
      text: kv.text ? Number(kv.text) : undefined,
      hues: kv.hues ? (kv.hues.split(',').map((p) => p.split('..').map(Number)) as [number, number][]) : undefined,
      avoid: list(kv.eavoid) as (Hex | number)[] | undefined,
      spread: kv.espread ? Number(kv.espread) : undefined,
      inks: kv.inks ? kv.inks.split(',') : undefined,
    });
    e.at = Number(kv.at ?? 0);
    const n = kv.n ? Number(kv.n) : undefined;
    if (method === 'random') {
      return n === undefined
        ? e.random()
        : e.random(n, { avoid: list(kv.avoid) as (Hex | number)[] | undefined, spread: kv.spread ? Number(kv.spread) : undefined, independent: kv.independent === '1' });
    }
    if (method === 'fluent') return e.fluent(n ?? 1, { arc: kv.arc ? Number(kv.arc) : undefined, from: kv.from });
    if (method === 'scene') return e.scene(n ?? 1, { picks: list(kv.picks), shuffle: kv.shuffle === '1', radiant: kv.radiant === '1', soft: kv.soft === '1' });
    if (method === 'distinct') return e.distinct(n ?? 1, { from: kv.from, avoid: list(kv.avoid) as (Hex | number)[] | undefined, spread: kv.spread ? Number(kv.spread) : undefined });
    throw new Error(`gulal: nothing to replay for ${method}`);
  }

  replay(s: string): Colour | Palette {
    return Gulal.replay(s);
  }
}

/** An avoid list as replay writes it: colours as #rrggbb, hues as plain numbers. */
function avoidList(a?: (Hex | number)[]): string | undefined {
  return a?.map((x) => (typeof x === 'number' ? String(x) : hexOf(parse(x)))).join(',');
}

function measureOf(m: Measure): (a: RGB8, b: RGB8) => number {
  return m === 'wcag2' ? wcag : apca;
}

// ---------------------------------------------------------------------------------------
// Inks: a lightness that reads, found from a start, the nearer way.

interface Ctx {
  score: (a: RGB8, b: RGB8) => number;
  prefersUp: boolean;
}

/**
 * The colour of hue H and chroma C, lightness moved from L0 as little as it must for it to
 * read on `against` at `level`: the least move up past the background's lightness, or down,
 * each by bisection; the smaller wins.
 */
function reach(L0: number, C: number, H: number, against: RGB8, level: number, ctx: Ctx): RGB8 {
  const bgL = lch(against)[0];
  const reads = (L: number) => ctx.score(rgb(L, C, H), against) >= level;
  const side = (from: number, to: number): number | undefined => {
    if (!reads(to)) return undefined;
    if (reads(from)) return from;
    return bisect(from, to, reads);
  };
  const up = side(Math.max(L0, bgL), 1);
  const down = side(Math.min(L0, bgL), 0);
  let L: number;
  if (up === undefined && down === undefined) {
    L = ctx.score(rgb(1, C, H), against) >= ctx.score(rgb(0, C, H), against) ? 1 : 0;
  } else if (up === undefined) L = down!;
  else if (down === undefined) L = up;
  else {
    const du = up - L0, dd = L0 - down;
    L = Math.abs(du - dd) < 1e-9 ? (ctx.prefersUp ? up : down) : du < dd ? up : down;
  }
  return rgb(L, C, H);
}

/** Narrows lo (does not read) and hi (reads) twenty times and returns hi. */
function bisect(lo: number, hi: number, reads: (L: number) => boolean): number {
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (reads(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

// ---------------------------------------------------------------------------------------
// A made colour.

export class Colour {
  /** The call that makes it again, when it was drawn at random. */
  replay?: string;
  /** @internal lightness offset for fluent palettes that alternate. */
  shift = 0;
  /** @internal the fill, when it is a colour that was picked. */
  exact?: Hex;
  /** @internal shade's chroma cap, min(kDark × L, kLight × (1 − L)): 0.6 both radiant, 0.2 dark soft. */
  shadeK: [number, number] = [0.35, 0.35];
  /** @internal its ink and mark take its own chroma, not one lifted and capped for reading. */
  keep = false;
  private cache: { hex?: Hex; solid?: Swatch; soft?: Swatch; ink?: Hex; mark?: Hex } = {};

  /** @internal */
  constructor(
    private readonly r: Resolved,
    readonly hue: number,
    readonly chroma: number,
    private readonly free: number | undefined,
    replay?: string,
  ) {
    this.replay = replay;
  }

  /** The colour as a solid fill: its hex. */
  get hex(): Hex {
    if (this.exact) return this.exact;
    if (this.cache.hex) return this.cache.hex;
    const r = this.r;
    let L0: number;
    if (this.free !== undefined || !r.page) L0 = this.free ?? 0.6;
    else {
      L0 = r.pageDark ? 0.62 : 0.6;
      if (Math.abs(L0 - r.pageL) < 0.15) L0 = r.pageL >= 0.5 ? r.pageL - 0.15 : r.pageL + 0.15;
    }
    L0 += this.shift;
    const score = measureOf(r.measure);
    const fill = rgb(L0, this.chroma, this.hue);
    const ink = best(r.inks.length ? r.inks : [WHITE, NEAR_BLACK], fill, score);
    const level = r.text;
    let out = fill;
    if (score(ink, fill) < level) {
      // move the fill away from its ink until the ink reads
      const inkUp = lch(ink)[0] > L0;
      const end = inkUp ? 0 : 1;
      const reads = (L: number) => score(ink, rgb(L, this.chroma, this.hue)) >= level;
      out = rgb(reads(end) ? bisect(L0, end, reads) : end, this.chroma, this.hue);
    }
    return (this.cache.hex = hexOf(out));
  }

  get oklch(): { l: number; c: number; h: number } {
    const [l, c, h] = lch(parse(this.hex));
    return { l, c, h };
  }

  get css(): string {
    const { l, c, h } = this.oklch;
    return `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`;
  }

  /** The swatch on its solid fill. */
  get solid(): Swatch {
    return (this.cache.solid ??= new Swatch(this.r, parse(this.hex), this.r.page, this.r.inks));
  }

  /** The swatch on its soft tint, a step off the background. */
  get soft(): Swatch {
    if (this.cache.soft) return this.cache.soft;
    const page = this.r.page ?? WHITE;
    const { pageL: pL, pageC: pC, pageDark: dark } = this.r;
    const C = Math.max(this.chroma * (dark ? 0.55 : 0.45), 0.85 * pC);
    let L = pL < 0.45 ? Math.max(0.3, pL + 0.09) : pL < 0.8 ? (dark ? 0.3 : 0.93) : Math.min(0.93, pL - 0.05);
    const away = L > pL ? 0.005 : -0.005;
    const need = 0.05 + 0.65 * pC;
    let fill = rgb(L, C, this.hue);
    for (let i = 0; i < 200 && apart(fill, page) < need && L > 0 && L < 1; i++) {
      L += away;
      fill = rgb(L, C, this.hue);
    }
    return (this.cache.soft = new Swatch(this.r, fill, this.r.page, this.r.inks));
  }

  /** Its colour as ink on the environment's background. */
  get ink(): Hex {
    return (this.cache.ink ??= this.onPage(0.5, 0.8, this.r.text));
  }

  /** Its colour as a dot or a line on the environment's background. */
  get mark(): Hex {
    return (this.cache.mark ??= this.onPage(0.62, 0.66, LEVELS[this.r.measure].mark));
  }

  /** Its hue, made to read at `level` on the environment's background, from a start by its lightness. */
  private onPage(lightL: number, darkL: number, level: number): Hex {
    const C = this.keep ? this.chroma : Math.min(Math.max(this.chroma * 1.3, 0.06), 0.15);
    return hexOf(reach(this.r.pageDark ? darkL : lightL, C, this.hue, this.r.page ?? WHITE, level, { score: measureOf(this.r.measure), prefersUp: this.r.pageDark }));
  }

  /**
   * Its hue and chroma, `steps` even lightness steps darker than `from` (or lighter, with
   * `up`): a depth tone for layered scenes. Never reaches black or white; steps shrink and
   * chroma eases near the ends.
   */
  shade(steps: number, options: ShadeOptions = {}): Hex {
    const ref = options.from !== undefined ? parse(options.from) : this.r.page ?? WHITE;
    return hexOf(shade(lch(ref)[0], steps, !!options.up, this.chroma, this.hue, this.shadeK));
  }

  toString(): Hex {
    return this.hex;
  }

  toJSON() {
    return { hex: this.hex, replay: this.replay };
  }
}

/** A step of lightness: shade's, and a hover's. */
const STEP = 0.06;

// Depth tones (§5.12): a step is 0.06; it eases into the floor 0.1 from 0.3 and the ceiling 0.98 from 0.88.
function shade(refL: number, steps: number, up: boolean, C: number, H: number, [kd, kl]: [number, number]): RGB8 {
  if (!(steps >= 0) || !Number.isFinite(steps)) throw new Error(`gulal: not a number of steps: ${steps}`);
  const t = up ? refL + steps * STEP : refL - steps * STEP;
  let L = t;
  if (t < 0.3) L = 0.1 + 0.2 * Math.exp((t - 0.3) / 0.2);
  else if (t > 0.88) L = 0.98 - 0.1 * Math.exp((0.88 - t) / 0.1);
  return rgb(L, Math.min(C, kd * L, kl * (1 - L)), H);
}

/** Two colours mixed in OKLab: `t` 0 is `a`, 1 is `b`. */
export function mix(a: Hex, b: Hex, t: number): Hex {
  const p = lch(parse(a)), q = lch(parse(b));
  if (!Number.isFinite(t)) throw new Error(`gulal: not a mix amount: ${t}`);
  t = Math.min(1, Math.max(0, t));
  const pa = p[1] * Math.cos((p[2] * Math.PI) / 180), pb = p[1] * Math.sin((p[2] * Math.PI) / 180);
  const qa = q[1] * Math.cos((q[2] * Math.PI) / 180), qb = q[1] * Math.sin((q[2] * Math.PI) / 180);
  const L = p[0] + (q[0] - p[0]) * t, A = pa + (qa - pa) * t, B = pb + (qb - pb) * t;
  const C = Math.sqrt(A * A + B * B);
  let H = C < 1e-4 ? 0 : (Math.atan2(B, A) * 180) / Math.PI;
  if (H < 0) H += 360;
  return hexOf(rgb(L, C, H));
}

function best(inks: RGB8[], bg: RGB8, score: (a: RGB8, b: RGB8) => number): RGB8 {
  let pick = inks[0], top = score(inks[0], bg);
  for (const c of inks.slice(1)) {
    const s = score(c, bg);
    if (s > top) {
      top = s;
      pick = c;
    }
  }
  return pick;
}

// ---------------------------------------------------------------------------------------
// A swatch: a background with what goes on it.

const RELATIONS: [keyof Harmony, number[]][] = [
  ['analogous', [50, -50]],
  ['complementary', [180]],
  ['split', [150, -150]],
  ['triadic', [120, -120]],
  ['square', [90, 180, -90]],
];

export class Swatch {
  readonly background: Hex;
  readonly border: Hex;
  readonly ink: Hex;
  readonly muted: Hex;
  readonly tonal: Hex;
  readonly complementary: Hex;
  readonly accent?: Hex;
  private h?: Harmony;
  private hov?: Hex;
  private readonly plain: RGB8;
  private readonly bg: RGB8;
  private readonly baseH: number;
  private readonly light: boolean;
  private readonly c: Ctx;
  private readonly level: number;

  /** @internal */
  constructor(r: Resolved, bg: RGB8, around: RGB8 | undefined, inks: RGB8[]) {
    const score = measureOf(r.measure);
    const [L, C, H] = lch(bg);
    this.bg = bg;
    this.light = score(NEAR_BLACK, bg) >= score(WHITE, bg);
    this.c = { score, prefersUp: r.scheme ? r.scheme === 'dark' : !this.light };
    this.level = r.text;
    this.baseH = C < 0.02 ? (r.accentH ?? 0) : H;
    this.background = hexOf(bg);

    // border: its hue, away from what is around it (or toward the ink's side), until it shows
    const bc = Math.min(C * 1.1, 0.37);
    const aL = around ? lch(around)[0] : L;
    const down = around && Math.abs(aL - L) > 0.02 ? aL > L : this.light;
    let bl = L + (down ? -0.12 : 0.12);
    let border = rgb(bl, bc, H);
    const shows = (x: RGB8) => !around || Math.max(score(x, around), score(around, x)) >= LEVELS[r.measure].border;
    for (let i = 0; i < 200 && !shows(border) && bl > 0 && bl < 1; i++) {
      bl += down ? -0.005 : 0.005;
      border = rgb(bl, bc, H);
    }
    this.border = hexOf(border);

    // ink: the best of the inks given, else white or near-black
    const ink = best(inks.length ? inks : [WHITE, NEAR_BLACK], bg, score);
    this.ink = hexOf(ink);
    this.plain = ink;

    // muted: the ink moved toward the background until it only just reads
    let muted = ink;
    if (score(ink, bg) >= this.level) {
      const [iL, iC, iH] = lch(ink);
      const at = (t: number) => rgb(iL + (L - iL) * t, iC, iH);
      let lo = 0, hi = 1; // lo reads, hi does not
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (score(at(mid), bg) >= this.level) lo = mid;
        else hi = mid;
      }
      muted = at(lo);
    }
    this.muted = hexOf(muted);

    this.tonal = hexOf(reach(this.start(), C < 0.02 ? C : Math.min(Math.max(C * 1.3, 0.06), 0.15), H, bg, this.level, this.c));
    this.complementary = this.turn(180);
    if (r.accent && r.accentH !== undefined) {
      const aC = lch(r.accent)[1];
      this.accent = hexOf(reach(this.start(), Math.min(Math.max(aC, 0.06), 0.15), r.accentH, bg, this.level, this.c));
    }
  }

  private start(): number {
    return this.light ? 0.5 : 0.8;
  }

  /** Ink in the background's hue turned by `degrees`, made to read. */
  turn(degrees: number): Hex {
    return hexOf(reach(this.start(), 0.15, wrap(this.baseH + degrees), this.bg, this.level, this.c));
  }

  /**
   * The background under a pointer: its hue and strength, a step away from its ink, or toward
   * it when there is no room, as far as the ink still reads. Made when first read.
   */
  get hover(): Hex {
    if (this.hov) return this.hov;
    const [L, C, H] = lch(this.bg);
    const away = lch(this.plain)[0] > L ? -STEP : STEP;
    let to = L + away;
    if (to < 0 || to > 1) {
      to = L - away;
      const reads = (l: number) => this.c.score(this.plain, rgb(l, C, H)) >= this.level;
      if (reads(L) && !reads(to)) to = bisect(to, L, reads);
    }
    return (this.hov = hexOf(rgb(to, C, H)));
  }

  /** Ink in every relation on the colour wheel, made when first read. */
  get harmony(): Harmony {
    if (this.h) return this.h;
    const h = {} as Harmony;
    for (const [name, angles] of RELATIONS) h[name] = angles.map((a) => this.turn(a));
    return (this.h = h);
  }

  /** CSS custom properties: --<prefix>-background, -border, -ink, … */
  vars(prefix = 'gulal'): Record<string, Hex> {
    const out: Record<string, Hex> = {
      [`--${prefix}-background`]: this.background,
      [`--${prefix}-border`]: this.border,
      [`--${prefix}-ink`]: this.ink,
      [`--${prefix}-muted`]: this.muted,
      [`--${prefix}-tonal`]: this.tonal,
      [`--${prefix}-complementary`]: this.complementary,
    };
    if (this.accent) out[`--${prefix}-accent`] = this.accent;
    return out;
  }

  toJSON() {
    return {
      background: this.background,
      border: this.border,
      ink: this.ink,
      muted: this.muted,
      tonal: this.tonal,
      complementary: this.complementary,
      ...(this.accent ? { accent: this.accent } : {}),
      harmony: this.harmony,
    };
  }
}

/** The colours a replay string made, again. */
export const replay = Gulal.replay;
