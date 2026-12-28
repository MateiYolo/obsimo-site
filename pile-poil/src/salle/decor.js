// La salle de la révélation, vue de la scène : des gradins qui montent face à nous, et le soleil de l'affiche derrière.
import * as THREE from 'three';
import { aplat, ink, mat, rayonner } from './encres.js';
import { hasard } from './hasard.js';

const PI = Math.PI;
export const PITCH = 0.3;
const PLACE = 1.7,
  PROF = 1.75,
  MARCHE = 1.42,
  SOCLE = 0.55;

// Une marche : la bande entre deux arcs, de `bas` à `haut`.
export function bande(larg, rayon, r0, r1, bas, haut) {
  const arc = (r) => {
    const a = Math.asin(larg / 2 / r);
    return [...Array(33)].map((_, i) => {
      const t = -a + (2 * a * i) / 32;
      return [Math.sin(t) * r, rayon - Math.cos(t) * r];
    });
  };
  const s = new THREE.Shape(),
    pts = [...arc(r0), ...arc(r1).reverse()];
  pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  return new THREE.ExtrudeGeometry(s, { depth: haut - bas, bevelEnabled: false }).rotateX(-PI / 2).translate(0, bas, 0);
}

// Le nombre de places par rangée qui remplit le mieux l'espace : salle haute sur un téléphone, large sur un écran d'ordi.
export function colonnes(places, L, H, dessus) {
  let mieux = [0, 8];
  for (let c = Math.min(7, places); c <= 16; c++) {
    const k = Math.min(
      L / (c * PLACE + 0.3),
      H / (Math.ceil(places / c) * (MARCHE * Math.cos(PITCH) + PROF * Math.sin(PITCH)) + dessus),
    );
    if (k > mieux[0] * 1.02) mieux = [k, c];
  }
  return mieux[1];
}

export function creerDecor(scene, places, { cols, fosse, soleilA }) {
  const { bg, a, b, d, p } = ink,
    objets = [];
  const poser = (g, m, x = 0, y = 0, z = 0, ombre = true) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = ombre;
    o.receiveShadow = true;
    scene.add(o);
    objets.push(o);
    return o;
  };
  const rangs = Math.ceil(places / cols),
    LARGEUR = Math.max(7, cols) * PLACE,
    RAYON = 17 * Math.max(1, cols / 8),
    M = { bg: mat(bg), a: mat(a), b: mat(b), d: mat(d), p: mat(p) };

  // Le fond est un vrai plan imprimé, pour que la nuit tombe aussi dessus.
  const fond = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), aplat(bg));
  fond.position.z = -60;
  scene.add(fond);

  // La scène, au premier plan : c'est de là qu'on regarde.
  poser(bande(LARGEUR, RAYON, RAYON - fosse, RAYON, -0.3, 0), M.p);
  poser(bande(LARGEUR, RAYON, RAYON - fosse, RAYON, -0.75, -0.3), M.d);

  const hauteur = (r) => SOCLE + r * MARCHE;
  for (let r = 0; r < rangs; r++) {
    const r0 = RAYON + r * PROF,
      y = hauteur(r);
    poser(bande(LARGEUR, RAYON, r0, r0 + PROF + 0.05, -0.3, y - 0.12), M.bg);
    poser(bande(LARGEUR, RAYON, r0 - 0.07, r0 + PROF, y - 0.12, y), M.p);
  }

  // Les places : de gauche à droite, puis de droite à gauche, en montant.
  const sieges = [],
    rnd = hasard(4);
  let reste = places;
  for (let r = 0; r < rangs; r++) {
    const n = Math.round(reste / (rangs - r)),
      rayon = RAYON + r * PROF + PROF * 0.52,
      larg = LARGEUR / 2 - 0.85;
    reste -= n;
    for (let k = 0; k < n; k++) {
      const u = n === 1 ? 0 : (k / (n - 1)) * 2 - 1,
        x = (r % 2 ? -u : u) * larg * Math.min(1, (n - 1) / Math.max(1, cols - 2)),
        al = Math.asin(x / rayon);
      sieges.push({ x, y: hauteur(r), z: RAYON - Math.cos(al) * rayon, ry: -al * 0.8, rang: r, h: rnd() });
    }
  }
  const pastilles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 24), M.a, places),
    T = new THREE.Matrix4();
  sieges.forEach((s, i) => pastilles.setMatrixAt(i, T.makeTranslation(s.x, s.y + 0.02, s.z)));
  pastilles.receiveShadow = true;
  pastilles.frustumCulled = false;
  scene.add(pastilles);
  objets.push(pastilles);

  // Le soleil porte le chiffre.
  const sommet = hauteur(rangs - 1),
    zs = -rangs * PROF - 1.6,
    R = 4.5,
    soleil = new THREE.Group();
  soleil.position.set(0, sommet + soleilA, zs);
  const disque = new THREE.Mesh(new THREE.CircleGeometry(R, 96), aplat(a));
  soleil.add(disque);
  const rayons = rayonner(R * 0.9, b);
  rayons.position.z = -0.5;
  soleil.add(rayons);
  scene.add(soleil);

  const soleilJour = new THREE.DirectionalLight('#fff', PI),
    portee = Math.max(13, rangs * 1.9, LARGEUR * 0.72);
  soleilJour.position.set(-9, sommet * 0.5 + 13, 20);
  soleilJour.target.position.set(0, sommet * 0.45, -rangs * 0.8);
  soleilJour.castShadow = true;
  soleilJour.shadow.mapSize.set(1536, 1536);
  soleilJour.shadow.normalBias = 0.035;
  soleilJour.shadow.radius = 1;
  Object.assign(soleilJour.shadow.camera, { left: -portee, right: portee, top: portee, bottom: -portee, near: 1, far: 70 });
  scene.add(soleilJour, soleilJour.target);

  // Boîtes de cadrage, dans le plan de l'image (voir plateau.js).
  const c = Math.cos(PITCH),
    s = Math.sin(PITCH),
    haut = (y, z) => y * c - z * s;
  const cadre = (bas, sm, larg, x = 0) => ({ x, y: (bas + sm) / 2 / c, w: larg, h: sm - bas });
  return {
    sieges,
    rangs,
    largeur: LARGEUR,
    soleil,
    rayons,
    pastilles,
    R,
    fosse,
    vues: {
      salle: cadre(haut(-0.75, fosse - 1.4), haut(sommet + soleilA + R + 0.2, zs), LARGEUR + 0.3),
      scene: { ...cadre(haut(-0.75, fosse), haut(4.2, 0), LARGEUR * 0.98), ancre: 1 },
    },
    // Un gros plan sur le devant de la scène.
    avant: (larg) => ({ ...cadre(haut(-0.5, fosse * 0.55), haut(5.2, fosse * 0.45), larg), ancre: 0.75 }),
  };
}
