// Les monstres : un corps d'un seul tenant, un squelette mou, un regard et des humeurs.
import * as THREE from 'three';
import { TYPES } from './anatomie.js';
import { ink, mat } from './encres.js';
import { hasard } from './hasard.js';
import { moule } from './moules.js';
import { field, lathe, spineW } from './pate.js';

const PI = Math.PI,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  mix = (a, b, t) => a + (b - a) * t;

export const OPTS = {
  type: TYPES,
  couleur: [1, 2, 3, 4, 5, 6],
  motif: ['Uni', 'Ventre', 'Taches', 'Rayures'],
  yeux: ['Ronds', 'Endormis', 'Méfiants', 'Étonnés', 'Dilatés'],
  bouche: ['Sourire', 'Blasé', 'Rire', 'Crocs', 'Langue'],
  pose: ['Tranquille', 'Coucou', 'Danse', 'Bras en l’air', 'Au micro'],
  acc: ['Rien', 'Lunettes', 'Casque', 'Bob', 'Couronne'],
};
// Humeur réservée au jeu : il tient quelque chose devant lui, à deux mains.
export const TIENT = 5;

export const pairs = () => {
  const { a, b, d, p, bg } = ink;
  return [
    [a, d],
    [b, d],
    [p, bg],
    [d, a],
    [bg, p],
    [b, a],
  ];
};

