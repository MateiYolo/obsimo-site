// L'écran de pari : un billet géant au-dessus de la scène, qui s'encre de gauche à droite avec le pari.
// Il vit dans un plan face à la caméra, en unités de scène, dont l'origine est au milieu de l'horizon.
import * as THREE from 'three';
import { bande, PITCH } from './decor.js';
import { aplat, ink, mat, rayonner, U } from './encres.js';

const PI = Math.PI,
  C = Math.cos(PITCH),
  S = Math.sin(PITCH),
  FOND = -7, // profondeur du billet
  FOSSE = 4.6,
  L = 10.2,
  H = 6.2,
  X = L / 2,
  Y = H / 2,
  Z = X - 1.05, // où se détache le talon
  CENTRE = 6.3;

const adoucir = (u) => u * u * (3 - 2 * u);

// Un aplat à deux encres : la seconde avance jusqu'à x = niveau, en gros points de trame sur son bord.
function encrage(niveau, temps) {
  const m = aplat(ink.p),
    base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    base(s);
    Object.assign(s.uniforms, { uN: niveau, uT: temps, uPlein: { value: new THREE.Color(ink.a) } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position.xy;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform float uN,uT; uniform vec3 uPlein;')
      .replace(
        'outgoingLight=imprimer(diffuseColor.rgb,0.);',
        `float t=clamp((uN-vP.x+.12*sin(vP.y*1.3+uT*1.4))/1.3+.5,0.,1.);
        vec2 q=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/uPx*.72;
        float k=smoothstep(-.06,.06,t*1.14-.07-(.5+.25*(cos(q.x)+cos(q.y))));
        outgoingLight=imprimer(mix(diffuseColor.rgb,uPlein,k),0.);`,
      );
  };
  m.customProgramCacheKey = () => 'riso-encrage';
  return m;
}

// Le corps du billet et son talon, découpés dans la même feuille. `t` : de combien le trait déborde, y compris le long de la déchirure.
function corps(t = 0) {
  const s = new THREE.Shape(),
    r = 0.62 - t;
  s.moveTo(-X - t, -Y - t);
  s.lineTo(Z + t, -Y - t);
  s.lineTo(Z + t, Y + t);
  s.lineTo(-X - t, Y + t);
  s.lineTo(-X - t, r);
  s.absarc(-X - t, 0, r, PI / 2, -PI / 2, true);
  return new THREE.ShapeGeometry(s, 24);
}
function talon(t = 0) {
  const s = new THREE.Shape(),
    r = 0.62 - t;
  s.moveTo(Z - t, -Y - t);
  s.lineTo(X + t, -Y - t);
  s.lineTo(X + t, -r);
  s.absarc(X + t, 0, r, -PI / 2, PI / 2, true);
  s.lineTo(X + t, Y + t);
  s.lineTo(Z - t, Y + t);
  return new THREE.ShapeGeometry(s, 24);
}
function pointilles(x, couleur) {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.27), aplat(couleur), 11),
    T = new THREE.Matrix4();
  for (let i = 0; i < 11; i++) m.setMatrixAt(i, T.makeTranslation(x, (i - 5) * 0.53, 0));
  m.frustumCulled = false;
  return m;
}

