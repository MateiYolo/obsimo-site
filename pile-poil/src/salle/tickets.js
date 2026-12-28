// Le remplissage de la salle : un ticket par place, d'une seule encre. Les monstres restent réservés aux joueurs.
import * as THREE from 'three';
import { ink, mat } from './encres.js';
import { hasard } from './hasard.js';

const PI = Math.PI,
  L = 1.42,
  H = 0.92,
  SOUCHE = 0.34; // où se détache le talon, depuis le milieu

// Un ticket debout, encoché en haut et en bas là où se détache le talon. `trait` le déborde d'autant, pour le cerner.
function silhouette(trait = 0) {
  const s = new THREE.Shape(),
    x = L / 2 + trait,
    h = H + trait,
    r = 0.11 - trait;
  s.moveTo(-x, -trait);
  s.lineTo(SOUCHE - r, -trait);
  if (r > 0) s.absarc(SOUCHE, 0, r, PI, 0, true);
  s.lineTo(x, -trait);
  s.lineTo(x, h);
  s.lineTo(SOUCHE + r, h);
  if (r > 0) s.absarc(SOUCHE, H, r, 0, PI, true);
  s.lineTo(-x, h);
  return s;
}
function decoupe() {
  const s = silhouette();
  return new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.045);
}
// Ce qui est imprimé dessus : les pointillés du talon, rien d'autre. Vu en nombre, tout détail devient du bruit.
function impression() {
  const formes = [0.24, 0.46, 0.68].map((y) => {
    const s = new THREE.Shape();
    s.moveTo(SOUCHE - 0.03, y - 0.065);
    s.lineTo(SOUCHE + 0.03, y - 0.065);
    s.lineTo(SOUCHE + 0.03, y + 0.065);
    s.lineTo(SOUCHE - 0.03, y + 0.065);
    return s;
  });
  return new THREE.ShapeGeometry(formes).translate(0, 0, 0.052);
}
// Le trait d'encre autour : quelle que soit la couleur derrière (soleil, rayons, monstre), le ticket s'en détache.
function cerne() {
  return new THREE.ShapeGeometry(silhouette(0.06));
}

export class Tickets {
  // couleur, encre : le papier et ce qui est imprimé dessus ; libres : places tenues par un joueur, laissées vides ;
  // cerner : un trait d'encre autour de chaque ticket
  constructor(scene, sieges, { couleur, encre, taille = 1, libres = new Set(), cerner = false }) {
    this.taille = taille;
    this.t = 0;
    this.energie = 0;
    this.o = new THREE.Object3D();
    const r = hasard(11);
    this.liste = sieges.map((s, i) => ({ ...s, i, e: 0, but: 0, saut: 9, penche: (r() - 0.5) * 0.09, libre: libres.has(i) }));
    const lot = (geo, c, ombre) => {
      const m = new THREE.InstancedMesh(geo, mat(c), sieges.length);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = ombre;
      m.receiveShadow = true;
      scene.add(m);
      return m;
    };
    this.lots = [lot(decoupe(), couleur, true), lot(impression(), encre, false)];
    if (cerner) this.lots.push(lot(cerne(), encre, false));
  }
  // Les `n` premières places sont vendues.
  remplir(n) {
    for (const g of this.liste) g.but = g.i < n && !g.libre ? 1 : 0;
  }
  // Une vague qui part d'un point et traverse la salle.
  ola(p, vitesse = 14, force = 1) {
    for (const g of this.liste) {
      g.saut = -Math.hypot(g.x - p.x, (g.y - p.y) * 1.2) / vitesse;
      g.force = force;
    }
  }
  avancer(dt) {
    this.t += dt;
    const { o, t, energie: E } = this;
    for (const g of this.liste) {
      g.e = g.but ? Math.min(1, g.e + dt / 0.42) : Math.max(0, g.e - dt / 0.16);
      g.saut += dt;
      // Couché sur son siège, il se relève d'un coup et dépasse un peu avant de se caler.
      const q = g.e - 1,
        leve = g.but ? 1 + 2.7 * q ** 3 + 1.7 * q ** 2 : g.e;
      let y = 0,
        tour = 0;
      const u = g.saut / 0.55;
      if (u > 0 && u < 1) {
        y = Math.sin(u * PI) * 0.7 * g.force;
        tour = u * u * (3 - 2 * u) * PI * 2; // une pirouette au sommet de la vague
      }
      // Salle en fête : les rangs se balancent ensemble.
      const b = Math.sin(t * 7 + g.x * 0.5 + g.rang * 0.9);
      y += Math.max(0, b) * 0.2 * E;
      o.position.set(g.x, g.y + 0.04 + y, g.z);
      o.rotation.set((leve - 1) * PI * 0.5, g.ry + tour, g.penche + b * 0.09 * E);
      o.scale.setScalar(g.e <= 0 ? 0 : this.taille * Math.min(1, 0.4 + g.e * 1.6));
      o.updateMatrix();
      for (const m of this.lots) m.setMatrixAt(g.i, o.matrix);
    }
    for (const m of this.lots) m.instanceMatrix.needsUpdate = true;
  }
}

// Confettis en papier découpé, aux encres du concert.
export class Confettis {
  constructor(scene, n = 170) {
    this.n = n;
    this.vie = [];
    this.o = new THREE.Object3D();
    const m = (this.m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.28, 0.17), mat('#ffffff'), n));
    m.frustumCulled = false;
    m.castShadow = false;
    const c = new THREE.Color(),
      e = [ink.a, ink.b, ink.p, ink.d];
    for (let i = 0; i < n; i++) {
      m.setColorAt(i, c.set(e[i % 4]));
      m.setMatrixAt(i, this.o.matrix.makeScale(0, 0, 0));
    }
    m.visible = false;
    scene.add(m);
  }
  tirer(p, { large = 5, force = 9, n = this.n } = {}) {
    this.m.visible = true;
    const R = Math.random;
    this.vie = [...Array(n)].map(() => {
      const a = R() * 2 * PI,
        f = 0.35 + R() * 0.65;
      return {
        x: p.x + (R() - 0.5) * large,
        y: p.y,
        z: p.z + (R() - 0.5) * 1.5,
        vx: Math.sin(a) * f * force * 0.5,
        vy: force * (0.55 + R() * 0.75),
        vz: Math.cos(a) * f * 2.5,
        rx: R() * 6,
        rz: R() * 6,
        w: 4 + R() * 9,
        t: -R() * 0.12,
        d: 2.6 + R() * 1.4,
      };
    });
  }
  avancer(dt) {
    if (!this.m.visible) return;
    const { o, m } = this;
    let reste = 0;
    this.vie.forEach((c, i) => {
      c.t += dt;
      if (c.t > 0) {
        const f = Math.exp(-dt * 1.7);
        c.vx *= f;
        c.vz *= f;
        c.vy = c.vy * f - 7.5 * dt;
        c.x += (c.vx + Math.sin(c.t * 3 + c.rx) * 0.6) * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
      }
      const s = c.t < 0 ? 0 : Math.min(1, c.t * 12, (c.d - c.t) * 3);
      if (s > 0) reste++;
      o.position.set(c.x, c.y, c.z);
      o.rotation.set(c.rx + c.t * c.w, 0.4, c.rz + c.t * c.w * 0.4);
      o.scale.setScalar(Math.max(0, s));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    if (!reste && this.vie.every((c) => c.t > 0)) m.visible = false;
  }
}
