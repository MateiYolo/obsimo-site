// La piste de la course : une ligne droite, un virage, une ligne droite, et l'arrivée. On s'y repère avec `s`, la
// distance parcourue le long du milieu de la piste, et `l`, l'écart au milieu (positif vers l'extérieur du virage).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { aplat, ink, mat } from './encres.js';
import { hasard } from './hasard.js';

const PI = Math.PI;
export const COULOIR = 1.75,
  COULOIRS = 6,
  LARG = (COULOIR * COULOIRS) / 2;
const AVANT = 58, // la première ligne droite
  R = 19,
  VIRAGE = PI * R,
  APRES = 54;
export const ARRIVEE = AVANT + VIRAGE + APRES,
  FIN_VIRAGE = AVANT + VIRAGE;

// Le cap est l'angle de la course, vu de dessus : 0 vers +x, puis on tourne à gauche.
export const cap = (s) => (s < AVANT ? 0 : s > FIN_VIRAGE ? PI : (s - AVANT) / R);
export function point(s, l = 0, y = 0, out = new THREE.Vector3()) {
  const c = cap(s),
    r = R + l,
    d = s < AVANT ? s - AVANT : s > FIN_VIRAGE ? s - FIN_VIRAGE : 0;
  return out.set(Math.sin(c) * r + Math.cos(c) * d, y, Math.cos(c) * r - Math.sin(c) * d);
}