// encreMonstre : la couleur du joueur. 4 est celle du fond : on glisse alors une lune derrière lui pour qu'il s'en détache.
export function creerBillet(scene, encreMonstre) {
  const ciel = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), aplat(ink.bg));
  ciel.position.z = -60;
  scene.add(ciel);
  for (const [bas, haut, encre] of [[-0.3, 0, ink.p], [-0.75, -0.3, ink.d]]) {
    const o = new THREE.Mesh(bande(60, 110, 110 - FOSSE, 110, bas, haut), mat(encre));
    o.receiveShadow = true;
    scene.add(o);
  }

  const plan = new THREE.Group();
  plan.position.set(0, (FOND * S) / C, FOND);
  plan.rotation.x = -PITCH;
  scene.add(plan);
  const poser = (o, y, z, dans = plan) => {
    o.position.set(0, y, z);
    dans.add(o);
    return o;
  };

  const niveau = { value: 0 },
    temps = { value: 0 },
    encre = encrage(niveau, temps),
    sombre = aplat(ink.d);
  const rayons = poser(rayonner(2, ink.b), CENTRE, 0);
  if (encreMonstre === 4) poser(new THREE.Mesh(new THREE.CircleGeometry(2.75, 64), aplat(ink.b)), 0.9, 0.2);
  const billet = poser(new THREE.Group(), CENTRE, 0.5);
  // Chaque morceau : son ombre portée, son trait, son papier.
  const morceau = (forme) => {
    const g = new THREE.Group();
    poser(new THREE.Mesh(forme(0.11), sombre), -0.24, -0.1, g).position.x = 0.24;
    poser(new THREE.Mesh(forme(0.11), sombre), 0, 0, g);
    poser(new THREE.Mesh(forme(), encre), 0, 0.1, g);
    billet.add(g);
    return g;
  };
  morceau(corps).add(pointilles(-Z, ink.d).translateZ(0.2), pointilles(Z - 0.04, ink.d).translateZ(0.2));
  // Le talon tourne autour de son propre milieu.
  const bout = morceau(talon),
    milieu = (Z + X) / 2;
  for (const o of bout.children) o.position.x -= milieu;
  bout.position.x = milieu;

  const jour = new THREE.DirectionalLight('#fff', PI);
  jour.position.set(-7, 13, 16);
  jour.target.position.set(0, 1, 1);
  jour.castShadow = true;
  jour.shadow.mapSize.set(1024, 1024);
  jour.shadow.normalBias = 0.035;
  Object.assign(jour.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 50 });
  scene.add(jour, jour.target);

  plan.updateMatrixWorld();
  const monde = (x, z) => plan.localToWorld(new THREE.Vector3(x, CENTRE, z)),
    milieuBillet = monde(0, 0.6),
    bordBillet = monde(X, 0.6),
    bas = -0.72 * C - FOSSE * S,
    haut = CENTRE + Y + 0.8;
  let x = 0,
    v = 0,
    dechire = 0,
    retour = 1;
  const cible = new THREE.Vector3();
  return {
    rayons,
    chiffre: monde(0, 1),
    R: 4.05, // la place du chiffre
    scene: new THREE.Vector3(0, 0, FOSSE - 2.3), // celle du monstre
    vue: { x: 0, y: (bas + haut) / 2 / C, w: 11.3, h: haut - bas },
    // La part de la salle désignée par un point de l'écran.
    viser(px, ecran) {
      const o = ecran(milieuBillet).x;
      return (px - o) / (ecran(bordBillet).x - o) / 2 + 0.5;
    },
    // Le talon se détache et plonge vers p. u : de 0 à 1.
    dechirer(u, p) {
      dechire = u;
      billet.worldToLocal(cible.copy(p));
      cible.y += 0.5;
    },
    recoller() {
      dechire = 0;
      retour = 0;
    },
    avancer(dt, part, calme) {
      if (calme) x = part;
      else {
        temps.value += dt;
        // un ressort : l'encre dépasse un peu, puis se cale
        v += ((part - x) * 210 - v * 19) * dt;
        x += v * dt;
        retour = Math.min(1, retour + dt / 0.3);
      }
      const plein = part >= 1 && x > 0.985;
      niveau.value = part <= 0 && x < 0.01 ? -L : plein ? L : (x - 0.5) * L;
      billet.rotation.z = calme ? -0.035 : -0.035 + Math.sin(temps.value * 0.9) * 0.008 - THREE.MathUtils.clamp(v * 0.05, -0.09, 0.09);
      // d'abord l'accroc, puis le plongeon
      const accroc = Math.min(1, dechire / 0.32),
        vol = adoucir(Math.max(0, (dechire - 0.32) / 0.68));
      bout.position.set(milieu + accroc * 0.4, -accroc * 0.25, 0).lerp(cible, vol);
      bout.position.y += Math.sin(vol * PI) * 1.6;
      bout.position.z += accroc * 0.3 + Math.sin(vol * PI) * 4; // devant le billet, puis devant la tête du monstre
      bout.rotation.z = -0.14 * accroc - vol * 1.5;
      bout.scale.setScalar(Math.max(0.001, (1 - vol * 0.76) * (1 + 0.25 * Math.sin(retour * PI)) * Math.min(1, retour * 2)));
      bout.visible = dechire < 1;
    },
  };
}
