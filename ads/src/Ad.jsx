import React from 'react';
import { AbsoluteFill, Audio, Easing, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { CONCEPTS, LOOPS, SONG, barFrames, totalBars } from './ads.js';
import data from './data/data.json';

// The plugin's two themes: dark while the track is untouched, light once the gate is on
const DARK = { bg: '#0c0c0c', ink: '#e6e6e2', mute: '#8a8a86', acc: '#5fbf8f' };
const LIGHT = { bg: '#ecebe7', ink: '#121212', mute: '#6a6a66', acc: '#0f7a45' };
// Reels covers the top 14 % and the bottom 35 % with its own interface: words stay between y = 270 and y = 1248
const PAD = 70, TOP = 280;
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const path = (pts) => `M${pts.map((p) => p.join(' ')).join('L')}Z`;

function Curve({ d, frame, fx, from, since, size, th }) {
  // morph from the previous shape over 5 frames, right on the downbeat
  const m = interpolate(since, [0, 5], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const A = d.curves[from], B = d.curves[fx];
  const pts = B.map((p, i) => [A[i][0] + (p[0] - A[i][0]) * m, A[i][1] + (p[1] - A[i][1]) * m]);
  const [g, ph] = d.frames[Math.min(frame, d.frames.length - 1)];
  const dot = pts[Math.floor(ph * pts.length) % pts.length];
  return (
    <svg width={size} height={size} viewBox="-100 -100 200 200" style={{ overflow: 'visible', display: 'block' }}>
      <g stroke={th.mute} strokeWidth="0.8"><path d="M0 -98V-90M0 90V98M-98 0H-90M90 0H98M0 -6V6M-6 0H6" /></g>
      <g transform={`scale(${fx ? 0.94 + g * 0.1 : 1})`}>
        <path d={path(pts)} fill="none" stroke={th.ink} strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx={dot[0]} cy={dot[1]} r={2.5 + g * 3.5} fill={th.acc} />
      </g>
    </svg>
  );
}

function FileCard({ n, style }) {
  return (
    <div style={{ position: 'absolute', width: 560, height: 128, borderRadius: 22, background: '#fff', color: '#1d1d1f', display: 'flex', alignItems: 'center', gap: 24, padding: '0 28px', boxShadow: '0 24px 60px rgba(0,0,0,.35)', ...style }}>
      <svg width="150" height="70" viewBox="0 0 60 28">{data.loops[n - 1].filter((_, i) => i % 2 === 0).map((v, i) => <rect key={i} x={i * 2} y={14 - v * 13} width="1.2" height={Math.max(1, v * 26)} fill="#0f7a45" />)}</svg>
      <div style={{ fontSize: 32, fontWeight: 700, whiteSpace: 'nowrap' }}>{LOOPS[n - 1].name}</div>
      <svg width="66" height="66" viewBox="0 0 24 24" style={{ position: 'absolute', right: 26, bottom: -36 }}><path d="M4 2l15 12-7 .8 4 7-3 1.6-4-7.2L4 21z" fill="#111" stroke="#fff" strokeWidth="1.4" /></svg>
    </div>
  );
}

function Headline({ text, local, th }) {
  const lines = text.split('\n'), longest = Math.max(...text.split(/\s/).map((w) => w.length));
  const size = Math.min(104, 940 / (longest * 0.612), lines.length > 1 ? 940 / (Math.max(...lines.map((l) => l.length)) * 0.6) * 1.0 : 104);
  // visible from frame 0 (it is the thumbnail and the first thing seen in the feed), then only a small settle
  const y = interpolate(local, [0, 6], [14, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  return <div style={{ position: 'absolute', left: PAD, right: PAD, top: TOP, fontWeight: 700, fontSize: Math.max(66, size), lineHeight: 1.08, letterSpacing: '-0.03em', color: th.ink, whiteSpace: 'pre-line', transform: `translateY(${y}px)` }}>{text}</div>;
}

function Wave({ d, bar, th }) {
  const page = Math.floor(bar / 2), pos = (bar - page * 2) * 64;
  return (
    <svg width={1080 - PAD * 2} height="200" viewBox="0 0 128 40" preserveAspectRatio="none" style={{ position: 'absolute', left: PAD, top: 1330 }}>
      {d.wave.slice(page * 128, page * 128 + 128).map((v, i) => <rect key={i} x={i + 0.2} y={20 - v * 19} width="0.6" height={Math.max(0.5, v * 38)} fill={i <= pos ? th.acc : th.mute} opacity={i <= pos ? 1 : 0.35} />)}
    </svg>
  );
}

function EndCard({ d, frame, fx, local, th }) {
  const inn = (at) => ({ opacity: interpolate(local, [at, at + 5], [0, 1], clamp), transform: `translateY(${interpolate(local, [at, at + 8], [24, 0], { ...clamp, easing: Easing.out(Easing.cubic) })}px)` });
  return (
    <AbsoluteFill style={{ top: TOP, height: 960, alignItems: 'center', color: th.ink, textAlign: 'center' }}>
      <Curve d={d} frame={frame} fx={fx} from={fx} since={99} size={400} th={th} />
      <div style={{ fontWeight: 700, fontSize: 146, letterSpacing: '-0.04em', lineHeight: 1, marginTop: 34 }}>GATE AWAY</div>
      <div style={{ fontSize: 42, marginTop: 20 }}>Turn any rhythm into a gate.</div>
      <div style={{ ...inn(8), background: th.acc, color: '#fff', borderRadius: 80, padding: '28px 54px', fontWeight: 700, fontSize: 44, marginTop: 52 }}>Try it in your browser</div>
      <div style={{ ...inn(14), fontSize: 36, marginTop: 34 }}>obsimo.com/gateaway</div>
      <div style={{ ...inn(18), fontSize: 30, marginTop: 14, color: th.mute }}>VST3 / AU · macOS · from €15</div>
    </AbsoluteFill>
  );
}

export function Ad({ concept, hook }) {
  const frame = useCurrentFrame(), c = CONCEPTS[concept], d = data[concept], bf = barFrames(c);
  let i = 0, start = 0;
  while (i < c.scenes.length - 1 && frame >= Math.round((start + c.scenes[i].bars) * bf)) start += c.scenes[i++].bars;
  const s = c.scenes[i], prev = c.scenes[i - 1], local = frame - Math.round(start * bf), left = s.bars * bf - local;
  const listening = s.drums > 0; // the drum loop itself is playing: still the "before"
  const th = s.fx && !listening ? LIGHT : DARK;
  const changed = prev && prev.fx !== s.fx;
  const hit = changed || (prev && prev.drums) ? interpolate(local, [0, 5], [1, 0], clamp) : 0;
  const text = (s.text || '').replace('$hook', c.hooks[hook]);
  const bar = frame / bf;

  // file card: rests low, then flies onto the curve and lands exactly on the downbeat
  const fly = Math.min(20, s.bars * bf * 0.45);
  const t = interpolate(left, [0, fly], [1, 0], { ...clamp, easing: Easing.in(Easing.cubic) });
  const enter = interpolate(local, [4, 11], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const status = listening ? 'NOW PLAYING: DRUM LOOP' : `NOW PLAYING: ${SONG[c.song].name}${s.bed ? ' + TRACK' : ''}`;

  return (
    <AbsoluteFill style={{ background: th.bg, fontFamily: '"Space Mono"' }}>
      <Audio src={staticFile(`audio/${concept}.wav`)} />
      {s.end ? <EndCard d={d} frame={frame} fx={s.fx} local={local} th={th} /> : (
        <>
          {text && <Headline text={text} local={i ? local : 99} th={th} />}
          {s.count && (
            <div style={{ position: 'absolute', left: PAD, top: TOP - 20, color: th.ink, display: 'flex', alignItems: 'flex-end', gap: 34 }}>
              <span style={{ fontWeight: 700, fontSize: 250, lineHeight: 0.95, letterSpacing: '-0.05em' }}>{s.count}</span>
              <span style={{ fontSize: 40, paddingBottom: 34, color: th.mute }}>{LOOPS[s.count - 1].name}</span>
            </div>
          )}
          <div style={{ position: 'absolute', left: 540 - 350, top: 560, transform: `scale(${1 + hit * 0.09})` }}>
            <Curve d={d} frame={frame} fx={s.fx} from={changed ? prev.fx : s.fx} since={local} size={700} th={th} />
          </div>
          {s.drop > 0 && <FileCard n={s.drop} style={{ left: 260, top: interpolate(t, [0, 1], [1130, 845]), opacity: enter, transform: `translateY(${(1 - enter) * 160}px) rotate(${(1 - t) * -4}deg) scale(${1 - t * 0.55})` }} />}
        </>
      )}
      <div style={{ position: 'absolute', left: PAD, right: PAD, top: 1282, display: 'flex', justifyContent: 'space-between', fontSize: 26, color: th.mute }}>
        <span>{status}</span><span style={{ color: s.fx && !listening ? th.acc : th.mute, fontWeight: 700 }}>GATE {s.fx && !listening ? 'ON' : 'OFF'}</span>
      </div>
      <Wave d={d} bar={Math.min(bar, totalBars(c) - 0.001)} th={th} />
      {hit > 0 && <AbsoluteFill style={{ background: th.acc, opacity: hit * 0.35 }} />}
    </AbsoluteFill>
  );
}
