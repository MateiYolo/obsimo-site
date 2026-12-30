// Les accessoires que portent les monstres. Les règles pour les gagner sont dans server/accessoires.js.
// Chacun se pose sur n'importe quelle forme, d'après sa fiche (top, hatX, hat, eyes, mouth) : rien n'est réglé à la main
// pour une forme en particulier. Une fonction peut renvoyer (t) => …, appelée à chaque image pour l'animer.
import * as THREE from 'three';
import { FONDS } from '../palettes.js';
import { ink } from './encres.js';
import { field, lathe } from './pate.js';

const PI = Math.PI,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  boule = (r, a = 30, b = 20) => new THREE.SphereGeometry(r, a, b);

// Les encres qui se détachent du corps et de la pastille derrière lui : la première est la bonne.
// Celle du motif ne vient qu'en dernier recours.
const libres = (m, ordre) =>
  ordre
    .filter((k) => k !== FONDS[m.cfg.couleur])
    .map((k) => ink[k])
    .filter((c) => c !== m.c1)
    .sort((x, y) => (x === m.c2) - (y === m.c2));
const vives = (m) => libres(m, ['b', 'a', 'bg', 'p', 'd']);
const sombre = (m) => (m.c1 === ink.d ? ink.p : ink.d);
const claire = (m) => libres(m, ['p', 'b', 'a', 'bg'])[0];

// Jusqu'où un chapeau creux s'enfonce : le plus bas niveau où le crâne tient encore dedans. Sur une tête plate il reste
// posé dessus, sur une tête pointue il descend, mais jamais de plus de `fond`.
function enfoncer(s, x0, sommet, rayon, fond) {
  const peau = field(s.body),
    poil = s.fur ? 0.08 : 0,
    demi = (y) =>
      Math.max(
        ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => {
          let d = 0;
          while (d < 1.2 && peau(x0 + a * d, y, b * d) < 0) d += 0.03;
          return d + poil;
        }),
      );
  let e = 0;
  while (e < fond && demi(sommet - e - 0.02) < rayon) e += 0.02;
  return e;
}

