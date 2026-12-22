// Renders each concept's soundtrack with the engine of the web demo (public/gateaway/index.html, itself a port of the
// plugin), so what people hear in the ad is what the plugin does. Also writes the curves and levels the video draws.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { CONCEPTS, LOOPS, SONG, FPS, totalBars } from '../src/ads.js';

const root = new URL('..', import.meta.url);
const repo = new URL('..', root);
const html = readFileSync(new URL('public/gateaway/index.html', repo), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const load = (start, name) => {
  const code = scripts.find((s) => s.includes(start) && !s.includes('GateEngineSrc ='));
  if (!code) throw new Error(`${name} not found in the demo page`);
  return new Function(`${code}\nreturn ${name};`)();
};
const GateEngine = load('class GateEngine', 'GateEngine');
const GA = load('const GA = (() =>', 'GA');

const SR = 44100;
const decode = (file, ch) => {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', fileURLToPath(new URL(file, repo)), '-f', 'f32le', '-ac', ch, '-ar', SR, '-'], { maxBuffer: 1 << 28 });
  const all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  return Array.from({ length: ch }, (_, c) => all.filter((_, i) => i % ch === c));
};
const loops = LOOPS.map(({ file }) => {
  const [mono] = decode(file, 1);
  return { mono, src: GA.analyze(mono, SR) };
});
const DEFAULTS = { attack: 20, contrast: 90, release: 0, depth: 100, loop: 0, speed: 2, reso: 30, offset: 0, swing: 0, density: 100, mode: 0, ftype: 0, invert: 0, smooth: 15, punch: 80 };

// Same curve as the plugin's display (rebuildCurve in the demo), centred on 0,0
function curve(env) {
  const K = 720, n = env ? env.length : 0, raw = [];
  for (let i = 0; i < K; i++) {
    let e = env ? 0 : 1;
    if (env) for (let j = Math.floor((i / K) * n); j < Math.max(Math.floor((i / K) * n) + 1, Math.floor(((i + 1) / K) * n)); j++) e = Math.max(e, env[j]);
    const t = (i / K) * Math.PI * 2, r = 34 + e * 54;
    raw.push([r * Math.sin(3 * t), r * Math.sin(2 * t)]);
  }
  return raw.map((_, i) => [0, 1].map((a) => {
    let s = 0;
    for (let k = -3; k <= 3; k++) s += raw[(i + k + K) % K][a];
    return +(s / 7).toFixed(2);
  }));
}
function wav(chs) {
  const n = chs[0].length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, chs[c][i])) * 32767), 44 + i * 4 + c * 2);
  return b;
}

for (const d of ['public/audio/', 'src/data/']) mkdirSync(new URL(d, root), { recursive: true });
const data = { loops: loops.map(({ mono }) => Array.from({ length: 60 }, (_, i) => {
  let m = 0; const w = mono.length / 60;
  for (let j = Math.floor(i * w); j < (i + 1) * w; j++) m = Math.max(m, Math.abs(mono[j]) || 0);
  return +m.toFixed(3);
})) };

for (const [id, c] of Object.entries(CONCEPTS)) {
  const { bpm, params } = SONG[c.song], P = { ...DEFAULTS, ...params }, spb = (SR * 240) / bpm, N = Math.round(totalBars(c) * spb);
  const track = decode(SONG[c.song].track, 2), bed = decode(SONG[c.song].bed, 2);
  for (const [what, t] of [['track', track], ['bed', bed]]) {
    const bars = t[0].length / spb;
    if (Math.abs(bars - Math.round(bars)) > 0.02 || bars < 0.98) throw new Error(`${SONG[c.song].name}: ${what} lasts ${bars.toFixed(2)} bars at ${bpm} bpm, it must be a whole number`);
  }
  const shapes = loops.map((l) => GA.shape(l.src, { ...P, bpm }));
  const gains = shapes.map((s) => 10 ** (GA.autoGainDb(s, P, bpm) / 20));
  const curves = [curve(null), ...shapes.map((s) => curve(GA.smoothForDisplay(s, P.attack, P.smooth, P.speed, bpm)))];
  const mix = [new Float32Array(N), new Float32Array(N)];
  const eng = new GateEngine(SR); eng.bpm = bpm;
  const frames = [], lv = { track: null, bed: null, drums: null }, B = 64;
  const ends = []; let acc = 0;
  for (const s of c.scenes) ends.push((acc += s.bars) * spb);
  for (let pos = 0; pos < N; pos += B) {
    const n = Math.min(B, N - pos), s = c.scenes[Math.max(0, ends.findIndex((e) => pos < e))];
    const k = s.fx ? s.fx - 1 : -1;
    eng.env = k < 0 ? null : shapes[k].env; eng.bars = k < 0 ? 1 : shapes[k].bars; eng.dur = k < 0 ? 1 : shapes[k].dur;
    eng.p = { ...P, depth: k < 0 ? 0 : 100, mk: k < 0 ? 1 : gains[k] };
    const ins = track.map((t) => Float32Array.from({ length: n }, (_, i) => t[(pos + i) % t.length]));
    const outs = [new Float32Array(n), new Float32Array(n)];
    eng.process(ins, outs, n);
    // the loop itself, stretched to the song tempo like the envelope is
    const dl = s.loop ? loops[s.loop - 1].mono : null, dn = dl ? shapes[s.loop - 1].bars * spb : 1;
    for (let i = 0; i < n; i++) {
      for (const key in lv) { const t = s[key] ?? 0; lv[key] = lv[key] === null ? t : lv[key] + (t - lv[key]) * 0.004; }
      let d = 0;
      if (dl) { const x = (((pos + i) % dn) / dn) * dl.length, j = Math.floor(x); d = dl[j] + ((dl[(j + 1) % dl.length] ?? 0) - dl[j]) * (x - j); }
      for (let ch = 0; ch < 2; ch++) mix[ch][pos + i] = outs[ch][i] * lv.track + bed[ch][(pos + i) % bed[ch].length] * lv.bed + d * lv.drums;
    }
    while (frames.length * (SR / FPS) < pos + n) frames.push([+(k < 0 ? 1 : eng.g).toFixed(3), +(k < 0 ? ((pos / spb) % 1) : eng.phase).toFixed(4)]);
  }
  const W = totalBars(c) * 64, wave = Array.from({ length: W }, (_, i) => {
    let m = 0;
    for (let j = Math.floor((i * N) / W); j < ((i + 1) * N) / W; j++) m = Math.max(m, Math.abs(mix[0][j]) || 0);
    return m;
  });
  const top = Math.max(...wave);
  data[id] = { frames, curves, wave: wave.map((v) => +(v / top).toFixed(3)) };
  const tmp = new URL(`public/audio/${id}.raw.wav`, root).pathname, out = new URL(`public/audio/${id}.wav`, root).pathname;
  const headroom = 0.7 / top; mix.forEach((m) => m.forEach((v, i) => { m[i] = v * headroom; }));
  writeFileSync(tmp, wav(mix));
  // One fixed gain up to about -14 LUFS plus a peak limiter: never a compressor, the before/after has to stay honest
  const rep = execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "${tmp}" -af ebur128 -f null - 2>&1`]).toString();
  const lufs = +[...rep.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop()[1];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-af', `volume=${-14 - lufs}dB,alimiter=limit=0.89:level=false`, '-ar', '48000', out]);
  execFileSync('rm', [tmp]);
  console.log(id, `${(N / SR).toFixed(2)}s`, `${lufs} LUFS before gain`, 'bars per loop:', shapes.map((s) => s.bars).join(' '));
}
writeFileSync(new URL('src/data/data.json', root), JSON.stringify(data));
