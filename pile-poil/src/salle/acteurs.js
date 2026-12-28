// Un acteur, c'est le monstre d'un joueur posé dans la salle : il saute d'une place à l'autre et porte son enveloppe.
import * as THREE from 'three';
import { aplat, ink, mat } from './encres.js';
import { MICRO, Monster, TIENT } from './monstres.js';

const PI = Math.PI,
  V = () => new THREE.Vector3(),
  adoucir = (u) => u * u * (3 - 2 * u),
  A = V(),
  B = V();

export class Enveloppe {
  constructor(l = 1.6) {
    const h = l * 0.66,
      g = (this.g = new THREE.Group()),
      add = (geo, m, z, parent = g) => {
        const o = new THREE.Mesh(geo, m);
        o.position.z = z;
        o.castShadow = o.receiveShadow = true;
        parent.add(o);
        return o;
      };
    const tri = (y1, k = 1) => {
      const s = new THREE.Shape();
      s.moveTo((-l / 2) * k, 0);
      s.lineTo((l / 2) * k, 0);
      s.lineTo(0, y1);
      return new THREE.ShapeGeometry(s);
    };
    add(new THREE.BoxGeometry(l, h, 0.05), mat(ink.p), 0);
    this.rabat = new THREE.Group();
    this.rabat.position.set(0, h / 2, 0.035);
    g.add(this.rabat);
    add(tri(-h * 0.66), aplat(ink.d), 0, this.rabat);
    add(tri(-h * 0.6, 0.93), aplat(ink.p), 0.006, this.rabat).position.y = -0.005;
    this.cachet = add(
      new THREE.CylinderGeometry(l * 0.09, l * 0.09, 0.05, 28).rotateX(PI / 2),
      mat(ink.a === ink.bg ? ink.b : ink.a),
      0.03,
      this.rabat,
    );
    this.cachet.position.y = -h * 0.6;
    this.ouverture = 0;
  }
  set ouverte(u) {
    this.ouverture = u;
    this.rabat.rotation.x = -u * PI * 0.92;
  }
}

export class Acteur {
  constructor(scene, monstre, graine, taille = 0.9) {
    this.m = new Monster({ ...monstre }, graine);
    this.pos = this.m.root.position;
    this.de = V();
    this.vers = V();
    this.u = 1;
    this.duree = 0.3;
    this.saut = 1;
    this.taille = this.tailleBut = taille;
    this.moral = 0;
    this.tete = V();
    this.pieds = V();
    this.m.quiet = true;
    this.repos = this.m.mic ? MICRO : 0;
    this.m.mood = this.repos;
    this.m.root.traverse((o) => {
      if (o.geometry && (o.geometry === this.m.m.g || o.geometry === this.m.m.fur)) o.geometry.userData.garder = true;
    });
    scene.add(this.m.root);
    this.scene = scene;
  }
  poser(p) {
    this.pos.copy(p);
    this.vers.copy(p);
    this.u = 1;
  }
  // Saute vers p. Repartir en plein vol est permis : il change juste de cap.
  aller(p, duree = 0.32, saut = 0.6) {
    this.de.copy(this.pos);
    this.vers.copy(p);
    this.vers.z += 0.12;
    this.u = 0;
    this.duree = duree;
    this.saut = saut;
  }
  tenir(oui) {
    if (oui && !this.env) {
      this.env = new Enveloppe();
      this.scene.add(this.env.g);
      this.m.mood = TIENT;
    }
    if (!oui && this.env) {
      this.scene.remove(this.env.g);
      this.env.g.traverse((o) => {
        if (o.isMesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      this.env = null;
      this.m.mood = this.repos;
    }
  }
  avancer(dt) {
    const m = this.m;
    if (this.u < 1) {
      this.u = Math.min(1, this.u + dt / this.duree);
      const k = adoucir(this.u);
      this.pos.lerpVectors(this.de, this.vers, k);
      this.pos.y += Math.sin(this.u * PI) * this.saut;
      if (this.u === 1) {
        m.body.vst = (m.body.vst ?? 0) - 1.6 - this.saut * 0.5;
        m.u.uJel.value = Math.max(m.u.uJel.value, 0.35);
        this.surArrivee?.();
        this.surArrivee = null;
      }
    }
    this.taille += (this.tailleBut - this.taille) * (1 - Math.exp(-dt * 9));
    m.root.scale.setScalar(Math.max(0.001, this.taille));
    m.root.rotation.y = -this.pos.x * 0.03;
    m.moral += (this.moral - m.moral) * (1 - Math.exp(-dt * 7));
    m.step(dt);
    this.tete
      .set(0, m.top + m.y, 0)
      .multiplyScalar(this.taille)
      .add(this.pos);
    this.pieds.copy(this.pos);
    if (this.env) {
      const [g, d] = m.limb.filter((l) => l.c.kind === 'arm');
      A.set(g.tip.x, g.tip.y, g.tip.z);
      B.set(d.tip.x, d.tip.y, d.tip.z);
      this.env.g.position.copy(A.add(B).multiplyScalar(0.5));
      this.env.g.position.y += 0.12;
      this.env.g.position.z += 0.16;
      this.env.g.position.multiplyScalar(this.taille).add(this.pos);
      this.env.g.scale.setScalar(this.taille * (this.envTaille ?? 1));
      this.env.g.rotation.set(-0.1, m.root.rotation.y, (B.x ? d.tip.y - g.tip.y : 0) * 0.5 - m.body.lx * 0.4);
    }
  }
  detruire() {
    this.tenir(false);
    this.m.dispose();
  }
}
