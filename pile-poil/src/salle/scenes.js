// Les pistes pour l'écran de pari : une seule grande forme qui dit combien, derrière le monstre posé sur la scène.
// Chaque piste travaille dans un plan face à la caméra, gradué en unités de scène : (0, 0) est l'horizon, au milieu.
import * as THREE from 'three';
import { bande, PITCH } from './decor.js';
import { aplat, ink, mat, U } from './encres.js';

const PI = Math.PI,
  FOND = -7,
  FOSSE = 4.6,
  C = Math.cos(PITCH),
  S = Math.sin(PITCH);

// Un aplat dont la forme dépend d'un niveau. `forme` : le GLSL qui calcule, au point p, la couleur `c` et l'opacité `o`.
function jauge(forme, niveau, temps) {
  const m = aplat(ink.a, { transparent: true, depthWrite: false }),
    base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    base(s);
    Object.assign(s.uniforms, {
      uN: niveau,
      uT: temps,
      uA: { value: new THREE.Color(ink.a) },
      uB: { value: new THREE.Color(ink.b) },
      uP: { value: new THREE.Color(ink.p) },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position.xy;');
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `varying vec2 vP; uniform float uN,uT; uniform vec3 uA,uB,uP;
        // de gros points d'encre : 0 rien, 1 tout couvert
        float points(float t){vec2 q=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/uPx*.72;return smoothstep(-.06,.06,t*1.14-.07-(.5+.25*(cos(q.x)+cos(q.y))));}
        void forme(vec2 p,out vec3 c,out float o){${forme}}
        void main() {`,
      )
      .replace('outgoingLight=imprimer(diffuseColor.rgb,0.);', 'vec3 fc; float fo; forme(vP,fc,fo); outgoingLight=imprimer(fc,0.); diffuseColor.a=fo;');
  };
  m.customProgramCacheKey = () => `jauge${forme}`;
  return m;
}

const FORMES = {
  // le soleil grossit : sa surface est la part de la salle
  soleil: `float d=uN-length(p),e=fwidth(length(p));o=smoothstep(-e,e,d);c=mix(uA,uB,points(clamp((-p.y/max(uN,.01)+.05)*.62,0.,1.)));`,
  // l'encre monte, avec une houle et une seconde encre un peu en avance
  maree: `float h=.2*sin(p.x*.75+uT*1.2)+.1*sin(p.x*1.9-uT*1.7),g=.24*sin(p.x*.62-uT*.9+1.7);
    float k=points(clamp((uN+h-p.y)/1.5+.5,0.,1.)),l=points(clamp((uN+.75+g-p.y)/1.7+.5,0.,1.));
    o=max(k,l);c=mix(uB,uA,k);`,
  // le billet s'encre de gauche à droite
  billet: `float k=points(clamp((uN-p.x+.12*sin(p.y*1.3+uT*1.4))/1.3+.5,0.,1.));o=1.;c=mix(uP,uA,k);`,
};

function rayonner(r, couleur, n = 18) {
  const g = new THREE.Group(),
    m = aplat(couleur);
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 2 * PI,
      e = 0.075,
      s = new THREE.Shape();
    for (const [k, [an, l]] of [
      [t - e * 0.5, r],
      [t - e, 40],
      [t + e, 40],
      [t + e * 0.5, r],
    ].entries())
      s[k ? 'lineTo' : 'moveTo'](Math.sin(an) * l, Math.cos(an) * l);
    g.add(new THREE.Mesh(new THREE.ShapeGeometry(s), m));
  }
  g.scale.setScalar(0.001);
  return g;
}

