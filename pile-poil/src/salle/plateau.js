// Le plateau : rendu, caméra, projecteurs et boucle d'animation, communs au pari et à la révélation.
import * as THREE from 'three';
import { SPOTS, U } from './encres.js';
import { PITCH } from './decor.js';

const FOV = 20,
  TAN = Math.tan((FOV * Math.PI) / 360),
  P = new THREE.Vector3();

export class Plateau {
  constructor(el) {
    this.el = el;
    this.canvas = el.querySelector('canvas');
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(FOV, 1, 5, 400);
    this.rendu = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.rendu.shadowMap.enabled = true;
    this.rendu.shadowMap.type = THREE.PCFShadowMap;
    this.rendu.toneMapping = THREE.NoToneMapping;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.marges = { haut: 0, bas: 0 }; // en pixels CSS : la place prise par l'interface
    this.vue = null;
    this.but = null;
    this.raideur = 3;
    this.secousse = 0;
    this.t = 0;
    this.nuit = 0;
    this.nuitBut = 0;
    this.spots = [...Array(SPOTS)].map(() => ({ p: null, pos: new THREE.Vector3(), r: 1.6, f: 0 }));
    this.ro = new ResizeObserver(() => this.taille());
    this.ro.observe(el);
    this.taille();
    this.io = new IntersectionObserver((e) => {
      this.visible = e.at(-1).isIntersecting;
    });
    this.io.observe(el);
    this.visible = true;
  }
  taille() {
    const r = this.el.getBoundingClientRect();
    this.W = Math.round(r.width);
    this.H = Math.round(r.height);
    if (!this.W || !this.H) return;
    this.rendu.setPixelRatio(this.dpr);
    this.rendu.setSize(this.W, this.H, false);
    U.uPx.value = this.dpr;
    this.surTaille?.();
    if (this.pas) {
      this.camera();
      this.dessiner();
    }
  }
  // Cadre `vue` {x, y, w, h, ancre} (ancre : 0 au centre, 1 posé en bas) dans l'espace laissé libre par l'interface. raideur : vitesse du mouvement.
  cadrer(vue, raideur = 3) {
    this.but = { ancre: 0, ...vue, haut: this.marges.haut, bas: this.marges.bas };
    this.raideur = raideur;
    this.vue ??= { ...this.but };
  }
  couper() {
    this.vue = { ...this.but };
  }
  // Éclaire un point (ou le suit, si c'est un Vector3 vivant). null éteint.
  eclairer(i, p, r = 1.6) {
    const s = this.spots[i];
    if (p && s.f < 0.02) s.pos.copy(p);
    s.p = p;
    s.r = r;
  }
  camera() {
    const v = this.vue,
      { cam, W, H } = this,
      upp = Math.max(v.w / W, v.h / Math.max(80, H - v.haut - v.bas)),
      D = (H * upp) / 2 / TAN;
    this.upp = upp;
    const sx = Math.sin(this.t * 47) * this.secousse * upp * 7,
      sy = Math.cos(this.t * 39) * this.secousse * upp * 7;
    cam.aspect = W / H;
    cam.position.set(v.x + sx, v.y + Math.sin(PITCH) * D + sy, Math.cos(PITCH) * D);
    cam.lookAt(v.x + sx, v.y + sy, 0);
    const reste = H - v.haut - v.bas - v.h / upp;
    cam.setViewOffset(W, H, 0, (v.bas - v.haut - Math.max(0, reste) * v.ancre) / 2, W, H);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  // Point de la salle → pixels CSS dans le plateau.
  ecran(p) {
    P.copy(p).project(this.cam);
    return { x: ((P.x + 1) / 2) * this.W, y: ((1 - P.y) / 2) * this.H };
  }
  avancer(dt) {
    this.t += dt;
    const k = 1 - Math.exp(-dt * this.raideur),
      v = this.vue;
    for (const c in this.but) v[c] += (this.but[c] - v[c]) * k;
    this.secousse *= Math.exp(-dt * 7);
    this.nuit += (this.nuitBut - this.nuit) * (1 - Math.exp(-dt * 6));
    U.uNuit.value = this.nuit;
    this.camera();
    this.spots.forEach((s, i) => {
      s.f += ((s.p ? 1 : 0) - s.f) * (1 - Math.exp(-dt * 9));
      if (s.p) s.pos.lerp(s.p, 1 - Math.exp(-dt * 9));
      const e = this.ecran(s.pos);
      U.uSpots.value[i].set(e.x * this.dpr, (this.H - e.y) * this.dpr, (s.r / this.upp) * this.dpr, s.f);
    });
  }
  dessiner() {
    this.rendu.render(this.scene, this.cam);
  }
  // Montre une fois tout ce qui est encore caché, pour préparer ses shaders avant l'ouverture et pas en pleine animation.
  chauffer() {
    const caches = [];
    this.scene.traverse((o) => {
      if (!o.visible) caches.push(o);
    });
    for (const o of caches) o.visible = true;
    this.dessiner();
    for (const o of caches) o.visible = false;
    this.dessiner();
  }
  // La boucle baisse la définition toute seule si le téléphone peine. Sous 26 images par seconde seulement : à 30 pile,
  // c'est l'économie d'énergie qui bride l'affichage, et moins de points n'y changerait rien.
  lancer(pas) {
    this.pas = pas;
    let avant = 0,
      lent = 0.016,
      chauffe = 0;
    const tour = (t) => {
      this.image = requestAnimationFrame(tour);
      const brut = (t - avant) / 1000;
      avant = t;
      if (!this.visible || document.hidden || !this.W) return;
      pas(Math.min(0.05, Math.max(0, brut)));
      this.dessiner();
      if (brut < 0.5 && (chauffe += brut) > 1) {
        lent += (brut - lent) * 0.04;
        if (lent > 0.038 && this.dpr > 1) {
          this.dpr = Math.max(1, this.dpr - 0.25);
          lent = 0.016;
          chauffe = 0;
          this.taille();
        }
      }
    };
    this.image = requestAnimationFrame(tour);
  }
  detruire() {
    cancelAnimationFrame(this.image);
    this.ro.disconnect();
    this.io.disconnect();
    this.scene.traverse((o) => {
      if (o.isMesh) {
        if (!o.geometry.userData.garder) o.geometry.dispose();
        o.material.dispose();
      }
      o.shadow?.dispose?.();
      if (o.isInstancedMesh) o.dispose();
      o.skeleton?.dispose();
    });
    this.rendu.dispose();
    this.rendu.forceContextLoss();
    U.uNuit.value = 0;
    U.uSpots.value.forEach((s) => s.set(0, 0, 0, 0));
  }
}
