// The calls the vectors hold, and how each result is written down.
import { env, mix } from '../dist/gulal.js';

const envs = [
  {},
  { scheme: 'light' },
  { scheme: 'dark' },
  { background: '#ffffff', accent: '#0faaaa' },
  { background: '#1c1d20', accent: '#faa804', scheme: 'dark' },
  { background: '#608a82', accent: '#104746' },
  { background: '#00ffcc', accent: '#034948' },
  { background: '#f6efe3', accent: '#1d3557', avoid: ['#d93025'], spread: 30 },
  { scheme: 'light', accent: '#888888' },
  { contrast: 'wcag2', background: '#ffffff', accent: '#5b7fd6' },
  { hues: [[180, 300]], scheme: 'dark' },
  { inks: ['#fff4d6', '#14213d'], background: '#ffffff', accent: '#d82b1f' },
  { text: 75, scheme: 'light', accent: '#0faaaa' },
  { text: 75, scheme: 'dark', accent: '#faa804' },
  { text: 7, contrast: 'wcag2', background: '#f6efe3' },
];

export const cases = envs.map((e) => ({ env: { seed: 'vectors', ...e } }));

const texts = ['news.example.com', 'recipes.example.net', 'tab-group:tg_81f2', 'café', '日本', ''];
const backgrounds = ['#5b2a86', '#ffffff', '#000000', '#608a82', '#00ffcc', '#faa804', '#1c1d20', '#dcdee2'];

function swatchOut(s) {
  return { ...s.toJSON(), turn75: s.turn(75) };
}

function colourOut(c) {
  return { hex: c.hex, css: c.css, ink: c.ink, mark: c.mark, soft: swatchOut(c.soft), solid: swatchOut(c.solid), replay: c.replay ?? null };
}

function paletteOut(p) {
  return { replay: p.replay ?? null, colours: p.map(colourOut) };
}