function ruban(l0, l1, y, s0, s1) {
  const n = Math.max(2, Math.ceil((s1 - s0) / 1.2)),
    P = [],
    N = [],
    I = [],
    U = [],
    v = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    for (const l of [l0, l1]) {
      point(s, l, y, v);
      P.push(v.x, v.y, v.z);
      N.push(0, 1, 0);
      U.push(i / n, l === l0 ? 0 : 1);
    }
    if (i) {
      const k = i * 2;
      I.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}

function affiche(texte, l, h, fond, encre) {
  const c = document.createElement('canvas'),
    x = c.getContext('2d');
  c.height = 128;
  c.width = Math.round((128 * l) / h);
  x.fillStyle = fond;
  x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = encre;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let t = 84;
  do x.font = `400 ${t}px 'Dela Gothic One', sans-serif`;
  while (x.measureText(texte).width > c.width * 0.9 && (t -= 4) > 20);
  x.fillText(texte, c.width / 2, 68);
  const m = new THREE.CanvasTexture(c);
  m.colorSpace = THREE.SRGBColorSpace;
  m.anisotropy = 4;
  return m;
}

export function creerPiste(scene, artiste) {
  const { bg, a, b, d, p, ombre } = ink,
    G0 = -26,
    G1 = ARRIVEE + 34,
    textures = [];
  const poser = (g, m, recoit = true, ombre_ = false) => {
    const o = new THREE.Mesh(g, m);
    o.receiveShadow = recoit;
    o.castShadow = ombre_;
    scene.add(o);
    return o;
  };
  scene.background = new THREE.Color(bg);
  const terre = `#${new THREE.Color(bg).lerp(new THREE.Color(ombre), 0.34).getHexString()}`,
    M = { terre: mat(terre), p: mat(p), d: mat(d), a: mat(a), b: mat(b) };
  poser(new THREE.PlaneGeometry(700, 700).rotateX(-PI / 2).translate(0, -0.12, 0), M.b);
  poser(ruban(-LARG - 1.1, LARG + 2.6, -0.06, G0, G1), M.d);
  poser(ruban(-LARG, LARG, 0, G0, G1), M.terre);
  const lignes = [ruban(-LARG, LARG, 0.02, 1.1, 1.45)],
    reperes = [],
    cases = [[], []];
  for (let i = 0; i <= COULOIRS; i++) {
    const l = -LARG + i * COULOIR;
    lignes.push(ruban(l - 0.07, l + 0.07, 0.015, G0, G1));
  }
  // Les repères jaunes du virage, comme sur une vraie piste : ils donnent la vitesse.
  for (let s = 14; s < ARRIVEE - 6; s += 9)
    for (let i = 0; i < COULOIRS; i++) {
      const l = -LARG + i * COULOIR,
        q = s + i * 1.3;
      reperes.push(ruban(l + 0.1, l + COULOIR * 0.62, 0.012, q, q + 0.16));
    }
  // Le damier d'arrivée
  for (let i = 0; i < 2; i++)
    for (let k = 0; k < 12; k++) cases[(i + k) % 2].push(ruban(-LARG + (k * LARG) / 6, -LARG + ((k + 1) * LARG) / 6, 0.02, ARRIVEE + i * 0.8, ARRIVEE + (i + 1) * 0.8));
  poser(mergeGeometries([...lignes, ...cases[0]]), M.p);
  poser(mergeGeometries(cases[1]), M.d);
  poser(mergeGeometries(reperes), M.a);

  // Les panneaux autour de la piste, au nom de l'artiste.
  const textes = [artiste, 'Pile Poil'].map((t, i) => {
    const m = affiche(t, 7, 1.25, i ? d : p, i ? p : d);
    textures.push(m);
    return mat('#ffffff', { map: m });
  });
  const caisse = new THREE.PlaneGeometry(7, 1.25).translate(0, 0.62, 0);
  let k = 0;
  for (let s = -18; s < G1 - 4; s += 7.6) {
    const o = poser(caisse, textes[k++ % 2], false, true);
    point(s, LARG + 3, -0.1, o.position);
    o.rotation.y = cap(s) + PI; // tournés vers la piste
  }
  // Autour, des buissons ronds : ils meublent le fond et donnent la vitesse.
  const h = hasard(7),
    boules = [M.terre, M.a, M.p].map((m) => {
      const o = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 18), m, 34);
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      scene.add(o);
      return o;
    }),
    T0 = new THREE.Matrix4(),
    P0 = new THREE.Vector3();
  for (let i = 0; i < 102; i++) {
    const dehors = i % 3 !== 0,
      s = G0 + ((G1 - G0) * i) / 102 + h() * 3,
      l = dehors ? LARG + 5.5 + h() * 11 : -LARG - 3.2 - h() * (cap(s) > 0 && cap(s) < PI ? 5 : 8),
      q = (dehors ? 1.1 : 0.6) + h() * (dehors ? 1.3 : 0.6);
    point(s, l, -0.12, P0);
    boules[Math.floor(i / 3 + i) % 3].setMatrixAt(Math.floor(i / 3), T0.makeScale(q, q * (0.9 + h() * 0.3), q).setPosition(P0));
  }

  // Le portique d'arrivée, lisible par ceux qui regardent les coureurs arriver.
  const arche = new THREE.Group();
  point(ARRIVEE, 0, 0, arche.position);
  arche.rotation.y = -PI / 2; // face à la caméra, qui attend derrière la ligne
  const L = LARG + 0.9;
  const pose = (g, m, x, y, z = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    arche.add(o);
    return o;
  };
  for (const c of [-1, 1]) {
    pose(new THREE.CylinderGeometry(0.24, 0.24, 6.4, 16), M.d, c * L, 3.2);
    pose(new THREE.SphereGeometry(0.46, 20, 14), M.a, c * L, 6.75);
  }
  pose(new THREE.BoxGeometry(L * 2, 1.7, 0.3), M.d, 0, 5.5);
  const mot = affiche('Arrivée', L * 2 - 0.3, 1.4, p, d);
  textures.push(mot);
  for (const c of [-1, 1]) pose(new THREE.PlaneGeometry(L * 2 - 0.3, 1.4), aplat('#ffffff', { map: mot }), 0, 5.5, c * 0.17).rotation.y = c < 0 ? PI : 0;
  scene.add(arche);

  // Le soleil de l'affiche reste à l'horizon, au fond de l'image, où que regarde la caméra.
  const soleil = new THREE.Mesh(new THREE.CircleGeometry(1, 80), aplat(a, { depthWrite: false }));
  soleil.renderOrder = -1;
  scene.add(soleil);

  const jour = new THREE.DirectionalLight('#fff', PI),
    C = 17;
  jour.castShadow = true;
  jour.shadow.mapSize.set(1280, 1280);
  jour.shadow.normalBias = 0.04;
  jour.shadow.radius = 1;
  Object.assign(jour.shadow.camera, { left: -C, right: C, top: C, bottom: -C, near: 1, far: 90 });
  scene.add(jour, jour.target);
  const pas = (2 * C) / 1280,
    X = new THREE.Vector3(),
    Y = new THREE.Vector3(),
    Z = new THREE.Vector3(),
    T = new THREE.Vector3();
  return {
    soleil,
    // La lumière suit la course. Elle avance d'un point d'ombre entier à la fois, sinon les bords scintillent.
    eclairer(c, az) {
      Z.set(Math.sin(az), 1.02, Math.cos(az)).normalize();
      X.set(0, 1, 0).cross(Z).normalize();
      Y.copy(Z).cross(X);
      T.set(0, 0, 0)
        .addScaledVector(X, Math.round(c.dot(X) / pas) * pas)
        .addScaledVector(Y, Math.round(c.dot(Y) / pas) * pas)
        .addScaledVector(Z, c.dot(Z));
      jour.target.position.copy(T);
      jour.position.copy(T).addScaledVector(Z, 45);
      jour.target.updateMatrixWorld();
    },
    detruire: () => textures.forEach((t) => t.dispose()),
  };
}