// Peau sérigraphiée : motifs dessinés à même la peau, ondulation de gelée, poils qui traînent.
function skin(c1, c2, kind, u, s, isFur) {
  const m = mat(c1),
    base = m.onBeforeCompile,
    F = s.face,
    big = s.mouth.big,
    [vy, vx, vr, bas] = s.ventre ?? [s.mouth.y - (big ? 0.74 : 0.6), 0.52, big ? 0.5 : 0.48, 0.44];
  m.onBeforeCompile = (sh) => {
    base(sh);
    Object.assign(sh.uniforms, u, { uC2: { value: new THREE.Color(c2) } });
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vR;uniform float uT,uJel;uniform vec3 uDrag;${isFur ? 'attribute float aTip;' : ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vR=position;
      ${
        isFur
          ? 'transformed+=uDrag*aTip+vec3(sin(uT*2.1+position.y*3.+position.x*2.),0.,cos(uT*1.7+position.x*3.))*.015*aTip;'
          : `
      float fm=smoothstep(.1,.45,position.z)*smoothstep(${s.L[1].toFixed(2)},${s.L[2].toFixed(2)},position.y);
      float w=sin(position.y*5.-uT*9.)*sin(position.x*4.+uT*7.)*uJel*.04;
      ${s.puff ? 'w+=sin(uT*1.6+position.x*3.+position.y*4.)*.022;' : ''}
      transformed+=objectNormal*w*(1.-fm);
      ${s.hem ? 'float hm=1.-smoothstep(.1,1.1,position.y);transformed.xz+=vec2(sin(uT*2.6+position.z*3.+position.y*2.),cos(uT*2.2+position.x*3.))*.09*hm;transformed.y+=sin(uT*3.+atan(position.x,position.z)*3.)*.06*hm;transformed+=uDrag*hm*.9;' : ''}`
      }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vR;uniform vec3 uC2;
      vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
      float spots(vec2 p){vec2 i=floor(p),f=fract(p);float d=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),o=h2(i+g);float r=.16+.2*fract(o.x*7.3+o.y*3.1);d=min(d,length((g+.25+.5*o-f)*vec2(1.,.9))-r);}return d;}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      { float q=9.; vec3 r=vR; float wv=sin(r.x*6.+r.y*3.)*.03+sin(r.y*9.-r.x*4.)*.018;
        ${kind === 1 ? `q=length(vec2(r.x/${vx.toFixed(2)},(r.y-${vy.toFixed(2)})/${vr.toFixed(2)}))-1.+wv*2.; q=max(q,${bas.toFixed(2)}-r.y+wv); if(r.z<.1)q=9.;` : ''}
        ${kind === 2 ? `q=spots(vec2(atan(r.x,r.z+.0001)*1.9+3.,r.y*2.3)+vec2(.2,.6))+wv; if(abs(r.x)>1.)q=spots(r.xy*3.6)+wv;` : ''}
        ${kind === 3 ? `q=abs(fract((r.y+(abs(r.x)>1.?r.x*1.6:0.)+wv*2.)*2.1)-.5)-.2-sin(r.x*3.+r.y*7.)*.04;` : ''}
        ${F && !isFur ? `q=min(q,max(length(vec2((r.x-${F.x.toFixed(2)})/${(F.rx + 0.1).toFixed(2)},(r.y-${F.y.toFixed(2)})/${(F.ry + 0.08).toFixed(2)}))-1.,.1-r.z));` : ''}
        float e=fwidth(q)+.0001; diffuseColor.rgb=mix(uC2,diffuseColor.rgb,smoothstep(-e,e,q)); }`,
      );
  };
  m.customProgramCacheKey = () => ['mon', kind, !!isFur, s.top, s.L, s.mouth.y].join();
  return m;
}
const spring = (o, k, to, f, z, dt) => {
  const w = 2 * PI * f;
  o['v' + k] = (o['v' + k] ?? 0) + ((to - o[k]) * w * w - 2 * z * w * (o['v' + k] ?? 0)) * dt;
  o[k] += o['v' + k] * dt;
};
const springV = (o, to, f, z, dt) => {
  for (const k of ['x', 'y', 'z']) spring(o, k, to[k], f, z, dt);
};
const v3 = (p) => ({ x: p.x, y: p.y, z: p.z });

export class Monster {
  constructor(cfg, seed = 1) {
    this.cfg = { ...cfg };
    this.r = hasard(seed * 977 + 13);
    const m = (this.m = moule(cfg.type)),
      s = (this.s = m.s);
    this.root = new THREE.Group();
    this.root.userData.monster = this;
    const [c1, c2] = pairs()[cfg.couleur];
    this.c1 = c1;
    this.c2 = c2;
    const d = ink.d,
      p = ink.p,
      faceC = s.face ? c2 : cfg.motif === 1 && s.mouth.y < s.L[1] + 0.1 ? c1 : c1;
    this.line = faceC === d ? p : d;
    this.lid = s.face ? c2 : c1;
    this.u = { uT: { value: 0 }, uJel: { value: 0 }, uDrag: { value: V() } };
    this.bones = [...Array(m.bones)].map(() => new THREE.Bone());
    this.sk = new THREE.Skeleton(
      this.bones,
      this.bones.map(() => new THREE.Matrix4()),
    );
    const mk = (g, mt) => {
      const o = new THREE.SkinnedMesh(g, mt);
      o.bindMode = 'detached';
      o.bind(this.sk, new THREE.Matrix4());
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true;
      this.root.add(o);
      return o;
    };
    this.skin = mk(m.g, skin(c1, c2, s.fur ? 0 : cfg.motif, this.u, s));
    if (m.fur) this.hair = mk(m.fur, skin(c1, c2, cfg.motif, this.u, s, true));
    this.head = new THREE.Group();
    this.head.matrixAutoUpdate = false;
    this.root.add(this.head);
    this.body = { st: 1, lx: 0, lz: 0, tw: 0, hx: 0, hz: 0 };
    this.mood = cfg.pose;
    this.moral = 0; // 0 en forme, 1 complètement dégonflé
    this.appui = 0; // 1 : un doigt l'écrase
    this.port = 0; // au-dessus de 0, il se tient plus droit
    this.tape = 0; // 1 : il tape du pied
    this.mine = null; // { open, smile, w } prend le pas sur sa bouche habituelle
    this.y = 0;
    this.vy = 0;
    this.look = { x: 0, y: 0 };
    this.lookTo = { x: 0, y: 0 };
    this.t = this.r() * 20;
    this.phase = this.r() * 6;
    this.nextLook = 0;
    this.nextAct = 3 + this.r() * 5;
    this.blinkAt = 1 + this.r() * 3;
    this.mouthS = { open: 0, smile: 0.5, w: 1 };
    this.wow = 0;
    this.act = null;
    this.drag = V();
    this.limb = m.chains.map((c) => ({ c, tip: v3(c.rest.at(-1)), mid: v3(c.rest[c.n >> 1]) }));
    this.eyes = [];
    this.face();
    this.wear();
    for (let i = 0; i < 50; i++) this.step(0.033);
  }
  mesh(g, c, parent = this.head) {
    const m = new THREE.Mesh(g, mat(c));
    m.castShadow = parent === this.acc || parent === this.cone; // le corps suffit pour l'ombre du visage
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  face() {
    const { s, m, cfg } = this;
    const lids = cfg.yeux,
      pr = [0.52, 0.5, 0.42, 0.36, 0.7][lids];
    const eye = (x, y, z, r, parent) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      this.mesh(new THREE.SphereGeometry(r, 26, 18), ink.p, g);
      const pu = new THREE.Group();
      g.add(pu);
      this.mesh(new THREE.SphereGeometry(r * 1.02, 26, 6, 0, 2 * PI, 0, pr).rotateX(PI / 2), ink.d, pu);
      const hi = this.mesh(new THREE.SphereGeometry(r * 1.045, 12, 3, 0, 2 * PI, 0, pr * 0.3).rotateX(PI / 2), ink.p, pu);
      hi.rotation.set(-pr * 0.42, pr * 0.42, 0);
      const up = this.mesh(new THREE.SphereGeometry(r * 1.09, 26, 9, 0, 2 * PI, 0, PI / 2), this.lid, g),
        lo = this.mesh(new THREE.SphereGeometry(r * 1.07, 26, 9, 0, 2 * PI, 0, PI / 2).rotateX(PI), this.lid, g);
      const e = { g, pu, up, lo, r, side: Math.sign(x) || 0, ph: this.eyes.length * 0.06, blink: 0 };
      this.eyes.push(e);
      return e;
    };
    for (const [x, y, r] of s.eyes) eye(x, y, m.Z(x, y) - r * 0.3, r, this.head);
    this.limb
      .filter((l) => l.c.eye)
      .forEach((l) => {
        const g = (l.g = new THREE.Group());
        g.matrixAutoUpdate = false;
        this.root.add(g);
        const p = l.c.rest.at(-1);
        eye(p.x, p.y, 0.06, l.c.eye, g);
      });
    // Joues
    const M = s.mouth;
    this.Zc = (x, y) => m.Z(x, y);
    if (!M.big)
      for (const q of [-1, 1]) {
        const x = M.x + q * (M.w + 0.19),
          y = M.y + 0.13,
          o = this.mesh(new THREE.SphereGeometry(1, 24, 14), this.c1 === ink.b ? ink.a : ink.b);
        o.position.set(x, y, m.Z(x, y));
        o.lookAt(V(x * 4, y + 0.1, 5));
        o.scale.set(0.095, 0.065, 0.025);
      }
    // Bouche : une membrane redessinée à chaque image
    const N = (this.N = 30),
      K = (this.K = 7),
      pt = (n) => {
        const g = new THREE.BufferGeometry(),
          id = [];
        for (let i = 0; i < N; i++)
          for (let j = 0; j < K; j++) {
            const a = i * (K + 1) + j;
            id.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1);
          }
        g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((N + 1) * (K + 1) * 3), 3));
        g.setAttribute(
          'normal',
          new THREE.Float32BufferAttribute(
            [...Array((N + 1) * (K + 1))].flatMap(() => [-0.2, 0.3, 0.93]),
            3,
          ),
        );
        g.setIndex(id);
        return g;
      };
    this.lips = this.mesh(pt(), this.line);
    this.tongue = this.mesh(pt(), this.line === ink.d ? (this.c1 === ink.b ? ink.a : ink.b) : ink.a);
    this.teeth = [];
    const big = M.big,
      n = big ? 9 : 2,
      crocs = cfg.bouche === 3;
    for (let i = 0; i < (big || crocs || cfg.bouche === 2 ? n : 0); i++) {
      const u = big ? ((i + 0.5) / n) * 1.7 - 0.85 : i ? 0.5 : -0.5,
        h = big ? 0.17 + (i % 3) * 0.035 : crocs ? 0.15 : 0.09,
        t = this.mesh(
          new THREE.ConeGeometry(big ? 0.085 : 0.06, h, 20).rotateX(PI).translate(0, -h / 2, 0),
          this.line === ink.d ? ink.p : ink.d,
        );
      t.scale.z = 0.45;
      this.teeth.push({ t, u, h, low: false });
    }
    if (big)
      for (const u of [-0.55, 0.1, 0.6]) {
        const t = this.mesh(new THREE.ConeGeometry(0.075, 0.15, 20).translate(0, 0.07, 0), ink.p);
        t.scale.z = 0.45;
        this.teeth.push({ t, u, low: true });
      }
    if (s.horns) {
      const [x, y, sc] = s.horns;
      for (const q of [-1, 1]) {
        const g = new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([V(0, -0.1, 0), V(q * 0.2, 0.16, 0), V(q * 0.2, 0.5, 0.04)]),
            26,
            0.13,
            20,
          ),
          P = g.attributes.position,
          cu = g.parameters.path;
        for (let i = 0; i < P.count; i++) {
          const u = Math.floor(i / 21) / 26,
            o = cu.getPointAt(u),
            k = 1 - u * 0.92;
          P.setXYZ(i, o.x + (P.getX(i) - o.x) * k, o.y + (P.getY(i) - o.y) * k, o.z + (P.getZ(i) - o.z) * k);
        }
        g.computeVertexNormals();
        const h = this.mesh(g, this.c1 === ink.p ? ink.a : ink.p);
        h.position.set(q * x + (s.eyes[0][0] < 0 ? -0.03 : 0), y, 0);
        h.scale.setScalar(sc * (q < 0 ? 1 : 0.85));
      }
    }
  }
  wear() {
    const { s, cfg } = this,
      a = cfg.acc,
      col = [ink.a, ink.b, ink.bg].find((c) => c !== this.c1 && c !== this.c2),
      g = (this.acc = new THREE.Group()),
      stalk = s.stalks && this.limb.find((l) => l.c.eye === 0.3),
      host = stalk && a > 2 ? stalk.g : this.head;
    host.add(g);
    const top = s.hatY ?? s.top,
      R = s.hat,
      glass = this.lid === ink.d ? ink.p : ink.d;
    if (a === 1)
      this.eyes.forEach((e) => {
        const t = this.mesh(new THREE.TorusGeometry(e.r * 1.22, e.r * 0.17, 14, 44), glass, e.g);
        t.position.z = e.r * 0.62;
      });
    if (a === 1 && s.eyes.length === 2) {
      const [A, B] = this.eyes.map((e) => e.g.position.clone().add(V(0, 0, e.r * 0.66))),
        dir = B.clone().sub(A).normalize();
      A.addScaledVector(dir, this.eyes[0].r * 1.22);
      B.addScaledVector(dir, -this.eyes[1].r * 1.22);
      if (B.x > A.x + 0.01)
        this.mesh(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
              A,
              A.clone()
                .lerp(B, 0.5)
                .add(V(0, 0.04, 0.03)),
              B,
            ]),
            10,
            0.035,
            10,
          ),
          glass,
        );
    }
    if (a === 2) {
      const y = s.casque ? s.casque : s.stalks ? 1.05 : s.mouth.big ? 1.35 : (s.eyes[0]?.[1] ?? 1) - 0.1,
        f = field(s.body);
      let x = 2;
      for (let i = 0; i < 40; i++) x -= f(x, y, 0) * 0.9;
      const hw = x + (s.fur ? 0.16 : 0),
        h = (s.stalks ? 1.62 : s.mouth.big ? 2.05 : s.top) - y + (s.fur ? 0.16 : 0.06);
      const b = this.mesh(new THREE.TorusGeometry(1, 0.065, 14, 60, PI), ink.d === this.c1 ? ink.p : ink.d, g);
      b.position.set(0, y, -0.04);
      b.scale.set(hw * 1.06, h, 1.2);
      for (const q of [-1, 1]) {
        const c = this.mesh(new THREE.SphereGeometry(1, 30, 20), col, g);
        c.position.set(q * (hw + 0.07), y, -0.04);
        c.scale.set(0.15, 0.27, 0.27);
      }
    }
    if (a === 3) {
      const h = this.mesh(
        lathe(
          [
            [0.98, 0.16],
            [1.34, -0.06],
            [1.42, -0.05],
            [1.4, 0],
            [1, 0.26],
            [0.93, 0.4],
            [0.84, 0.8],
            [0.74, 0.93],
            [0.45, 0.99],
            [0, 1],
          ],
          56,
          6,
        ),
        col,
        g,
      );
      h.scale.set(R, 0.46, R);
      h.position.y = -0.14;
    }
    if (a === 4) {
      const n = 6,
        r = R * 0.78,
        G = new THREE.CylinderGeometry(r * 1.2, r, 0.36, 108, 1, true),
        P = G.attributes.position;
      for (let i = 0; i < P.count; i++)
        if (P.getY(i) > 0) {
          const q = (Math.atan2(P.getX(i), P.getZ(i)) / (2 * PI)) * n;
          P.setY(i, 0.32 * Math.abs((((q % 1) + 1) % 1) - 0.5) * 2);
        }
      G.computeVertexNormals();
      const c = this.mesh(G, this.c1 === ink.a ? ink.p : ink.a, g);
      c.position.y = 0.1;
      for (let i = 0; i < n; i++) {
        const q = (i / n) * 2 * PI;
        this.mesh(new THREE.SphereGeometry(0.05, 14, 10), this.c1 === ink.a ? ink.p : ink.a, g).position.set(
          Math.sin(q) * r * 1.2,
          0.44,
          Math.cos(q) * r * 1.2,
        );
      }
    }
    if (a > 2)
      g.position.set(stalk ? stalk.c.rest.at(-1).x : s.hatX ?? 0, top - 0.02, 0);
    this.accS = { r: 0, y: 0 };
    if (cfg.pose === 4) {
      const h = this.limb.find((l) => l.c.kind === 'arm' && l.c.side === 1);
      h.g = new THREE.Group();
      h.g.matrixAutoUpdate = false;
      this.root.add(h.g);
      const p = h.c.rest.at(-1),
        G = new THREE.Group();
      G.position.set(p.x + 0.1, p.y, 0.14);
      h.g.add(G);
      this.mic = G;
      this.mesh(new THREE.CylinderGeometry(0.085, 0.055, 0.5, 22), this.c1 === ink.d ? ink.p : ink.d, G).position.y = -0.02;
      this.mesh(new THREE.SphereGeometry(0.16, 28, 20), col, G).position.y = 0.34;
    }
  }
  // L'accessoire de la honte : un cône de chantier, qui remplace le chapeau s'il y en a un.
  coiffer() {
    const { s } = this,
      R = s.hat * 1.15,
      g = (this.cone = new THREE.Group()),
      stalk = s.stalks && this.limb.find((l) => l.c.eye === 0.3),
      vif = [ink.a, ink.b].find((c) => c !== this.c1) ?? ink.a;
    if (this.cfg.acc > 2) this.acc.visible = false;
    (stalk ? stalk.g : this.head).add(g);
    const tranche = (y0, y1, c) => {
      const r = (y) => R * (0.86 - 0.66 * y);
      const m = this.mesh(new THREE.CylinderGeometry(r(y1), r(y0), (y1 - y0) * 1.5, 40), c, g);
      m.position.y = ((y0 + y1) / 2) * 1.5 + 0.08;
    };
    tranche(0, 0.3, vif);
    tranche(0.3, 0.5, ink.p);
    tranche(0.5, 0.72, vif);
    tranche(0.72, 0.86, ink.p);
    tranche(0.86, 1, vif);
    this.mesh(new THREE.BoxGeometry(R * 2.3, 0.12, R * 2.3), vif, g).position.y = 0.04;
    g.position.set(stalk ? stalk.c.rest.at(-1).x : s.hatX ?? 0, (s.hatY ?? s.top) - 0.05, 0);
    g.rotation.set(0.06, 0.5, -0.12);
    g.userData.y = g.position.y;
    return g;
  }
  poke(x = 0) {
    this.body.vst = (this.body.vst ?? 0) - 2.6;
    this.body.vlx = (this.body.vlx ?? 0) - clamp(x, -1, 1) * 3.2;
    this.body.vtw = (this.body.vtw ?? 0) - clamp(x, -1, 1) * 1.6;
    this.u.uJel.value = 0.7;
    this.wow = 1;
    this.act = null;
  }
  jump(p = 1) {
    if (this.y > 0 || this.anti) return;
    this.anti = 0.16;
    this.pow = p;
  }
  pointAt(p, out) {
    const w = spineW(p.y, this.s.L);
    out.set(0, 0, 0);
    for (let i = 0; i < 3; i++) if (w[i]) out.addScaledVector(S1.copy(p).applyMatrix4(this.bones[i].matrixWorld), w[i]);
    return out;
  }
  step(dt0) {
    const n = Math.ceil(dt0 / 0.009);
    for (let i = 0; i < n; i++) this.phys(dt0 / n);
    this.pose(dt0);
  }
  phys(dt) {
    const t = (this.t += dt),
      b = this.body,
      s = this.s,
      P = this.mood,
      still = this.calm,
      moral = this.moral,
      beat = t * 2 * PI * 0.7 + this.phase,
      dance = P === 2 ? 1 : P === 3 ? 0.7 : P === 4 ? 0.55 : 0;
    let st = 1 + Math.sin(t * 1.7) * 0.014,
      lx = Math.sin(t * 0.6 + this.phase) * 0.025,
      lz = 0,
      hx = Math.sin(t * 0.6 + this.phase - 0.5) * 0.02,
      tw = Math.sin(t * 0.4 + this.phase) * 0.03;
    if (dance && !still) {
      st += (Math.abs(Math.sin(beat)) - 0.5) * 0.07 * dance;
      lx += Math.sin(beat) * 0.12 * dance;
      hx += Math.sin(beat - 0.6) * 0.06 * dance;
      tw += Math.sin(beat) * 0.1 * dance;
    }
    st += this.port - moral * 0.13 - this.appui * 0.2;
    if (this.tape && !s.legs && !s.pattes) st += Math.max(0, Math.sin(t * 10)) * 0.03 * this.tape;
    const a = this.act;
    if (a) {
      a.t += dt;
      const u = a.t / a.d;
      if (u >= 1) this.act = null;
      else {
        const e = Math.sin(u * PI);
        if (a.k === 'soupir') {
          st += (u < 0.5 ? 0.05 : -0.06) * e;
        }
        if (a.k === 'curieux') {
          lx += a.s * 0.16 * e;
          tw += a.s * 0.2 * e;
        }
        if (a.k === 'gratte') {
          lx -= a.s * 0.12 * e;
          st += Math.sin(t * 26) * 0.006;
        }
        if (a.k === 'frisson') {
          lx += Math.sin(t * 40) * 0.035 * e;
          this.u.uJel.value = Math.max(this.u.uJel.value, e * 0.5);
        }
      }
    }
    if (this.anti) {
      st = 0.84;
      this.anti -= dt;
      if (this.anti <= 0) {
        this.anti = 0;
        this.vy = 3.3 * Math.sqrt(this.pow);
        this.y = 0.001;
        b.vst = 1.6;
      }
    }
    if (this.y > 0 || this.vy > 0) {
      this.vy -= 15 * dt;
      this.y += this.vy * dt;
      st += 0.05;
      if (this.y <= 0) {
        this.y = 0;
        b.vst = (b.vst ?? 0) - Math.abs(this.vy) * 0.8;
        this.vy = 0;
        this.u.uJel.value = Math.max(this.u.uJel.value, 0.4);
      }
    }
    lx += clamp((this.spin ?? 0) * 0.05, -0.28, 0.28);
    const soft = s.mou ?? [3, 2.7, 1.9, 2.3, 2.6, 2.1, 3][this.cfg.type];
    spring(b, 'st', st, soft * 1.1, 0.42, dt);
    spring(b, 'lx', lx, soft * 0.75, 0.5, dt);
    spring(b, 'lz', lz, soft * 0.75, 0.5, dt);
    spring(b, 'hx', hx, 2.2, 0.6, dt);
    spring(b, 'tw', tw, soft * 0.75, 0.55, dt);
    b.st = clamp(b.st, 0.72, 1.25);
    b.lx = clamp(b.lx, -0.45, 0.45);
    this.u.uJel.value *= Math.exp(-dt * 2.4);
    this.wow = Math.max(0, this.wow - dt / 1.1);
    this.spineM();
    const fl = this.y + (s.float ? 0 : 0);
    for (const l of this.limb) {
      const c = l.c,
        R = this.pointAt(c.rest[0], (l.R ??= V())),
        k = c.side,
        T = A2;
      if (c.kind === 'arm') {
        const L = c.len,
          up = Math.sin(beat + (k > 0 ? 0 : PI));
        let p = P;
        if (p === 4 && k < 0) p = 2;
        if (a?.k === 'gratte' && a.s === k && P < 2)
          T.set(k * 0.34 + Math.sin(t * 24) * 0.06, s.top - 0.02 + Math.cos(t * 24) * 0.05, 0.2);
        else if (p === 0 || (p === 1 && k < 0)) {
          const [ex, ey] = s.arms.repos ?? [];
          if (ex) T.set(R.x + k * L * ex, R.y + L * ey + Math.sin(t * 0.9 + k) * 0.03, 0.14);
          else T.set(R.x + k * 0.2, R.y - L * 0.8, 0.14 + Math.sin(t * 0.9 + k) * 0.03);
        }
        else if (p === 1) T.set(R.x + k * L * 0.5 + Math.sin(t * 6) * 0.16, R.y + L * 0.74, 0.2);
        else if (p === 2) T.set(R.x + k * L * 0.48, R.y + L * (-0.18 + 0.16 * up), 0.42);
        else if (p === TIENT) {
          this.pointAt(A1.clone().set(k * 0.3, s.L[1] - 0.12, 0), T);
          T.z = this.m.Z(0.25, s.L[1] - 0.12) + 0.2;
        } else if (p === 3) T.set(R.x + k * L * 0.28 + Math.sin(beat) * 0.08, R.y + L * 0.86, 0.15);
        else {
          this.pointAt(A1.clone().set(s.mouth.x + 0.28, s.mouth.y - 0.42, 0), T);
          T.z = this.m.Z(0.2, Math.max(s.mouth.y - 0.2, 0.8)) + 0.24;
        }
        T.y += fl * 0.0 + (this.y > 0 ? 0.25 : 0);
        springV(l.tip, T, p === 1 ? 3.6 : 2.2, 0.62, dt);
        A3.set(l.tip.x, l.tip.y, l.tip.z).sub(R);
        const d = A3.length(),
          mx = L * 1.18;
        if (d > mx) {
          A3.multiplyScalar(mx / d).add(R);
          l.tip.x = A3.x;
          l.tip.y = A3.y;
          l.tip.z = A3.z;
        }
        const sag = Math.sqrt(Math.max(0, L * L - Math.min(d, L) ** 2)) * 0.75;
        T.set((R.x + l.tip.x) / 2 + k * (0.12 + sag * 0.5), (R.y + l.tip.y) / 2 - sag * 0.3, (R.z + l.tip.z) / 2 - sag * 0.15);
        springV(l.mid, T, 4, 0.7, dt);
      }
      if (c.kind === 'leg') {
        const F = c.rest.at(-1),
          step = dance && !still ? Math.max(0, Math.sin(beat + (k > 0 ? 0 : PI))) * 0.06 * dance : 0,
          tap = k > 0 ? Math.max(0, Math.sin(t * 10)) * 0.13 * this.tape : 0;
        T.set(F.x + (this.y > 0 ? k * 0.1 : 0), F.y + this.y * 0.92 + step + tap + (this.y > 0 ? -0.06 : 0), F.z + step * 0.5);
        springV(l.tip, T, this.y > 0 ? 6 : 9, 0.6, dt);
        if (this.y <= 0) l.tip.y = Math.max(l.tip.y, F.y - 0.01);
        T.set(
          (R.x + l.tip.x) / 2 + k * (clamp((1 - b.st) * 0.5, -0.02, 0.22) + (c.genou?.[0] ?? 0)),
          (R.y + l.tip.y) / 2 + (c.genou?.[1] ?? 0),
          (R.z + l.tip.z) / 2 + clamp((1 - b.st) * 0.4, 0, 0.2),
        );
        springV(l.mid, T, 9, 0.7, dt);
      }
      if (c.kind === 'tent') {
        const A = c.a + Math.sin(t * 0.7 + c.a * 3) * 0.12,
          w = Math.sin(t * 0.9 + c.a * 2.3),
          r = 1.12 + w * 0.05,
          lift = Math.max(0, Math.sin(t * 0.7 + c.a * 4)) * (0.06 + dance * 0.1);
        T.set(Math.sin(A) * r + b.hx * 0.5, 0.14 + lift + this.y * 0.7, Math.cos(A) * r * 0.95);
        springV(l.tip, T, 2.2, 0.65, dt);
        T.set(Math.sin(A) * (0.82 + w * 0.06), 0.2 + (this.y > 0 ? this.y * 0.8 + 0.1 : 0) - lift * 0.2, Math.cos(A) * 0.78);
        springV(l.mid, T, 3, 0.4, dt);
      }
      if (c.kind === 'stalk') {
        this.pointAt(c.rest.at(-1), T);
        T.x += Math.sin(t * 0.9 + c.first) * 0.025 + this.look.x * 0.06;
        springV(l.tip, T, 2.2, 0.34, dt);
        A3.set(l.tip.x, l.tip.y, l.tip.z).sub(T);
        const far = A3.length();
        if (far > 0.24) {
          A3.multiplyScalar(0.24 / far).add(T);
          l.tip.x = A3.x;
          l.tip.y = A3.y;
          l.tip.z = A3.z;
          l.tip.vx *= 0.8;
          l.tip.vy *= 0.8;
          l.tip.vz *= 0.8;
        }
        T.lerpVectors(R, A3.set(l.tip.x, l.tip.y, l.tip.z), 0.5);
        T.x += (this.pointAt(c.rest[1], A3).x - R.x) * 0.3;
        springV(l.mid, T, 4, 0.4, dt);
      }
    }
    const D = this.drag,
      dv = this.u.uDrag.value;
    springV(
      D,
      A1.set(
        -(b.vlx ?? 0) * 0.09 - (this.spin ?? 0) * 0.03,
        clamp(-this.vy * 0.045 - (b.vst ?? 0) * 0.05, -0.2, 0.25),
        -(b.vlz ?? 0) * 0.05,
      ),
      2.4,
      0.45,
      dt,
    );
    dv.set(clamp(D.x, -0.16, 0.16), clamp(D.y, -0.16, 0.16), clamp(D.z, -0.1, 0.1));
    if (this.accS) {
      spring(this.accS, 'r', clamp((b.vlx ?? 0) * 0.1, -0.35, 0.35), 2.4, 0.2, dt);
      spring(this.accS, 'y', clamp(-this.vy * 0.03, -0.02, 0.22), 3, 0.3, dt);
    }
  }
  spineM() {
    const b = this.body,
      s = this.s,
      L = s.L,
      H = s.top - L[0],
      y0 = this.y + (s.float ? s.float + Math.sin(this.t * 1.2) * 0.04 - 0.2 : 0),
      sq = 1 / Math.sqrt(b.st);
    L.forEach((y, i) => {
      const u = (y - L[0]) / H + i * 0.16,
        br = 1 + Math.sin(this.t * 1.9 - i * 0.5) * 0.014;
      E.set(Math.atan((2 * b.lz * u) / H), b.tw * (i ? u + 0.3 : 0.1), -Math.atan((2 * b.lx * u) / H), 'YXZ');
      Qt.setFromEuler(E);
      M1.compose(
        A1.set(b.hx + b.lx * u * u, y0 + L[0] * (s.legs || s.pattes ? 0.5 + 0.5 * b.st : 1) + (y - L[0]) * b.st, b.lz * u * u),
        Qt,
        A3.set(sq * br, b.st, sq * br),
      );
      this.bones[i].matrixWorld.multiplyMatrices(M1, M2.makeTranslation(0, -y, 0));
    });
  }
  pose(dt) {
    this.spineM();
    const s = this.s,
      t = this.t,
      cfg = this.cfg;
    this.head.matrix.copy(this.bones[2].matrixWorld);
    this.head.matrixWorldNeedsUpdate = true;
    for (const l of this.limb) {
      const c = l.c,
        R = this.pointAt(c.rest[0], (l.R ??= V())),
        T = A2.set(l.tip.x, l.tip.y, l.tip.z),
        C = A3.set(l.mid.x, l.mid.y, l.mid.z).multiplyScalar(2).addScaledVector(R, -0.5).addScaledVector(T, -0.5);
      let prev = c.dir;
      Qt.identity();
      const q = Qa.identity(),
        len = R.distanceTo(C) * 0.5 + C.distanceTo(T) * 0.5 + R.distanceTo(T) * 0.001,
        sq = clamp(Math.sqrt(c.len / Math.max(0.2, len)), 0.82, 1.22);
      for (let i = 0; i < c.n; i++) {
        const u = i / (c.n - 1),
          tg = (l['t' + i] ??= V());
        tg.copy(R)
          .multiplyScalar(-2 * (1 - u))
          .addScaledVector(C, 2 - 4 * u)
          .addScaledVector(T, 2 * u)
          .normalize();
        Qt.setFromUnitVectors(prev, tg);
        q.premultiply(Qt);
        prev = tg;
        const p = B1.copy(R)
          .multiplyScalar((1 - u) ** 2)
          .addScaledVector(C, 2 * u * (1 - u))
          .addScaledVector(T, u * u);
        let k = i === c.n - 1 ? 1 : sq;
        const o = c.rest[i];
        const qq = c.kind === 'leg' && i === c.n - 1 ? Qb.slerpQuaternions(I0, q, 0.25) : q;
        M1.compose(p, qq, B2.set(k, k, k));
        this.bones[c.first + i].matrixWorld.multiplyMatrices(M1, M2.makeTranslation(-o.x, -o.y, -o.z));
      }
      if (l.g) {
        l.g.matrix.copy(this.bones[c.first + c.n - 1].matrixWorld);
        l.g.matrixWorldNeedsUpdate = true;
      }
    }
    if (this.mic) {
      const h = this.limb.find((l) => l.g && l.c.kind === 'arm');
      M1.copy(h.g.matrix).invert();
      Qt.setFromRotationMatrix(M1);
      this.mic.quaternion.copy(Qt).multiply(Qb.setFromEuler(E.set(-0.45, 0, -0.12)));
    }
    if (this.acc && cfg.acc > 2) {
      this.acc.rotation.z = -this.accS.r - 0.07;
      this.acc.position.y = (s.hatY ?? s.top) - 0.02 + Math.max(0, this.accS.y);
    }
    // Vie intérieure
    if ((this.nextLook -= dt) < 0 && !this.watched) {
      this.nextLook = 2 + this.r() * 3;
      this.lookTo = this.r() < 0.6 ? { x: 0, y: 0 } : { x: this.r() - 0.5, y: this.r() * 0.5 - 0.2 };
    }
    if (!this.quiet && (this.nextAct -= dt) < 0 && !this.act) {
      this.nextAct = 7 + this.r() * 8;
      const k = ['soupir', 'curieux', 'gratte', 'curieux'][Math.floor(this.r() * 4)],
        sd = this.r() < 0.5 ? -1 : 1;
      if (!this.calm) {
        if (k === 'saut') this.jump(0.5);
        else {
          this.act = { k, t: 0, d: { soupir: 2.4, curieux: 2, gratte: 1.5, frisson: 0.7 }[k], s: sd };
          if (k === 'curieux') {
            this.lookTo = { x: sd * 0.8, y: 0.1 };
            this.nextLook = 2;
          }
        }
      }
    }
    const f = 1 - Math.exp(-dt * 12);
    this.look.x += (this.lookTo.x - this.look.x) * f;
    this.look.y += (this.lookTo.y - this.look.y) * f;
    if ((this.blinkAt -= dt) < 0) {
      this.blinkAt = this.r() < 0.2 ? 0.24 : 1.6 + this.r() * 3.6;
      this.eyes.forEach((e) => (e.blink = -e.ph - (s.stalks ? e.ph * 2 : 0) + 0.001));
      this.bl = true;
    }
    const w = this.wow,
      rest = [
        [1.05, 0.2],
        [0.42, 0.2],
        [0.62, 0.62],
        [1.3, 0.05],
        [1.12, 0.12],
      ][cfg.yeux];
    for (const e of this.eyes) {
      if (this.bl && e.blink !== 0) {
        e.blink += dt;
        if (e.blink > 0.2) e.blink = 0;
      }
      const c = e.blink > 0 ? Math.sin((e.blink / 0.2) * PI) : 0,
        op = mix(rest[0], 1.35, w) * (1 - c) * (1 - 0.6 * this.moral),
        lo = mix(rest[1], cfg.bouche === 2 || w > 0 ? 0.3 : 0.12, w);
      e.up.rotation.set(-op + 0.06, 0, cfg.yeux === 2 ? -e.side * 0.3 : e.side * 0.06);
      e.lo.rotation.set(mix(1.15 - lo, 0.1, c * 0.6), 0, 0);
      e.pu.rotation.set(-this.look.y * 0.75, this.look.x * 0.75, 0);
      e.pu.scale.setScalar(1);
      e.g.scale.setScalar(1 + w * 0.07);
    }
    const m = this.mouthS,
      sing = this.mood === 4 ? 0.35 + 0.5 * Math.abs(Math.sin(t * 5.1) * Math.sin(t * 1.7 + 1)) : 0,
      base = [
        { open: 0, smile: 0.8, w: 1 },
        { open: 0, smile: -0.12, w: 0.85 },
        { open: 0.85 + Math.sin(t * 7) * 0.06, smile: 0.7, w: 1.15 },
        { open: 0.12, smile: 0.55, w: 1.2 },
        { open: 0.38, smile: 0.55, w: 1 },
      ][cfg.bouche];
    const mine = this.mine ?? base;
    let o = Math.max(mine.open, sing),
      sm = mine.smile,
      wd = mine.w;
    if (this.act?.k === 'soupir') {
      o = Math.max(o, 0.7 * Math.sin((this.act.t / this.act.d) * PI));
      sm *= 0.3;
    }
    if (w > 0.55) {
      o = 0.9;
      sm = -0.1;
      wd = 0.6;
    } else if (w > 0) {
      o = 0.9;
      sm = 0.9;
      wd = 1.2;
    }
    if (s.mouth.big) o = Math.max(o, 0.3 + Math.sin(t * 1.9) * 0.05);
    if (this.moral > 0 && w === 0) {
      sm = mix(sm, -0.75, this.moral);
      o *= 1 - this.moral;
    }
    const g = 1 - Math.exp(-dt * 14);
    m.open += (o - m.open) * g;
    m.smile += (sm - m.smile) * g;
    m.w += (wd - m.w) * g;
    this.drawMouth();
    this.u.uT.value = this.calm ? 0 : t;
  }
  drawMouth() {
    const { N, K, s } = this,
      m = this.mouthS,
      M = s.mouth,
      W = M.w * (M.big ? 1 : 1.15) * m.w,
      sc = M.big ? 1.9 : 1,
      lw = M.big ? 0.035 : 0.028,
      c = (u) => M.y + m.smile * 0.13 * sc * (u * u - 0.35),
      e = (u) => Math.sqrt(Math.max(0, 1 - u ** 2)),
      H = m.open * (M.big ? 0.62 : 0.26);
    const top = (u) => c(u) + lw * (0.35 + 0.65 * e(u)) * (Math.abs(u) > 0.999 ? 0.4 : 1),
      bot = (u) => c(u) - lw * (0.35 + 0.65 * e(u)) * (Math.abs(u) > 0.999 ? 0.4 : 1) - H * Math.pow(e(u), 0.8),
      z = (this.zgrid ??= this.grid());
    const fill = (o, a, b, u0, u1, up) => {
      const P = o.geometry.attributes.position;
      let q = 0;
      for (let i = 0; i <= N; i++) {
        const u = u0 + ((u1 - u0) * i) / N,
          x = M.x + u * W,
          A = a(u),
          B = b(u);
        for (let j = 0; j <= K; j++) {
          const y = A + ((B - A) * j) / K;
          P.setXYZ(q++, x, y, z(x, y) + up);
        }
      }
      P.needsUpdate = true;
    };
    fill(this.lips, top, bot, -1, 1, 0.022);
    const tl = this.cfg.bouche === 4 && !M.big,
      ts = Math.max(0, H - 0.05) / 0.2;
    this.tongue.visible = tl || H > 0.07;
    if (this.tongue.visible) {
      const w = tl ? 0.42 : 0.62,
        hh = tl ? 0.24 + Math.sin(this.t * 2) * 0.02 : H * 0.42,
        cx = tl ? 0.12 : 0;
      fill(
        this.tongue,
        (u) => bot(u) + (tl ? 0.1 : lw) + (tl ? 0 : hh * e((u - cx) / w)),
        (u) => (tl ? bot(cx) + 0.1 - (0.1 + hh) * e((u - cx) / w) : bot(u) + lw),
        cx - w,
        cx + w,
        tl ? 0.045 : 0.03,
      );
    }
    for (const t of this.teeth) {
      const u = t.u,
        x = M.x + u * W,
        y = t.low ? bot(u) + 0.02 : top(u) - lw * 0.8,
        k = t.low ? clamp(H * 4, 0, 1) : this.cfg.bouche === 3 && !M.big ? 1 : clamp(H * 5, 0.01, 1);
      t.t.position.set(x, y, z(x, y) + 0.04);
      t.t.scale.set(1, k, 0.4);
      t.t.visible = k > 0.05;
    }
  }
  grid() {
    const M = this.s.mouth,
      w = M.w * 1.6 + 0.1,
      n = 28,
      x0 = M.x - w,
      y0 = M.y - (M.big ? 0.8 : 0.5),
      h = M.big ? 1.3 : 0.8,
      a = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) a.push(this.m.Z(x0 + (i / n) * 2 * w, y0 + (j / n) * h));
    return (x, y) => {
      const u = clamp((x - x0) / (2 * w), 0, 0.9999) * n,
        v = clamp((y - y0) / h, 0, 0.9999) * n,
        i = Math.floor(u),
        j = Math.floor(v),
        p = u - i,
        q = v - j,
        k = j * (n + 1) + i;
      return (a[k] * (1 - p) + a[k + 1] * p) * (1 - q) + (a[k + n + 1] * (1 - p) + a[k + n + 2] * p) * q;
    };
  }
  get top() {
    const s = this.s;
    return (
      Math.max(s.top, s.stalks ? 2.85 : 0, s.hatY ?? 0, s.haut ?? 0) + (s.float ?? 0) * 0.4 + (this.cfg.acc > 2 ? 0.35 : s.horns ? 0.2 : 0)
    );
  }
  dispose() {
    const keep = new Set([this.m.g, this.m.fur]);
    this.root.traverse((o) => {
      if (o.isMesh) {
        if (!keep.has(o.geometry)) o.geometry.dispose();
        o.material.dispose();
      }
    });
    this.sk.dispose();
    this.root.removeFromParent();
  }
}
const S1 = V(),
  A1 = V(),
  A2 = V(),
  A3 = V(),
  B1 = V(),
  B2 = V(),
  M1 = new THREE.Matrix4(),
  M2 = new THREE.Matrix4(),
  Qt = new THREE.Quaternion(),
  Qa = new THREE.Quaternion(),
  Qb = new THREE.Quaternion(),
  I0 = new THREE.Quaternion(),
  E = new THREE.Euler();
