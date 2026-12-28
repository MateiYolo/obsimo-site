// La foule : tous les spectateurs en quelques appels de dessin. Chacun entre et sort en rebondissant.
import * as THREE from 'three';
import { TYPES } from './anatomie.js';
import { ink, mat } from './encres.js';
import { hasard } from './hasard.js';

const PI = Math.PI;
const entrer = (e) => {
  const q = 1 + 2.4 * (e - 1) ** 3 + 1.4 * (e - 1) ** 2,
    w = Math.sin(e * PI * 2) * (1 - e) * 0.3;
  return [Math.sin(e * PI) * 0.8, Math.max(0.05, q - w), Math.max(0.05, q + w)];
};

function encre() {
  const m = mat('#ffffff'),
    base = m.onBeforeCompile,
    uP = { value: new THREE.Color(ink.p) },
    uD = { value: new THREE.Color(ink.d) };
  m.onBeforeCompile = (s) => {
    base(s);
    Object.assign(s.uniforms, { uP, uD });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRole; uniform vec3 uP,uD;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nif(aRole>1.5)vColor.rgb=uD;else if(aRole>.5)vColor.rgb=uP;');
  };
  m.customProgramCacheKey = () => 'riso-foule';
  return m;
}

export class Foule {
  // couleurs : les encres des corps ; libres : places tenues par un joueur, que la foule laisse vides
  constructor(scene, moules, sieges, { couleurs, taille = 0.68, graine = 11, libres = new Set() }) {
    this.taille = taille;
    this.t = 0;
    this.energie = 0;
    this.o = new THREE.Object3D();
    this.pleins = 0;
    const r = hasard(graine),
      par = TYPES.map(() => []),
      col = new THREE.Color();
    let avant = -1;
    this.gens = sieges.map((s, i) => {
      let v;
      do v = Math.floor(r() * TYPES.length);
      while (v === avant);
      avant = v; // jamais deux jumeaux côte à côte
      const g = {
        ...s,
        i,
        v,
        e: 0,
        but: 0,
        saut: 9,
        ph: r() * 6,
        k: 0.93 + r() * 0.14,
        dx: (r() - 0.5) * 0.14,
        c: Math.floor(r() * couleurs.length),
        libre: libres.has(i),
      };
      g.slot = par[v].push(g) - 1;
      return g;
    });
    this.lots = par.map((gens, v) => {
      if (!gens.length) return null;
      const geo = moules[v];
      geo.userData.garder = true;
      const m = new THREE.InstancedMesh(geo, encre(), gens.length);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = true;
      gens.forEach((g, k) => m.setColorAt(k, col.set(couleurs[g.c])));
      scene.add(m);
      return m;
    });
  }
  // Les `n` premières places se remplissent. Renvoie combien de gens viennent d'entrer.
  remplir(n) {
    let neufs = 0;
    for (const g of this.gens) {
      const on = g.i < n && !g.libre ? 1 : 0;
      if (on && !g.but) neufs++;
      g.but = on;
    }
    this.pleins = n;
    return neufs;
  }
  // Une vague qui part d'un point et traverse la salle.
  ola(p, vitesse = 14, force = 1) {
    for (const g of this.gens) {
      g.saut = -Math.hypot(g.x - p.x, (g.y - p.y) * 1.2) / vitesse;
      g.force = force;
    }
  }
  avancer(dt) {
    this.t += dt;
    const { o, t, energie: E } = this;
    for (const g of this.gens) {
      g.e = g.but ? Math.min(1, g.e + dt / 0.55) : Math.max(0, g.e - dt / 0.2);
      g.saut += dt;
      let y = 0,
        l = 1,
        h = 1;
      if (g.e <= 0) l = h = 0;
      else if (g.e < 1) [y, l, h] = g.but ? entrer(g.e) : [0, g.e, g.e];
      const u = g.saut / 0.5;
      if (u > 0 && u < 1) {
        const s = Math.sin(u * PI) * (g.force ?? 1);
        y += s * 0.75;
        h *= 1 + s * 0.12;
        l *= 1 - s * 0.06;
      } else if (u >= 1 && u < 1.6) {
        const s = Math.sin(((u - 1) / 0.6) * PI) * (g.force ?? 1);
        h *= 1 - s * 0.13;
        l *= 1 + s * 0.08;
      }
      const w = t * (1.8 + 7 * E) + g.ph * (1 - 0.6 * E),
        b = Math.sin(w);
      y += Math.max(0, b) * 0.32 * E;
      h *= 1 + Math.sin(w - 0.9) * (0.013 + 0.06 * E);
      l *= 1 - Math.sin(w - 0.9) * (0.007 + 0.03 * E);
      o.position.set(g.x + g.dx, g.y + y, g.z);
      o.rotation.set(0, g.ry, Math.sin(t * 0.8 + g.ph) * (0.018 + 0.05 * E));
      const k = g.k * this.taille;
      o.scale.set(k * l, k * h, k * l);
      o.updateMatrix();
      this.lots[g.v].setMatrixAt(g.slot, o.matrix);
    }
    for (const m of this.lots) if (m) m.instanceMatrix.needsUpdate = true;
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