function etoile(r1, r2, trou) {
  const f = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 2 * PI + PI / 2,
      r = i % 2 ? r2 : r1;
    f[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  f.closePath();
  if (trou) f.holes.push(new THREE.Path().absarc(0, 0, trou, 0, 2 * PI, true));
  return new THREE.ExtrudeGeometry(f, { depth: 0.05, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 30 });
}

// ——— Sur la tête ———  g a son origine au sommet du crâne, et 1 pour demi-largeur du chapeau.
const TETE = {
  bob(m, g) {
    const h = m.mesh(
      lathe([[0.98, 0.16], [1.34, -0.06], [1.42, -0.05], [1.4, 0], [1, 0.26], [0.93, 0.4], [0.84, 0.8], [0.74, 0.93], [0.45, 0.99], [0, 1]], 56, 6),
      vives(m)[0],
      g,
    );
    h.scale.y = 0.95;
    h.position.y = 0.05;
  },
  couronne(m, g) {
    const n = 6,
      r = 0.78,
      c = vives(m)[0],
      G = new THREE.CylinderGeometry(r * 1.2, r, 0.75, 108, 1, true),
      P = G.attributes.position;
    for (let i = 0; i < P.count; i++)
      if (P.getY(i) > 0) {
        const q = (Math.atan2(P.getX(i), P.getZ(i)) / (2 * PI)) * n;
        P.setY(i, 0.68 * Math.abs((((q % 1) + 1) % 1) - 0.5) * 2);
      }
    G.computeVertexNormals();
    m.mesh(G, c, g).position.y = 0.2;
    for (let i = 0; i < n; i++) {
      const q = (i / n) * 2 * PI;
      m.mesh(boule(0.1, 14, 10), c, g).position.set(Math.sin(q) * r * 1.2, 0.93, Math.cos(q) * r * 1.2);
    }
  },
  cone(m, g) {
    const c = vives(m).find((x) => x !== ink.p),
      r = (y) => 0.98 - 0.75 * y,
      tranche = (y0, y1, encre) => {
        m.mesh(new THREE.CylinderGeometry(r(y1), r(y0), (y1 - y0) * 3.1, 40), encre, g).position.y = ((y0 + y1) / 2) * 3.1 + 0.12;
      };
    tranche(0, 0.3, c);
    tranche(0.3, 0.5, ink.p);
    tranche(0.5, 0.72, c);
    tranche(0.72, 0.86, ink.p);
    tranche(0.86, 1, c);
    m.mesh(new THREE.BoxGeometry(2.6, 0.22, 2.6), c, g).position.y = 0.06;
    g.rotation.set(0.06, 0.5, -0.05);
  },
  aureole(m, g) {
    const t = m.mesh(new THREE.TorusGeometry(0.85, 0.13, 18, 60).rotateX(PI / 2), claire(m), g);
    t.rotation.set(0.2, 0, -0.1);
    t.position.y = 0.75;
    return (s) => (t.position.y = 0.75 + Math.sin(s * 1.8) * 0.08);
  },
  canard(m, g) {
    const c = vives(m)[0],
      noir = c === ink.d ? ink.p : ink.d,
      part = (geo, x, y, z, encre = c) => {
        const o = m.mesh(geo, encre, g);
        o.position.set(x, y, z);
        return o;
      };
    part(boule(1), 0, 0.34, 0).scale.set(0.85, 0.52, 0.66);
    part(new THREE.ConeGeometry(0.28, 0.6, 24), -0.8, 0.66, 0).rotation.z = 0.75;
    part(boule(0.46), 0.46, 1.06, 0.12);
    part(boule(1), 0.9, 1, 0.26, noir).scale.set(0.27, 0.1, 0.2);
    part(boule(0.085, 14, 10), 0.6, 1.18, 0.52, noir);
    const aile = part(boule(1), -0.12, 0.44, 0.6);
    aile.scale.set(0.42, 0.26, 0.16);
    aile.rotation.z = 0.2;
    g.rotation.y = -0.25;
  },
  nuage(m, g) {
    for (const [x, y, r] of [[-0.75, 1.5, 0.42], [-0.2, 1.68, 0.58], [0.42, 1.6, 0.5], [0.86, 1.44, 0.34], [0, 1.4, 0.45]]) m.mesh(boule(r), claire(m), g).position.set(x, y, 0);
    const eau = m.c1 === ink.d ? ink.b : ink.d,
      gouttes = [[-0.6, 0.1], [-0.1, 0.6], [0.36, 0.35], [0.8, 0.85]].map(([x, u]) => {
        const o = m.mesh(lathe([[0, 0.3], [0.05, 0.16], [0.11, 0], [0.08, -0.1], [0, -0.13]], 20, 5), eau, g);
        o.position.set(x, 0, 0.25);
        return { o, u };
      }),
      tomber = (s) => {
        for (const { o, u } of gouttes) {
          const k = (s * 0.7 + u) % 1;
          o.position.y = 1.05 - k * k * 0.85;
          o.scale.setScalar(Math.min(1, k * 6, (1 - k) * 8 + 0.01));
        }
      };
    tomber(0);
    return tomber;
  },
  hautdeforme(m, g) {
    m.mesh(lathe([[1.2, 0], [1.24, 0.06], [0.76, 0.1], [0.72, 0.6], [0.84, 1.5], [0.8, 1.56], [0, 1.56]], 48), sombre(m), g);
    m.mesh(new THREE.CylinderGeometry(0.765, 0.755, 0.28, 48, 1, true), m.c1 === ink.a ? ink.b : ink.a, g).position.y = 0.3;
    g.rotation.z = -0.05;
  },
  fete(m, g) {
    const [c, d] = vives(m),
      H = 1.75,
      r = (i) => 0.72 * (1 - i / 5);
    for (let i = 0; i < 5; i++) m.mesh(new THREE.CylinderGeometry(r(i + 1), r(i), H / 5, 40), i % 2 ? d : c, g).position.y = ((i + 0.5) / 5) * H - 0.08;
    m.mesh(boule(0.22), d, g).position.y = H - 0.08;
    g.rotation.z = -0.09;
  },
  helice(m, g) {
    const [c, d] = vives(m);
    for (let i = 0; i < 6; i++) {
      const q = m.mesh(new THREE.SphereGeometry(0.92, 12, 16, (i / 6) * 2 * PI, PI / 3, 0, PI / 2), i % 2 ? c : d, g);
      q.scale.y = 0.72;
    }
    const visiere = m.mesh(boule(1), c, g);
    visiere.scale.set(0.72, 0.09, 0.62);
    visiere.position.set(0, 0.06, 0.98);
    visiere.rotation.x = 0.12;
    m.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 14), sombre(m), g).position.y = 0.72;
    const pales = new THREE.Group();
    pales.position.y = 0.93;
    g.add(pales);
    for (const q of [-1, 1]) {
      const p = m.mesh(boule(1), sombre(m), pales);
      p.scale.set(0.5, 0.05, 0.17);
      p.position.x = q * 0.46;
      p.rotation.x = q * 0.5;
    }
    // un coup de vent de temps en temps, pas un ventilateur
    return (s) => (pales.rotation.y = s * 0.6 + 7 * Math.sin(s * 0.45) ** 3);
  },
  mage(m, g) {
    const c = m.c1 === ink.d ? ink.a : ink.d;
    m.mesh(lathe([[1.2, -0.06], [1.23, 0], [0.8, 0.12], [0.62, 0.6], [0.36, 1.25], [0.16, 1.75], [0, 1.9]], 48, 4), c, g);
    for (const [a, y, r] of [[0.15, 0.62, 0.2], [-0.75, 0.98, 0.13], [0.75, 1.02, 0.12], [-0.05, 1.32, 0.11]]) {
      const R = 0.8 - y * 0.42,
        e = m.mesh(etoile(r, r * 0.45), c === ink.d ? ink.b : ink.p, g);
      e.position.set(Math.sin(a) * R, y, Math.cos(a) * R);
      e.rotation.set(-0.35, a, 0.2, 'YXZ');
    }
    g.rotation.set(-0.16, 0, 0.17);
  },
  oeuf(m, g) {
    // Un œuf est blanc : l'encre du papier. Sur du blanc, un liseré sombre le détache.
    const lisere = m.c1 === ink.p || FONDS[m.cfg.couleur] === 'p';
    for (const [a, r, l, y] of [[0, 1.02, 0, 0.08], [0.55, 0.52, 0.78, -0.02], [1.9, 0.5, 0.75, 0], [3.4, 0.55, 0.7, 0], [4.9, 0.55, 0.8, 0]]) {
      const b = m.mesh(boule(1), ink.p, g);
      b.scale.set(r, 0.2, r);
      b.position.set(Math.sin(a) * l, y, Math.cos(a) * l);
      if (!lisere) continue;
      const o = m.mesh(boule(1), ink.d, g);
      o.scale.set(r + 0.07, 0.16, r + 0.07);
      o.position.set(Math.sin(a) * l, y - 0.11, Math.cos(a) * l);
    }
    // une coulure sur le front
    const goutte = m.mesh(boule(1), ink.p, g);
    goutte.scale.set(0.3, 0.42, 0.17);
    goutte.position.set(-0.42, -0.2, 0.98);
    const jaune = m.mesh(boule(0.52), [ink.b, ink.a].find((c) => c !== m.c1), g);
    jaune.scale.y = 0.78;
    jaune.position.set(0.05, 0.26, 0.12);
    g.rotation.x = 0.3;
    g.position.y = 0.11;
  },
  // ——— Ce qui tombe sur le plus loin, avec le cône (GAGES dans server/accessoires.js) ———
  seau(m, g) {
    const c = vives(m)[0],
      H = 1.45;
    m.mesh(lathe([[0.96, 0], [1.06, 0], [1.08, 0.08], [1.06, 0.16], [0.98, 0.18], [0.76, H - 0.06], [0.7, H], [0, H]], 48, 2), c, g);
    m.mesh(new THREE.CylinderGeometry(0.85, 0.925, 0.36, 48, 1, true), c === ink.p ? sombre(m) : ink.p, g).position.y = 0.68;
    // l'anse, retombée devant
    const anse = m.mesh(new THREE.TorusGeometry(1.08, 0.055, 12, 48, PI), sombre(m), g);
    anse.position.y = 0.14;
    anse.rotation.x = PI / 2 + 0.22;
    for (const q of [-1, 1]) m.mesh(boule(0.12, 16, 12), sombre(m), g).position.set(q * 1.06, 0.14, 0);
    g.rotation.set(0.05, 0, -0.14);
  },
  casserole(m, g) {
    const c = vives(m)[0];
    m.mesh(lathe([[0.96, 0], [1.08, 0], [1.1, 0.06], [1.08, 0.12], [0.98, 0.14], [0.96, 0.8], [0.86, 0.92], [0, 0.94]], 48, 2), c, g);
    const manche = new THREE.Group();
    manche.position.set(0.9, 0.6, 0);
    manche.rotation.z = 0.12;
    g.add(manche);
    m.mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.5, 14).rotateZ(PI / 2), c, manche).position.x = 0.2;
    m.mesh(new THREE.CapsuleGeometry(0.15, 0.8, 8, 20).rotateZ(PI / 2), sombre(m), manche).position.x = 0.85;
    g.rotation.set(0.08, -0.35, 0.1);
  },
  ventouse(m, g) {
    m.mesh(lathe([[0.84, 0], [0.92, 0.02], [0.92, 0.1], [0.84, 0.3], [0.62, 0.52], [0.3, 0.66], [0.2, 0.86], [0, 0.88]], 48, 3), vives(m)[0], g);
    m.mesh(new THREE.CapsuleGeometry(0.17, 1.3, 8, 20), sombre(m), g).position.y = 1.5;
    g.rotation.set(0.05, 0, 0.16);
  },
};

