// Une palette d'encres par concert, dans cet ordre, puis on recommence (DA sérigraphie).
export const PALETTES = [
  { nom: 'Rouge et nuit', bg: '#ff5a43', a: '#ffc93c', b: '#ff9fc0', d: '#1d1e60', p: '#fff6e8', ombre: '#5a4fb0' },
  { nom: 'Vert et rose', bg: '#25b58a', a: '#ff8fc4', b: '#ffd84a', d: '#0e2f42', p: '#fdf7e6', ombre: '#3f7fa8' },
  { nom: 'Jaune et bleu', bg: '#ffcf2e', a: '#ff5a43', b: '#7fc4ff', d: '#1d2a86', p: '#fffaf0', ombre: '#7a5fc0' },
  { nom: 'Lilas et tomate', bg: '#b7a6ff', a: '#ff5a43', b: '#ffe04d', d: '#2a1a5e', p: '#fff8ec', ombre: '#7566c9' },
];

export const encres = (i = 0) => {
  const { bg, a, b, d, p } = PALETTES[i];
  return { '--bg': bg, '--a': a, '--b': b, '--d': d, '--p': p };
};