/** Every call for one environment, in order (the stream depends on it). */
function steps() {
  const s = [];
  for (const t of texts) s.push(['fromText', [t]]);
  s.push(['random', []], ['random', []], ['random', [5]], ['random', [4, { avoid: ['#3470d0'], spread: 30 }]], ['random', [3, { independent: true }]]);
  s.push(['fluent', [6]], ['fluent', [4, { arc: 90, from: 'project-x' }]], ['fluent', [30]], ['fluent', [3, { from: 'random' }]]);
  s.push(['distinct', [5]], ['distinct', [3, { from: 'random' }]], ['next', [['#3470d0', '#d03434']]], ['adapt', ['#3470d0']], ['adapt', ['#777777']], ['hue', [200]], ['hue', [-30.5]]);
  for (const b of backgrounds) s.push(['swatch', [b]]);
  s.push(['swatch', ['#5b2a86', { around: '#5b2a86' }]], ['swatch', ['#f6efe3', { inks: ['#14213d', '#fff4d6'] }]]);
  for (const [a, b] of [['#ffffff', '#5b2a86'], ['#1f1f1f', '#ffffff'], ['#777777', '#888888']]) s.push(['contrast', [a, b]]);
  // shade: [hue, steps, options] is hue(h).shade(steps, options)
  for (const h of [30, 140, 250])
    for (const from of [undefined, '#9ec9e8', '#0b1026', '#ffffff'])
      for (const up of [false, true])
        for (const n of [0, 0.5, 1, 2, 3.5, 6]) s.push(['shade', [h, n, { ...(from ? { from } : {}), ...(up ? { up } : {}) }]]);
  for (const [n, picks] of [[5, ['#3f6b4a', '#a7c48a']], [5, ['#f5a623']], [5, ['#d93025', '#3470d0']], [5, ['#3470d0', '#d93025']], [4, [200, '#a7c48a']], [3, [-30.5]], [6, ['#ff0000', '#00ffff']], [5, ['#808080', '#3470d0']], [1, ['#f5a623', '#3470d0']], [5, []]])
    s.push(['scene', [n, { picks }]]);
  for (const [n, picks] of [[5, ['#3f6b4a', '#a7c48a']], [5, ['#3f6b4a', '#a7c48a']], [5, ['#3f6b4a', '#a7c48a']], [5, ['#f5a623']], [5, ['#f5a623']], [5, ['#d93025', '#3470d0']], [5, ['#d93025', '#3470d0']], [4, [200]], [5, []]])
    s.push(['scene', [n, { picks, shuffle: true }]]);
  // radiant
  for (const [n, o] of [[5, {}], [4, {}], [5, { picks: ['#3f6b4a'] }], [5, { picks: ['#3f6b4a', '#a7c48a'] }], [5, { picks: [200] }], [5, { picks: ['#f5a623'], shuffle: true }], [5, { picks: ['#f5a623'], shuffle: true }], [5, { picks: ['#d93025', '#3470d0'], shuffle: true }], [5, { shuffle: true }]])
    s.push(['scene', [n, { ...o, radiant: true }]]);
  // sceneShade: [n, scene options, index, steps, shade options] is scene(n, o)[index].shade(steps, so)
  for (const o of [{ picks: ['#3f6b4a'], radiant: true }, { picks: ['#3f6b4a'] }, { radiant: true }])
    for (const i of [0, 1, 3])
      for (const [n, so] of [[0, {}], [1, {}], [2.5, {}], [5, {}], [1, { from: '#0b1026' }], [3, { from: '#0b1026', up: true }], [2, { from: '#9ec9e8' }]])
        s.push(['sceneShade', [5, o, i, n, so]]);
  // soft
  for (const [n, o] of [[5, {}], [3, {}], [5, { picks: ['#3f6b4a'] }], [5, { picks: [60] }], [5, { picks: ['#3f6b4a', '#a7c48a'] }], [5, { picks: ['#d93025', '#3470d0'] }], [5, { picks: ['#f5a623'], shuffle: true }], [5, { picks: ['#3f6b4a', '#a7c48a'], shuffle: true }], [1, { picks: ['#c0392b'] }]])
    s.push(['scene', [n, { ...o, soft: true }]]);
  for (const o of [{ picks: ['#c0392b'], soft: true }, { picks: [100], soft: true }, { soft: true }])
    for (const i of [0, 1, 3])
      for (const [n, so] of [[0, {}], [2, {}], [5, {}], [1, { from: '#0b1026' }], [3, { from: '#0b1026', up: true }], [2, { from: '#9ec9e8' }]])
        s.push(['sceneShade', [5, o, i, n, so]]);
  // adapt, the colour's own strength kept
  for (const c of ['#8b5cf6', '#ec4899', '#0ea5e9', '#64748b', '#777777', '#ff0000']) s.push(['adapt', [c, { keep: true }]]);
  // hover: [background, swatch options] is swatch(background, options).hover
  for (const b of [...backgrounds, '#fafafa', '#7c3aed', '#c0b0ff', '#767676']) s.push(['hover', [b]]);
  s.push(['hover', ['#5b2a86', { inks: ['#fff4d6'] }]], ['hover', ['#fff4d6', { inks: ['#fff4d6'] }]]);
  return s;
}

export function call(g, name, args) {
  if (name === 'shade') return g.hue(args[0]).shade(args[1], args[2]);
  if (name === 'hover') return g.swatch(...args).hover;
  if (name === 'sceneShade') return g.scene(args[0], args[1])[args[2]].shade(args[3], args[4]);
  const r = g[name](...args);
  if (name === 'contrast') return Number(r.toFixed(6));
  if (name === 'swatch') return swatchOut(r);
  if (Array.isArray(r)) return paletteOut(r);
  return colourOut(r);
}

export function run(c) {
  const g = env(c.env);
  return steps().map(([name, args]) => ({ call: name, args, out: call(g, name, args) }));
}

// mix needs no environment: [a, b, t] for each.
const pairs = [['#ff0000', '#0000ff'], ['#000000', '#ffffff'], ['#9ec9e8', '#2f4f2f'], ['#1c1d20', '#faa804'], ['#00ffcc', '#5b2a86'], ['#808080', '#808080']];
export const mixes = pairs.flatMap(([a, b]) => [-0.5, 0, 0.25, 0.5, 0.75, 1, 1.5].map((t) => [a, b, t]));
export const mixOut = (args) => mix(...args);
