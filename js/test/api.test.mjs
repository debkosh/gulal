// What the API promises, beyond the vectors.
import assert from 'node:assert/strict';
import { env, replay, mix } from '../dist/gulal.js';

const gulal = env({ seed: 'api', scheme: 'light', accent: '#0faaaa' });

// the same text, the same colour, whatever the seed
assert.equal(gulal.fromText('news.example.com').hex, env({ seed: 'other', scheme: 'light', accent: '#0faaaa' }).fromText('news.example.com').hex);

// the same seed and calls, the same colours; a replay gives them again without the calls before
const a = env({ seed: 's1' }), b = env({ seed: 's1' });
a.random(); b.random();
const pa = a.random(5), pb = b.random(5);
assert.deepEqual(pa.map(String), pb.map(String));
assert.deepEqual(replay(pa.replay).map(String), pa.map(String));

// no seed: one is picked and shown
const e = env();
assert.match(e.seed, /^[0-9a-f]{8}$/);

// a picked colour reads on its swatch
const s = gulal.swatch('#5b2a86');
for (const k of ['ink', 'muted', 'tonal', 'complementary', 'accent']) assert.ok(gulal.contrast(s[k], s.background) >= 60, k);
for (const list of Object.values(s.harmony)) for (const c of list) assert.ok(gulal.contrast(c, s.background) >= 60);

// adapt with keep: a near-grey stays near-grey, a vivid colour is not dulled
for (const scheme of ['light', 'dark']) {
  const g = env({ seed: 'api', scheme, accent: '#0faaaa' });
  const grey = g.adapt('#64748b', { keep: true }).oklch.c, vivid = g.adapt('#8b5cf6', { keep: true }).oklch.c;
  assert.ok(Math.abs(grey - 0.041) < 0.005, `near-grey: ${grey}`);
  assert.ok(vivid > g.adapt('#8b5cf6').oklch.c + 0.05, `vivid: ${vivid}`);
}

// a hover shows, and its ink still reads
for (const bg of ['#7c3aed', '#c0b0ff', '#ffffff', '#000000', '#fafafa', '#0b1026']) {
  const x = gulal.swatch(bg);
  assert.notEqual(x.hover, x.background);
  assert.ok(gulal.contrast(x.ink, x.hover) >= 60, `${x.ink} on ${x.hover}`);
}

// the best of the given inks
assert.equal(gulal.swatch('#ffffff', { inks: ['#eeeeee', '#14213d', '#333333'] }).ink, '#14213d');

// palettes are arrays
assert.equal(gulal.fluent(4).length, 4);
assert.ok(Array.isArray(gulal.distinct(3)));

// a palette kept apart: no two hues closer than independent draws would allow on average
const hues = env({ seed: 'apart' }).random(6).map((c) => c.oklch.h);
for (let i = 0; i < hues.length; i++) for (let j = i + 1; j < hues.length; j++) {
  const d = Math.abs(hues[i] - hues[j]);
  assert.ok(Math.min(d, 360 - d) > 25, 'kept apart');
}

// depth tones: six steps from the page or a sky are six distinct tones, never black or white
for (const [scheme, from, up] of [['light', undefined, false], ['dark', undefined, false], ['dark', undefined, true], ['light', '#9ec9e8', true], ['dark', '#0b1026', false]]) {
  const c = env({ seed: 'api', scheme }).hue(140);
  const tones = [0, 1, 2, 3, 4, 5, 6].map((n) => c.shade(n, { from, up }));
  assert.equal(new Set(tones).size, tones.length, `${scheme} ${from} ${up}: ${tones}`);
  for (const t of tones) assert.ok(t !== '#000000' && t !== '#ffffff', t);
}
assert.throws(() => gulal.hue(0).shade(-1));
assert.throws(() => gulal.hue(0).shade(1, { from: 'nope' }));

// mix: the ends are the colours, t clamps
assert.equal(mix('#9ec9e8', '#2f4f2f', 0), '#9ec9e8');
assert.equal(mix('#9ec9e8', '#2f4f2f', 1), '#2f4f2f');
assert.equal(mix('#9ec9e8', '#2f4f2f', 7), '#2f4f2f');
assert.throws(() => mix('#fff', 'nope', 0.5));

// scene: picks first, a colour pick exactly; no picks is fluent
const sc = gulal.scene(5, { picks: ['#3f6b4a', 140] });
assert.equal(sc.length, 5);
assert.equal(sc[0].hex, '#3f6b4a');
assert.equal(sc[1].hex, gulal.hue(140).hex);
assert.deepEqual(env({ seed: 'f' }).scene(4).map(String), env({ seed: 'f' }).fluent(4).map(String));
assert.throws(() => gulal.scene(5, { picks: ['#fff', '#000', '#f00'] }));
assert.throws(() => gulal.scene(0));
// shuffled: picks kept, others change call to call, a replay gives them again
const sh = env({ seed: 'shuffle', scheme: 'dark' });
const s1 = sh.scene(5, { picks: ['#3f6b4a', '#a7c48a'], shuffle: true }), s2 = sh.scene(5, { picks: ['#3f6b4a', '#a7c48a'], shuffle: true });
assert.equal(s2[0].hex, '#3f6b4a');
assert.notEqual(s1[2].hex, s2[2].hex);
assert.deepEqual(replay(s2.replay).map(String), s2.map(String));

// radiant: a replay gives it again
const rad = env({ seed: 'radiant', scheme: 'dark' }).scene(5, { radiant: true });
assert.deepEqual(replay(rad.replay).map(String), rad.map(String));

// soft: a replay gives it again; not with radiant
const so = env({ seed: 'soft', scheme: 'dark' }).scene(5, { soft: true });
assert.deepEqual(replay(so.replay).map(String), so.map(String));
assert.throws(() => gulal.scene(5, { soft: true, radiant: true }));

console.log('api: all checks pass');