// Les chapeaux creux : [rayon intérieur, profondeur maximale], à la même échelle que leur dessin.
const CREUX = {
  bob: [0.95, 0.6], couronne: [0.8, 0.4], hautdeforme: [0.78, 0.5], fete: [0.7, 0.35], helice: [0.92, 0.45], mage: [0.8, 0.5],
  cone: [0.7, 0.25], canard: [0.5, 0.15], seau: [0.95, 0.7], casserole: [0.95, 0.5], ventouse: [0.84, 0.3], oeuf: [0.35, 0.3],
};

// Le casque suit les oreilles, pas le sommet du crâne.
function casque(m, g) {
  const { s } = m,
    y = s.casque ? s.casque : s.stalks ? 1.05 : s.mouth.big ? 1.35 : (s.eyes[0]?.[1] ?? 1) - 0.1,
    peau = field(s.body),
    poil = s.fur ? 0.1 : 0;
  let x = 2;
  for (let i = 0; i < 40; i++) x -= peau(x, y, 0) * 0.9;
  const l = x + (s.fur ? 0.16 : 0),
    arceau = m.mesh(new THREE.TorusGeometry(1, 0.085, 14, 60, PI), sombre(m), g);
  // L'arceau passe au-dessus du crâne, coins compris : on le monte tant qu'il rentre dedans.
  const z = s.hatZ ?? -0.04,
    dedans = (h) => [0.35, 0.42, 0.5, 0.58, 0.65].some((a) => peau(Math.cos(a * PI) * l * 1.06, y + Math.sin(a * PI) * h, z) < 0.05);
  let h = (s.stalks ? 1.62 : s.mouth.big ? 2.05 : s.top) - y + 0.06 + poil;
  for (let i = 0; i < 9 && dedans(h); i++) h += 0.04;
  arceau.position.set(0, y, z);
  arceau.scale.set(l * 1.06, h, 1.2);
  for (const q of [-1, 1]) {
    const o = m.mesh(boule(1), vives(m)[0], g);
    o.position.set(q * (l + 0.08), y, 0.06);
    o.scale.set(0.2, 0.34, 0.34);
  }
}

