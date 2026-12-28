// Une palette d'encres par concert, dans cet ordre, puis on recommence (DA sérigraphie).
export const PALETTES = [
  { nom: 'Rouge et nuit', bg: '#ff5a43', a: '#ffc93c', b: '#ff9fc0', d: '#1d1e60', p: '#fff6e8', ombre: '#5a4fb0' },
  { nom: 'Vert et rose', bg: '#25b58a', a: '#ff8fc4', b: '#ffd84a', d: '#0e2f42', p: '#fdf7e6', ombre: '#3f7fa8' },
  { nom: 'Jaune et bleu', bg: '#ffcf2e', a: '#ff5a43', b: '#7fc4ff', d: '#1d2a86', p: '#fffaf0', ombre: '#7a5fc0' },
  { nom: 'Lilas et tomate', bg: '#b7a6ff', a: '#ff5a43', b: '#ffe04d', d: '#2a1a5e', p: '#fff8ec', ombre: '#7566c9' },
];

// L'encre derrière un monstre, selon sa couleur. Jamais celle de son corps ni de son motif : il se lit sur n'importe quel
// écran. Ses accessoires l'évitent aussi (src/salle/accessoires.js).
export const FONDS = ['b', 'a', 'a', 'b', 'a', 'p'];

export const encres = (i = 0) => {
  const { bg, a, b, d, p } = PALETTES[i];
  return { '--bg': bg, '--a': a, '--b': b, '--d': d, '--p': p };
};

// La trame : des points qui grossissent vers le bas, en quinconce. Sert de masque, l'encre vient du fond de l'élément.
const RANGS = 14, PAS = 10;
const points = Array.from({ length: RANGS }, (_, i) => {
  const r = (0.6 + (6.4 * i) / (RANGS - 1)).toFixed(2), y = i * PAS + PAS / 2;
  return (i % 2 ? [0, PAS * 2] : [PAS]).map((x) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
}).join('');
const trame = `<svg xmlns="http://www.w3.org/2000/svg" width="${PAS * 2}" height="${RANGS * PAS}">${points}</svg>`;
document.documentElement.style.setProperty('--trame', `url("data:image/svg+xml,${encodeURIComponent(trame)}")`);
