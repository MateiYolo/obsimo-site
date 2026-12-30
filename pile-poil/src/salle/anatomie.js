// L'anatomie des monstres : volumes du corps, membres, place du visage.
import * as THREE from 'three';
import { field } from './pate.js';

const PI = Math.PI,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Les joueurs enregistrent leur numéro de modèle : on ajoute à la fin, sans jamais réordonner ni retirer.
export const TYPES = ['Poilu', 'Cyclope', 'Fantôme', 'Poulpe', 'Trois-yeux', 'Nuage', 'Gueulard',
  'Long-cou', 'Crabe', 'Serpentin', 'Oreillard', 'Échasse', 'Pavé', 'Bouée', 'Champignon', 'Étoile'];

// ——— Fiches ———  L : niveaux de la colonne (bassin, ventre, tête). Le visage est au-dessus du dernier.
// En option : portrait [hauteur du centre, côté] pour les formes à montrer en entier dans les listes, ventre [y, demi-largeur,
// demi-hauteur, coupe en bas] pour le motif, mou (raideur, en Hz), haut (sommet réel s'il dépasse la tête), hatX, casque.
const arm = (y, x, r, len = 1.15, k = 0.22, z = 0) => ({ y, x, r, len: len * 0.8, k, z });
// Un anneau de serpent posé à plat, qui monte de y0 à y1.
const spire = (r, y0, y1, a0, tours) =>
  [...Array(19)].map((_, i) => {
    const a = (a0 + (i / 18) * tours) * 2 * PI;
    return [Math.sin(a) * r, y0 + ((y1 - y0) * i) / 18, Math.cos(a) * r];
  });