// ——— Sur le visage ———
// Le nez : entre les yeux et la bouche.
function nez(m) {
  const { s } = m,
    M = s.mouth,
    yeux = s.eyes.length ? Math.min(...s.eyes.map((e) => e[1] - e[2])) : M.y + 0.42,
    y = M.big ? M.y + 0.36 : Math.max(M.y + 0.14, Math.min((yeux + M.y) / 2 + 0.05, M.y + 0.3));
  return V(M.x, y, m.Zc(M.x, y));
}
const VISAGE = {
  lunettes(m) {
    const c = m.lid === ink.d ? ink.p : ink.d;
    for (const e of m.eyes) m.mesh(new THREE.TorusGeometry(e.r * 1.22, e.r * 0.17, 14, 44), c, e.g).position.z = e.r * 0.62;
    if (m.s.eyes.length !== 2) return;
    const [A, B] = m.eyes.map((e) => e.g.position.clone().add(V(0, 0, e.r * 0.66))),
      dir = B.clone().sub(A).normalize();
    A.addScaledVector(dir, m.eyes[0].r * 1.22);
    B.addScaledVector(dir, -m.eyes[1].r * 1.22);
    if (B.x > A.x + 0.01) m.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([A, A.clone().lerp(B, 0.5).add(V(0, 0.04, 0.03)), B]), 10, 0.035, 10), c);
  },
  etoiles(m) {
    const c = vives(m)[0];
    for (const e of m.eyes) m.mesh(etoile(e.r * 1.95, e.r * 1.22, e.r * 0.98), c, e.g).position.z = e.r * 0.52;
  },
  clown(m) {
    const p = nez(m),
      r = m.s.mouth.big ? 0.2 : 0.165;
    m.mesh(boule(r), [ink.a, ink.b, ink.bg].find((c) => c !== m.c1 && c !== m.c2)).position.set(p.x, p.y, p.z + r * 0.55);
  },
  moustache(m) {
    const M = m.s.mouth,
      l = M.big ? 0.46 : 0.36,
      y = M.big ? nez(m).y : M.y + 0.1;
    for (const q of [-1, 1]) {
      const courbe = new THREE.CatmullRomCurve3(
          [[0.02, 0], [0.35, -0.12], [0.75, -0.04], [1, 0.26]].map(([a, b]) => {
            const x = M.x + q * a * l;
            return V(x, y + b * l, m.Zc(x, y) + 0.05);
          }),
        ),
        G = new THREE.TubeGeometry(courbe, 30, 0.09, 12),
        P = G.attributes.position;
      // elle s'affine vers la pointe
      for (let i = 0; i < P.count; i++) {
        const u = Math.floor(i / 13) / 30,
          o = courbe.getPointAt(u),
          k = 1.15 - u * 1.05;
        P.setXYZ(i, o.x + (P.getX(i) - o.x) * k, o.y + (P.getY(i) - o.y) * k, o.z + (P.getZ(i) - o.z) * k);
      }
      G.computeVertexNormals();
      m.mesh(G, m.line);
    }
  },
};