// Le ruban de l'arrivée : une chaîne de points, tenue aux deux bouts jusqu'à ce que quelqu'un passe.
export class Ruban {
  constructor(scene) {
    this.n = 27;
    this.p = [...Array(this.n)].map((_, i) => {
      const q = point(ARRIVEE + 0.2, -LARG - 0.6 + ((LARG * 2 + 1.2) * i) / (this.n - 1), 1.35);
      return { q, o: q.clone() };
    });
    this.L = (this.p[0].q.distanceTo(this.p[1].q)) * 1.01;
    const g = (this.g = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n * 6).map((_, i) => (i % 3 === 0 ? -0.9 : i % 3 === 1 ? 0.4 : 0.1)), 3));
    g.setIndex([...Array(this.n - 1)].flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]));
    this.m = new THREE.Mesh(g, aplat(ink.p));
    this.m.castShadow = true;
    this.m.frustumCulled = false;
    scene.add(this.m);
    this.tenu = true;
    this.t = 0;
    this.dessiner();
  }
  // La course finit vers les x négatifs : `x` est l'avant du premier, `z` son couloir.
  avancer(dt, premiers) {
    if (!this.tenu && (this.t += dt) > 5) return (this.m.visible = false);
    const h = Math.min(dt, 0.03),
      { p, n } = this;
    p.forEach(({ q, o }, i) => {
      const fixe = this.tenu && (i === 0 || i === n - 1);
      if (fixe) return;
      const dx = q.x - o.x,
        dy = q.y - o.y,
        dz = q.z - o.z;
      o.copy(q);
      q.x += dx * 0.975;
      q.y += dy * 0.975 - (this.tenu ? 1 : 9) * h * h;
      q.z += dz * 0.975;
      if (q.y < 0.05) {
        q.y = 0.05;
        o.x = q.x;
        o.z = q.z;
      }
      for (const c of premiers) if (Math.abs(q.z - c.z) < 0.75 && q.x > c.x && q.x < c.x + 2 && q.y < 2.4 && q.y > 0.4) q.x = c.x;
    });
    for (let k = 0; k < 10; k++)
      for (let i = 1; i < n; i++) {
        const a = p[i - 1].q,
          b = p[i].q,
          d = b.distanceTo(a) || 1,
          e = ((d - this.L) / d) * 0.5,
          fa = this.tenu && i === 1,
          fb = this.tenu && i === n - 1;
        if (d < this.L) continue;
        const x = (b.x - a.x) * e,
          y = (b.y - a.y) * e,
          z = (b.z - a.z) * e;
        if (!fa) a.set(a.x + x, a.y + y, a.z + z);
        if (!fb) b.set(b.x - x, b.y - y, b.z - z);
      }
    this.dessiner();
  }
  rompre() {
    this.tenu = false;
  }
  dessiner() {
    const A = this.g.attributes.position;
    this.p.forEach(({ q }, i) => {
      A.setXYZ(i * 2, q.x, q.y + 0.17, q.z);
      A.setXYZ(i * 2 + 1, q.x, q.y - 0.17, q.z);
    });
    A.needsUpdate = true;
  }
}
