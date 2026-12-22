// Every ad is described here: the sound (scripts/audio.mjs renders it with the plugin's own engine) and the words on
// screen. One scene = `bars` bars of music, so every cut lands on a downbeat.
//
// scene: fx    = loop number (see LOOPS) whose groove gates the track, 0 = track untouched
//        track / bed / drums = levels (drums: the loop itself is heard, `loop` says which one)
//        drop  = a file card flies in and lands on the plugin at the end of the scene
//        text  = headline ("$hook" is replaced by each hook variant), end = end card
const END = { bars: 2, end: true };

export const CONCEPTS = {
  // Before / after on a held synth
  flat: {
    song: 1,
    hooks: { a: 'Your pad is boring.', b: 'Stop drawing volume automation.' },
    scenes: [
      { bars: 1, fx: 0, track: 1, text: '$hook' },
      { bars: 1, fx: 0, track: 1, drop: 5, text: 'Drop a drum loop on it.' },
      { bars: 2, fx: 5, track: 1, text: 'Now it grooves.' },
      { bars: 2, fx: 5, track: 1, bed: 0.6, text: 'Same notes. Zero automation.' },
      { ...END, fx: 5, track: 1, bed: 0.6 },
    ],
  },
  // One sound, five grooves
  five: {
    song: 1,
    hooks: { a: '1 synth.\n5 drum loops.', b: 'Which groove wins?\n1, 2, 3, 4 or 5' },
    scenes: [
      { bars: 1, fx: 0, track: 1, drop: 1, text: '$hook' },
      ...[1, 2, 3, 4, 5].map((n) => ({ bars: 1, fx: n, track: 1, count: n, drop: n < 5 ? n + 1 : 0 })),
      { ...END, fx: 5, track: 1, bed: 0.6 },
    ],
  },
  // Hear the drums, then hear the vocal play them
  mute: {
    song: 2,
    hooks: { a: 'Remember this drum loop.', b: 'Steal the groove,\nnot the drums.' },
    scenes: [
      { bars: 2, fx: 4, track: 0, drums: 0.9, loop: 4, text: '$hook' },
      { bars: 2, fx: 4, track: 1, text: 'Drums muted.\nThe vocal plays it now.' },
      { bars: 2, fx: 4, track: 1, bed: 0.6, text: 'Any rhythm.\nAny sound.' },
      { ...END, fx: 4, track: 1, bed: 0.6 },
    ],
  },
};

// The sounds. Paths start at the root of the repo. To add a prod: put its files in ads/prods/ (ignored by git, the repo
// is public), add it here, then use its key as `song` in a concept.
//   track  = the sound that gets gated, WITHOUT any gate, sidechain or volume automation
//   bed    = the rest of the mix without that sound
//   params = plugin settings, when the default ones do not suit it (names and values of the web demo)
// Files must start on a downbeat, last a whole number of bars and share the same bpm; they loop if they are too short.
const demo = 'public/gateaway/audio/';
export const SONG = {
  1: { bpm: 131, name: 'SYNTH', track: `${demo}song1-gate.wav`, bed: `${demo}song1-bed.wav` },
  2: { bpm: 133, name: 'VOCAL', track: `${demo}song2-gate.wav`, bed: `${demo}song2-bed.wav` },
};
// The rhythms, numbered from 1. Any tempo: they are stretched to the song like in the plugin.
export const LOOPS = [1, 2, 3, 4, 5].map((n) => ({ name: `drumloop ${n}.wav`, file: `${demo}loop${n}.wav` }));
export const FPS = 30;
export const barFrames = (c) => (240 / SONG[c.song].bpm) * FPS;
export const totalBars = (c) => c.scenes.reduce((n, s) => n + s.bars, 0);
export const ADS = Object.entries(CONCEPTS).flatMap(([concept, c]) =>
  Object.keys(c.hooks).map((hook) => ({ id: `${concept}-${hook}`, concept, hook })));