// Un trait en pointillés le long d'une courbe : jusqu'où va la salle pleine.
function pointilles(points, couleur, l = 0.3, e = 0.085) {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(l, e), aplat(couleur), points.length),
    o = new THREE.Object3D();
  points.forEach(([x, y, a], i) => {
    o.position.set(x, y, 0);
    o.rotation.z = a;
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  m.frustumCulled = false;
  return m;
}

function silhouetteBillet(L, H, t = 0) {
  const s = new THREE.Shape(),
    x = L / 2 + t,
    y = H / 2 + t,
    r = 0.62 - t;
  s.moveTo(-x, -y);
  s.lineTo(x, -y);
  s.lineTo(x, -r);
  s.absarc(L / 2 + t, 0, r, -PI / 2, PI / 2, true);
  s.lineTo(x, y);
  s.lineTo(-x, y);
  s.lineTo(-x, r);
  s.absarc(-L / 2 - t, 0, r, PI / 2, -PI / 2, true);
  return s;
}

// monstre : l'encre du joueur (son numéro), pour glisser une lune derrière lui quand il se confondrait avec le décor.
export function creerScene(scene, piste, monstre) {
  const poser = (geo, m) => {
    const o = new THREE.Mesh(geo, m);
    o.receiveShadow = true;
    scene.add(o);
    return o;
  };
  const ciel = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), aplat(ink.bg));
  ciel.position.z = -60;
  scene.add(ciel);
  // La scène, seule : un grand plancher et son nez.
  poser(bande(44, 52, 52 - FOSSE, 52, -0.3, 0), mat(ink.p));
  poser(bande(44, 52, 52 - FOSSE, 52, -0.75, -0.3), mat(ink.d));

  const plan = new THREE.Group(); // face à la caméra ; son origine tombe sur l'horizon
  plan.position.set(0, (FOND * S) / C, FOND);
  plan.rotation.x = -PITCH;
  scene.add(plan);
  const couche = (o, z, y = 0, x = 0) => {
    o.position.set(x, y, z);
    plan.add(o);
    return o;
  };

  const niveau = { value: 0 },
    temps = { value: 0 },
    cale = { x: 0, v: 0 },
    encre = jauge(FORMES[piste], niveau, temps);
  let centre, R, haut, rayons, plein, vide, toucher, bouger, corps;

  if (piste === 'soleil') {
    const RM = 5;
    centre = 6.5;
    R = 4.5;
    haut = centre + RM + 0.35;
    rayons = couche(rayonner(RM * 0.9, ink.b), 0, centre);
    couche(new THREE.Mesh(new THREE.PlaneGeometry(14, 14), encre), 0.2, centre);
    const n = 56;
    couche(
      pointilles(
        [...Array(n)].map((_, i) => {
          const a = (i / n) * 2 * PI;
          return [Math.cos(a) * RM, Math.sin(a) * RM, a + PI / 2];
        }),
        ink.d,
      ),
      0.3,
      centre,
    );
    vide = (p) => RM * Math.sqrt(Math.max(0, p));
    toucher = (x, y) => (Math.hypot(x, y - centre) / RM) ** 2;
  } else if (piste === 'maree') {
    const BAS = -0.4,
      HAUT = 11.2;
    centre = 6.7;
    R = 5.2;
    haut = 12;
    rayons = couche(rayonner(4.6, ink.b), 0.4, centre);
    couche(new THREE.Mesh(new THREE.PlaneGeometry(90, 60), encre), 0.2);
    couche(pointilles([...Array(90)].map((_, i) => [(i - 44.5) * 0.56, 0, 0]), ink.d), 0.3, HAUT);
    vide = (p) => (p <= 0 ? -3 : p >= 1 ? 30 : BAS + (HAUT - BAS) * p);
    toucher = (_, y) => (y - BAS) / (HAUT - BAS);
  } else {
    const L = 10.2,
      H = 6.2;
    centre = 6.3;
    R = 4.05;
    haut = 10.2;
    rayons = couche(rayonner(2, ink.b), 0, centre);
    corps = couche(new THREE.Group(), 0.5, centre);
    const ombre = new THREE.Mesh(new THREE.ShapeGeometry(silhouetteBillet(L, H, 0.11), 24), aplat(ink.d)),
      ombre2 = ombre.clone();
    ombre2.position.set(0.24, -0.24, -0.1);
    corps.add(ombre, ombre2);
    const papier = new THREE.Mesh(new THREE.ShapeGeometry(silhouetteBillet(L, H), 24), encre);
    papier.position.z = 0.1;
    corps.add(papier);
    // le cadre imprimé et les talons
    const trait = [];
    for (const x of [-L / 2 + 1.05, L / 2 - 1.05]) for (let i = 0; i < 11; i++) trait.push([x, (i - 5) * 0.53, PI / 2]);
    const talon = pointilles(trait, ink.d, 0.27, 0.075);
    talon.position.z = 0.2;
    corps.add(talon);
    vide = (p) => (p <= 0 ? -L : p >= 1 ? L : (p - 0.5) * L);
    toucher = (x) => x / L + 0.5;
    bouger = () => {
      corps.rotation.z = -0.035 + Math.sin(temps.value * 0.9) * 0.008 - Math.max(-0.09, Math.min(0.09, cale.v * 0.05));
    };
  }

  if (monstre === 4 || (piste === 'maree' && monstre === 0)) couche(new THREE.Mesh(new THREE.CircleGeometry(2.75, 64), aplat(ink.b)), 1.2, 0.9);

  const soleilJour = new THREE.DirectionalLight('#fff', PI);
  soleilJour.position.set(-7, 13, 16);
  soleilJour.target.position.set(0, 1, 1);
  soleilJour.castShadow = true;
  soleilJour.shadow.mapSize.set(1024, 1024);
  soleilJour.shadow.normalBias = 0.035;
  Object.assign(soleilJour.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 50 });
  scene.add(soleilJour, soleilJour.target);

  const bas = -0.72 * C - FOSSE * S,
    P = new THREE.Vector3();
  plan.updateMatrixWorld();
  const monde = (x, y, z = 0.5) => plan.localToWorld(P.set(x, y, z)).clone();
  return {
    chiffre: monde(0, centre, 1),
    R,
    rayons,
    vedette: new THREE.Vector3(0, 0, FOSSE - 2.3),
    vue: { x: 0, y: (bas + haut) / 2 / C, w: 11.3, h: haut - bas },
    // La part de la salle désignée par un point de l'écran.
    viser(x, y, ecran) {
      const o = ecran(monde(0, centre)),
        u = ecran(monde(1, centre)).x - o.x;
      return toucher((x - o.x) / u, centre - (y - o.y) / u);
    },
    avancer(dt, part, calme) {
      temps.value = calme ? 0 : temps.value + dt;
      // un ressort : la forme dépasse un peu, puis se cale
      if (calme) cale.x = part;
      else {
        cale.v += ((part - cale.x) * 210 - cale.v * 19) * dt;
        cale.x += cale.v * dt;
      }
      niveau.value = vide(part >= 1 && cale.x > 0.985 && piste !== 'soleil' ? 1 : piste === 'soleil' ? cale.x : Math.min(cale.x, part >= 1 ? 1 : 0.9999));
      bouger?.();
    },
  };
}