const FICHES = [
  {
    body: [
      { c: [0, 1.0, 0], r: [0.86, 0.72, 0.7] },
      { c: [0.05, 1.72, 0], r: [0.68, 0.66, 0.6], k: 0.5 },
      { c: [-0.1, 0.72, 0.12], r: [0.8, 0.45, 0.62], k: 0.4 },
    ],
    L: [0.55, 1.1, 1.55],
    top: 2.36,
    face: { x: 0.03, y: 1.68, rx: 0.5, ry: 0.46 },
    eyes: [
      [-0.2, 1.84, 0.19],
      [0.24, 1.86, 0.23],
    ],
    mouth: { x: 0.03, y: 1.5, w: 0.2 },
    arms: arm(1.3, 0.62, [0.21, 0.17], 1.35),
    legs: { x: 0.36, r: [0.26, 0.22], y: 0.6, foot: 0.3 },
    fur: true,
    horns: [0.4, 2.2, 0.8],
    hat: 0.5,
  },
  {
    body: [
      { c: [0, 0.92, 0.05], r: [0.82, 0.66, 0.7] },
      { c: [-0.05, 1.6, 0], r: [0.6, 0.7, 0.52], k: 0.55 },
      { c: [-0.1, 2.08, 0], r: [0.4, 0.38, 0.36], k: 0.45 },
    ],
    L: [0.5, 1.0, 1.35],
    top: 2.44,
    eyes: [[-0.04, 1.78, 0.42]],
    mouth: { x: -0.02, y: 1.16, w: 0.27 },
    arms: arm(1.22, 0.56, [0.15, 0.12], 1.25),
    legs: { x: 0.32, r: [0.2, 0.17], y: 0.55, foot: 0.26 },
    horns: [0.26, 2.32, 0.7],
    hat: 0.4,
    hatX: -0.1,
  },
  {
    body: [
      { c: [0, 1.75, 0], r: [0.64, 0.66, 0.58] },
      { c: [0, 1.15, 0], r: [0.68, 0.8, 0.62], k: 0.4 },
      { c: [0, 0.55, 0], r: [0.82, 0.42, 0.72], k: 0.5 },
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const a = (i / 7) * 2 * PI + 0.2,
          r = [0.36, 0.24, 0.42, 0.28, 0.38, 0.22, 0.34][i];
        return { c: [Math.sin(a) * 0.66, 0.38, Math.cos(a) * 0.56], r: [0.26, r, 0.25], k: 0.16 };
      }),
      { c: [0.12, 2.3, -0.05], r: [0.2, 0.28, 0.2], k: 0.35 },
    ],
    L: [0.35, 0.85, 1.3],
    top: 2.42,
    eyes: [
      [-0.21, 1.82, 0.2],
      [0.23, 1.8, 0.17],
    ],
    mouth: { x: 0.02, y: 1.44, w: 0.18 },
    arms: arm(1.25, 0.56, [0.19, 0.13], 0.95, 0.3),
    float: 0.34,
    hem: 1,
    hat: 0.45,
  },
  {
    body: [
      { c: [0, 1.75, 0], r: [0.84, 0.78, 0.76] },
      { c: [0.06, 2.05, -0.14], r: [0.72, 0.62, 0.64], k: 0.3 },
      { c: [0, 1.15, 0], r: [0.6, 0.4, 0.54], k: 0.4 },
    ],
    L: [0.95, 1.2, 1.5],
    top: 2.66,
    eyes: [
      [-0.3, 1.86, 0.24],
      [0.3, 1.9, 0.21],
    ],
    mouth: { x: 0, y: 1.46, w: 0.24 },
    tent: 7,
    arms: arm(1.32, 0.62, [0.17, 0.12], 1.2),
    hat: 0.56,
  },
  {
    body: [
      { c: [0, 0.98, 0], r: [0.9, 0.64, 0.68] },
      { c: [-0.32, 1.12, 0], r: [0.56, 0.54, 0.52], k: 0.3 },
      { c: [0.38, 0.84, 0.06], r: [0.5, 0.46, 0.5], k: 0.3 },
    ],
    L: [0.45, 0.75, 0.95],
    top: 1.6,
    eyes: [],
    stalks: [
      [-0.52, 1.3, -0.72, 2.14, 0.24],
      [-0.02, 1.4, 0.02, 2.52, 0.3],
      [0.48, 1.25, 0.74, 2.02, 0.22],
    ],
    mouth: { x: -0.02, y: 1.0, w: 0.36 },
    arms: arm(0.98, 0.72, [0.15, 0.12], 1.1),
    legs: { x: 0.4, r: [0.2, 0.17], y: 0.5, foot: 0.26 },
    hat: 0.26,
    hatY: 2.8,
  },
  {
    body: [
      [0, 1.32, 0, 0.72],
      [0.62, 1.16, 0, 0.5],
      [-0.64, 1.2, 0.02, 0.53],
      [0.36, 1.74, -0.05, 0.5],
      [-0.34, 1.8, -0.04, 0.46],
      [0.32, 0.95, 0.1, 0.5],
      [-0.3, 0.92, 0.1, 0.5],
      [-1.0, 0.98, 0, 0.3],
      [1.0, 0.95, -0.04, 0.32],
      [0, 1.4, -0.35, 0.6],
    ].map(([x, y, z, r]) => ({ c: [x, y, z], r: [r, r * 0.95, r * 0.9], k: 0.12 })),
    L: [0.7, 0.95, 1.1],
    top: 2.2,
    eyes: [
      [-0.23, 1.46, 0.2],
      [0.25, 1.44, 0.22],
    ],
    mouth: { x: 0.01, y: 1.12, w: 0.19 },
    arms: arm(1.05, 0.95, [0.11, 0.09], 1.05, 0.12),
    legs: { x: 0.32, r: [0.12, 0.1], y: 0.6, foot: 0.22 },
    puff: 1,
    hat: 0.5,
  },
  {
    body: [
      { c: [0, 1.15, 0], r: [0.98, 0.92, 0.76] },
      { c: [0, 0.66, 0.06], r: [0.86, 0.42, 0.7], k: 0.35 },
      { c: [-0.44, 2.0, 0.05], r: [0.3, 0.3, 0.28], k: 0.2 },
      { c: [0.46, 1.94, 0.05], r: [0.27, 0.27, 0.26], k: 0.2 },
    ],
    L: [0.4, 0.55, 0.7],
    top: 2.1,
    eyes: [
      [-0.44, 2.04, 0.24],
      [0.46, 1.98, 0.21],
    ],
    mouth: { x: 0, y: 1.28, w: 0.7, big: 1 },
    arms: arm(0.95, 0.84, [0.15, 0.13], 1.05),
    legs: { x: 0.42, r: [0.21, 0.18], y: 0.42, foot: 0.28 },
    hat: 0.4,
    hatY: 2.28,
  },
  // Long-cou : une petite tête perchée au bout d'un cou qui balance.
  {
    body: [
      { c: [0, 0.86, 0], r: [0.68, 0.5, 0.56] },
      { p: [[0, 1.0, 0], [0.1, 1.65, 0], [0, 2.3, 0.02]], r: [0.34, 0.2], k: 0.35 },
      { c: [0, 2.48, 0.06], r: [0.52, 0.36, 0.42], k: 0.15 },
    ],
    L: [0.5, 1.4, 2.15],
    top: 2.8,
    eyes: [
      [-0.21, 2.62, 0.19],
      [0.22, 2.6, 0.17],
    ],
    mouth: { x: 0, y: 2.34, w: 0.2 },
    arms: arm(1.02, 0.5, [0.13, 0.1], 0.95),
    legs: { x: 0.34, r: [0.19, 0.16], y: 0.55, foot: 0.25 },
    horns: [0.2, 2.76, 0.42],
    hat: 0.36,
    portrait: [2.1, 1.9],
    ventre: [0.86, 0.46, 0.38, 0.5],
    mou: 2,
  },
  // Crabe : tout en largeur, deux grosses pinces en l'air.
  {
    body: [
      { c: [0, 0.86, 0], r: [1.08, 0.46, 0.62] },
      { c: [0, 1.0, 0], r: [0.7, 0.42, 0.5], k: 0.3 },
    ],
    L: [0.4, 0.55, 0.7],
    top: 1.4,
    eyes: [
      [-0.32, 1.2, 0.23],
      [0.33, 1.18, 0.2],
    ],
    mouth: { x: 0, y: 0.82, w: 0.34 },
    arms: { ...arm(0.95, 0.88, [0.13, 0.11], 0.85, 0.16), pince: true, repos: [0.42, 0.5] },
    pattes: [
      [0.5, 0.16, 0.62, 0.34],
      [0.75, 0, 1.02, 0.05],
      [0.9, -0.16, 1.36, -0.22],
    ],
    patte: { y: 0.66, r: [0.12, 0.07], genou: [0.08, 0.1] },
    hat: 0.46,
    portrait: [1.02, 2.75],
    ventre: [0.5, 0.6, 0.2, 0.3],
    mou: 3,
  },
  // Serpentin : enroulé sur lui-même, la tête dressée.
  {
    body: [
      { p: spire(0.7, 0.26, 0.3, 0, 1.1), r: [0.27, 0.27], k: 0.03 },
      { p: spire(0.46, 0.7, 0.8, 0.1, 1), r: [0.24, 0.23], k: 0.03 },
      { p: [[0.27, 0.82, 0.37], [-0.2, 1.08, 0.2], [-0.14, 1.5, 0], [0.06, 1.9, 0]], r: [0.23, 0.22], k: 0.05 },
      { c: [0.06, 2.1, 0.06], r: [0.54, 0.38, 0.46], k: 0.15 },
      { p: [[0.6, 0.26, 0.4], [1.02, 0.22, 0.3], [1.36, 0.55, 0.2]], r: [0.25, 0.05], k: 0.08 },
    ],
    L: [0.5, 1.15, 1.75],
    top: 2.44,
    eyes: [
      [-0.16, 2.24, 0.2],
      [0.3, 2.22, 0.17],
    ],
    mouth: { x: 0.06, y: 1.95, w: 0.24 },
    arms: arm(1.42, 0.34, [0.11, 0.09], 0.8, 0.14),
    hat: 0.38,
    hatX: 0.06,
    portrait: [1.45, 2.35],
    mou: 2,
  },
  // Oreillard : tout petit, avec des oreilles deux fois plus hautes que lui.
  {
    body: [
      { c: [0, 0.8, 0], r: [0.7, 0.6, 0.6] },
      { c: [0, 1.05, 0], r: [0.58, 0.44, 0.52], k: 0.3 },
    ],
    L: [0.4, 0.6, 0.75],
    top: 1.46,
    haut: 2.7,
    hatZ: 0.2, // devant les oreilles
    eyes: [
      [-0.24, 1.12, 0.21],
      [0.25, 1.1, 0.19],
    ],
    mouth: { x: 0, y: 0.8, w: 0.2 },
    arms: arm(0.72, 0.58, [0.12, 0.1], 0.7),
    legs: { x: 0.32, r: [0.18, 0.16], y: 0.42, foot: 0.3 },
    oreilles: [
      [-0.3, 1.3, -0.5, 2.5],
      [0.32, 1.28, 0.95, 2.2],
    ],
    hat: 0.36,
    portrait: [1.5, 2.5],
    ventre: [0.44, 0.4, 0.24, 0.24],
    mou: 2.8,
  },
  // Échasse : une boule haut perchée sur six pattes de faucheux.
  {
    body: [{ c: [0, 1.85, 0], r: [0.68, 0.6, 0.6] }],
    L: [1.35, 1.5, 1.65],
    top: 2.44,
    eyes: [
      [-0.23, 2.0, 0.22],
      [0.25, 2.02, 0.19],
    ],
    mouth: { x: 0, y: 1.68, w: 0.2 },
    arms: arm(1.75, 0.58, [0.09, 0.075], 0.8, 0.12),
    pattes: [
      [0.2, 0.2, 0.5, 0.55],
      [0.36, 0, 0.98, 0.1],
      [0.4, -0.2, 1.42, -0.3],
    ],
    patte: { y: 1.5, r: [0.1, 0.065], genou: [0.26, 0.75] },
    hat: 0.42,
    portrait: [1.6, 2.3],
    ventre: [1.4, 0.36, 0.17, 1.1],
    mou: 2.2,
  },
  // Pavé : des angles, enfin.
  {
    body: [{ c: [0, 1.12, 0], r: [0.86, 0.82, 0.6], coins: 0.15 }],
    L: [0.45, 0.75, 1.0],
    top: 1.94,
    eyes: [
      [-0.34, 1.52, 0.25],
      [0.36, 1.5, 0.21],
    ],
    mouth: { x: 0, y: 1.05, w: 0.4 },
    arms: arm(1.05, 0.82, [0.13, 0.11], 1, 0.1),
    legs: { x: 0.46, r: [0.19, 0.17], y: 0.45, foot: 0.26 },
    hat: 0.5,
    portrait: [1.2, 2.2],
    mou: 3.4,
  },
  // Bouée : on voit à travers.
  {
    body: [{ c: [0, 1.42, 0], r: [1.08, 1.08, 0.36], trou: [0.72, 0.36] }],
    L: [0.55, 1.1, 1.7],
    top: 2.5,
    eyes: [
      [-0.38, 2.06, 0.23],
      [0.4, 2.04, 0.2],
    ],
    mouth: { x: 0, y: 0.74, w: 0.24 },
    arms: arm(1.3, 0.98, [0.13, 0.1], 0.85, 0.12),
    legs: { x: 0.36, r: [0.17, 0.15], y: 0.5, foot: 0.25 },
    hat: 0.4,
    portrait: [1.5, 2.5],
    ventre: [1.42, 0.5, 0.5, 0.5],
    mou: 2.4,
  },
  // Champignon : un grand chapeau, le visage à l'abri dessous.
  {
    body: [
      { c: [0, 0.75, 0], r: [0.62, 0.72, 0.56] },
      { c: [0, 1.82, -0.06], r: [1.28, 0.42, 0.8], k: 0.14 },
      { c: [0, 2.05, -0.06], r: [0.85, 0.5, 0.66], k: 0.35 },
    ],
    L: [0.35, 0.8, 1.4],
    top: 2.54,
    eyes: [
      [-0.23, 1.12, 0.2],
      [0.24, 1.1, 0.18],
    ],
    mouth: { x: 0, y: 0.78, w: 0.2 },
    arms: arm(0.72, 0.52, [0.11, 0.09], 0.8),
    legs: { x: 0.28, r: [0.17, 0.15], y: 0.35, foot: 0.24 },
    hat: 0.5,
    casque: 1.85,
    portrait: [1.45, 2.75],
    ventre: [0.4, 0.4, 0.26, 0.2],
    mou: 2.4,
  },
  // Étoile : cinq branches, et les bras et les jambes en font partie.
  {
    body: [
      { c: [0, 1.2, 0], r: [0.66, 0.62, 0.5] },
      { p: [[0, 1.3, 0], [0.03, 1.95, 0], [0.12, 2.5, 0]], r: [0.52, 0.1], k: 0.3 },
    ],
    L: [0.7, 1.0, 1.25],
    top: 2.56,
    eyes: [
      [-0.21, 1.52, 0.21],
      [0.22, 1.5, 0.18],
    ],
    mouth: { x: 0, y: 1.16, w: 0.24 },
    arms: { ...arm(1.36, 0.34, [0.4, 0.13], 1.2, 0.3), nu: true, repos: [0.92, 0.12] },
    legs: { x: 0.72, x0: 0.3, r: [0.42, 0.17], y: 0.9, nu: true },
    hat: 0.24,
    hatX: 0.1,
    casque: 1.95,
    portrait: [1.4, 2.65],
    mou: 2.6,
  },
];
const NB = { arm: 5, leg: 3, tent: 5, stalk: 4 };