// Pose un chapeau. → { g, haut, large, … } : son groupe, jusqu'où il monte au-dessus du sol, et la largeur à cadrer.
export function coiffer(m, id) {
  if (id !== 'casque' && !TETE[id]) return null;
  const { s } = m,
    tige = s.stalks && m.limb.find((l) => l.c.eye === 0.3),
    g = new THREE.Group(),
    dedans = new THREE.Group();
  let anime;
  if (id === 'casque') casque(m, g);
  else {
    g.add(dedans);
    const k = Math.min(0.58, Math.max(tige ? 0.36 : 0.44, s.hat)),
      x = tige ? tige.c.rest.at(-1).x : (s.hatX ?? 0),
      y = s.hatY ?? s.top,
      [rayon, fond] = CREUX[id] ?? [0, 0];
    dedans.scale.setScalar(k);
    g.position.set(x, y - (tige || !fond ? 0 : enfoncer(s, x, y, rayon * k, fond * k)) - 0.02, s.hatZ ?? 0);
    anime = TETE[id](m, dedans);
  }
  g.traverse((o) => (o.castShadow = o.isMesh));
  g.updateMatrixWorld(true);
  const { x: large, y: haut } = new THREE.Box3().setFromObject(g).max;
  (tige && id !== 'casque' ? tige.g : m.head).add(g);
  return { g, y: g.position.y, haut, large: id === 'casque' || id === 'casserole' ? 2.2 * large : 0, anime, libre: id !== 'casque' };
}

export const grimer = (m, id) => VISAGE[id]?.(m);

export function tenirMicro(m) {
  const bras = m.limb.find((l) => l.c.kind === 'arm' && l.c.side === 1),
    p = bras.c.rest.at(-1),
    g = new THREE.Group();
  bras.g = new THREE.Group();
  bras.g.matrixAutoUpdate = false;
  m.root.add(bras.g);
  g.position.set(p.x + 0.1, p.y, 0.14);
  bras.g.add(g);
  m.mesh(new THREE.CylinderGeometry(0.085, 0.055, 0.5, 22), sombre(m), g).position.y = -0.02;
  m.mesh(boule(0.16), vives(m)[0], g).position.y = 0.34;
  return g;
}