// Volumes, chaînes d'os et relief d'un modèle.
export function anatomie(t) {
  const s = FICHES[t],
    parts = [...s.body],
    chains = [];
  let B = 3;
  const chain = (kind, pts, r, k, extra = {}) => {
    const n = NB[kind],
      A = V(...pts[0]),
      Z = V(...pts[1]),
      p = [...Array(n)].map((_, i) => A.clone().lerp(Z, i / (n - 1))),
      c = { kind, first: B, n, rest: p, dir: Z.clone().sub(A).normalize(), len: A.distanceTo(Z), ...extra };
    parts.push({ p: p.map((q) => q.toArray()), r, k, chain: B, bones: n });
    c.end = (o, rr, kk = 0.08) =>
      parts.push(
        rr.length === 2
          ? { p: o, r: rr, k: kk, chain: c.first, bones: n, tip: 1 }
          : { c: o, r: rr, k: kk, chain: c.first, bones: n },
      );
    B += n;
    chains.push(c);
    return c;
  };
  for (const q of [-1, 1]) {
    {
      const a = s.arms,
        A = [q * a.x, a.y, a.z],
        Z = [q * (a.x + a.len), a.y - 0.1, a.z],
        c = chain('arm', [A, Z], a.r, a.k, { side: q }),
        h = a.r[1] * 1.5;
      if (a.pince) {
        c.end([Z[0] + q * 0.2, Z[1], Z[2]], [0.27, 0.24, 0.2], 0.12);
        c.end([Z[0] + q * 0.44, Z[1] + 0.17, Z[2]], [0.27, 0.13, 0.15], 0.06);
        c.end([Z[0] + q * 0.42, Z[1] - 0.17, Z[2]], [0.22, 0.1, 0.13], 0.06);
      } else if (!a.nu) c.end([Z[0] + q * 0.06, Z[1], Z[2]], [h * 1.15, h * 1.05, h * 0.85], 0.1);
      for (const [an, l] of [
        [0.62, 1.5],
        [0.08, 1.85],
        [-0.5, 1.6],
      ].slice(a.pince || a.nu ? 3 : 0))
        c.end([Z[0] + q * Math.cos(an) * h * l, Z[1] + Math.sin(an) * h * l, Z[2]], [h * 0.46, h * 0.4, h * 0.42], 0.1);
    }
    if (s.legs) {
      const l = s.legs,
        c = chain(
          'leg',
          [
            [q * (l.x0 ?? l.x * 0.85), l.y, 0],
            [q * l.x, 0.14, 0.02],
          ],
          l.r,
          0.2,
          { side: q },
        );
      if (!l.nu) c.end([q * (l.x + 0.03), 0.12, 0.12], [l.foot * 0.82, 0.15, l.foot * 1.15], 0.12);
      for (const d of l.nu ? [] : [-1, 0, 1])
        c.end(
          [q * (l.x + 0.03) + d * l.foot * 0.5, 0.1, 0.12 + l.foot * (0.98 - Math.abs(d) * 0.12)],
          [0.085, 0.09, 0.1],
          0.06,
        );
    }
  }
  for (const [x0, z0, x1, z1] of s.pattes ?? [])
    for (const q of [-1, 1]) {
      const { y, r, genou } = s.patte;
      chain('leg', [[q * x0, y, z0], [q * x1, 0.08, z1]], r, 0.12, { side: q, genou }).end(
        [q * x1, 0.07, z1 + 0.03], [r[1] * 1.7, r[1] * 1.1, r[1] * 2], 0.06);
    }
  s.oreilles?.forEach(([x0, y0, x1, y1]) =>
    chain('stalk', [[x0, y0 - 0.1, 0], [x1, y1, 0]], [0.17, 0.2], 0.16));
  if (s.tent)
    for (let i = 0; i < s.tent; i++) {
      const a = ((i + 0.5) / s.tent) * 2 * PI,
        x = Math.sin(a),
        z = Math.cos(a);
      chain(
        'tent',
        [
          [x * 0.36, 1.12, z * 0.34],
          [x * 1.3, 0.3, z * 1.2],
        ],
        [0.25, 0.1],
        0.2,
        { a },
      );
    }
  s.stalks?.forEach(([x0, y0, x1, y1, r]) =>
    chain(
      'stalk',
      [
        [x0, y0 - 0.1, 0],
        [x1, y1, 0],
      ],
      [0.13, 0.09],
      0.22,
      { eye: r },
    ).end([x1, y1, -0.02], [r * 0.92, r * 0.92, r * 0.85], 0.08),
  );
  const f = field(s.body);
  // Le relief du visage : la profondeur de la peau sous un point (x, y) de face.
  const Z = (x, y) => {
    let z = 1.6;
    for (let i = 0; i < 26; i++) {
      const d = f(x, y, z);
      if (Math.abs(d) < 0.003) break;
      z -= d * 0.9;
      if (z < -0.5) return 0;
    }
    return z;
  };
  return { s, chains, bones: B, Z, parts };
}
