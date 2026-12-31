// Les monstres hors de la salle : portraits fixes pour les listes, monstre vivant pour l'accueil, le podium, le profil.
// Un seul rendu WebGL pour tous : il dessine dans son coin, puis chaque image est recopiée dans un canvas ordinaire.
import * as THREE from 'three';
import { aplat, avecEncres, ink, U } from './encres.js';
import { MICRO, Monster } from './monstres.js';
import { chargerMonstres } from './moules.js';

const PI = Math.PI,
  FOV = 20,
  TAN = Math.tan((FOV * PI) / 360),
  PLONGEE = 0.12,
  borner = (x, a, b) => Math.min(b, Math.max(a, x)),
  vers = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt * k)),
  graine = (m) => 1 + m.type * 7 + m.couleur * 3 + m.yeux;

// ——— L'atelier : le rendu partagé, fermé quand plus personne ne s'en sert ———
let atelier = null,
  occupants = 0,
  fermeture;

function entrer() {
  clearTimeout(fermeture);
  occupants++;
  if (atelier) return;
  try {
    const rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    rendu.setClearColor(0, 0);
    rendu.setScissorTest(true);
    atelier = { rendu, w: 0, h: 0, modeles: new Map() };
  } catch (e) {
    occupants--;
    throw e;
  }
}
function sortir() {
  if (--occupants) return;
  // Un délai : passer d'un écran à l'autre ne doit pas tout recompiler.
  fermeture = setTimeout(() => {
    atelier.modeles.forEach((m) => m.dispose());
    atelier.rendu.dispose();
    atelier.rendu.forceContextLoss();
    atelier = null;
  }, 4000);
}

function tirer(toile, scene, cam, dpr) {
  const { rendu } = atelier,
    { width: w, height: h } = toile;
  if (!w || !h || rendu.getContext().isContextLost()) return;
  if (w > atelier.w || h > atelier.h) {
    atelier.w = Math.max(w, atelier.w);
    atelier.h = Math.max(h, atelier.h);
    rendu.setSize(atelier.w, atelier.h, false);
  }
  rendu.setViewport(0, 0, w, h);
  rendu.setScissor(0, 0, w, h);
  U.uPx.value = dpr;
  rendu.render(scene, cam);
  const c = toile.getContext('2d');
  c.clearRect(0, 0, w, h);
  c.drawImage(rendu.domElement, 0, atelier.h - h, w, h, 0, 0, w, h);
}

function studio() {
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(FOV, 1, 1, 60),
    jour = new THREE.DirectionalLight('#fff', PI);
  jour.position.set(-9, 13, 20);
  scene.add(jour);
  return { scene, cam };
}
// Montre un carré de monde de `l` sur `h` centré en (x, y).
export function viser(cam, x, y, l, h, aspect) {
  const D = Math.max(h, l / aspect) / 2 / TAN;
  cam.aspect = aspect;
  cam.position.set(x, y + Math.sin(PLONGEE) * D, Math.cos(PLONGEE) * D);
  cam.lookAt(x, y, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

// ——— Portraits ———
// Le carré qui cadre la tête d'un monstre : [hauteur du centre, côté].
export function cadreTete(m) {
  const gueule = m.s.mouth,
    haut = m.top + 0.12,
    bas = gueule.y - (gueule.big ? 0.8 : 0.42),
    // Certaines formes ne se reconnaissent qu'en entier : elles donnent leur propre cadre.
    [y, l] = m.s.portrait ?? [haut - Math.max(haut - bas, 1.75) / 2, Math.max(haut - bas, 1.75)],
    // le cadre s'agrandit pour ce qui dépasse : chapeau, casque, micro (en bas)
    sommet = m.chapeau ? Math.max(y + l / 2, haut + 0.06) : y + l / 2,
    c = Math.max(l + sommet - (y + l / 2) + (m.mic ? 0.25 : 0), m.chapeau?.large ?? 0);
  return [sommet - c / 2, c];
}

const album = new Map();
let file = Promise.resolve();

async function photographier(monstre, palette, taille, dpr) {
  await chargerMonstres([monstre.type]);
  // Laisse respirer l'interface entre deux portraits.
  await new Promise((r) => setTimeout(r));
  entrer();
  try {
    const toile = document.createElement('canvas');
    toile.width = toile.height = Math.round(taille * dpr);
    avecEncres(palette, () => {
      const { scene, cam } = studio(),
        m = new Monster(monstre, graine(monstre)),
        [milieu, c] = cadreTete(m);
      if (m.mic) m.mood = MICRO;
      m.quiet = m.watched = true;
      m.lookTo = m.look = { x: 0, y: 0 };
      m.blinkAt = 9;
      m.eyes.forEach((e) => (e.blink = 0));
      for (let i = m.mic ? 40 : 1; i--; ) m.step(0.033); // le temps que la main monte le micro
      scene.add(m.root);
      viser(cam, 0, milieu, c, c, 1);
      tirer(toile, scene, cam, dpr);
      // Garder un modèle de chaque peau évite de recompiler ses shaders au portrait suivant.
      const peau = `${monstre.type}-${monstre.motif}`;
      if (atelier.modeles.has(peau)) m.dispose();
      else atelier.modeles.set(peau, m);
    });
    // Pas toBlob : le navigateur le garde pour ses temps morts, qui n'arrivent jamais à côté d'un monstre animé.
    return toile.toDataURL();
  } finally {
    sortir();
  }
}

export function creerPortraits(liste, { palette = 0, taille = 48 } = {}) {
  const dpr = Math.min(devicePixelRatio || 1, 3);
  chargerMonstres(liste.map((m) => m.type)).catch(() => {}); // les moules arrivent ensemble, les photos se font une à une
  return Promise.all(
    liste.map((m) => {
      const cle = [m.type, m.couleur, m.motif, m.yeux, m.bouche, m.tete, m.visage, m.main, palette, taille, dpr].join();
      if (!album.has(cle)) {
        const p = file.then(() => photographier(m, palette, taille, dpr));
        file = p.catch(() => album.delete(cle));
        album.set(cle, p);
      }
      return album.get(cle);
    }),
  );
}

// ——— La boucle commune des monstres vivants ———
const vivants = new Set();
let image = 0,
  avant = 0;
function tour(t) {
  image = requestAnimationFrame(tour);
  const dt = borner((t - avant) / 1000, 0, 0.05);
  avant = t;
  if (document.hidden) return;
  for (const v of vivants)
    if (v.visible) {
      v.pas(dt);
      v.dessiner();
    }
}

// Ce que chaque humeur change au repos, et ce qu'elle fait de temps en temps (`elan`, toutes les `tous` secondes).
const HUMEURS = {
  calme: { tous: [6, 11], elan: (v) => v.agir(['curieux', 'gratte', 'soupir'][v.hasard(3)]) },
  content: {
    port: 0.02,
    mine: { open: 0.3, smile: 0.9, w: 1.15 },
    tous: [2.6, 5],
    elan: (v) => (v.hasard(3) ? v.m.jump(0.45) : v.poser(1, 1.7)),
  },
  fier: { port: 0.07, mine: { open: 0, smile: 1, w: 1.15 }, regard: 0.22, tous: [4, 7], elan: (v) => v.poser(3, 2.2) },
  depite: { moral: 0.85, regard: -0.5, tous: [4, 7], elan: (v) => v.agir('soupir') },
  impatient: {
    tape: 1,
    mine: { open: 0, smile: -0.3, w: 0.75 },
    tous: [2.4, 4],
    elan: (v) => v.zieuter(v.hasard(2) ? 0.9 : -0.9, 0.25, 1),
  },
  // Quatre caractères pour attendre côte à côte sans faire la même chose. `arrivee` remplace le salut.
  nerveux: {
    tape: 1,
    mine: { open: 0, smile: -0.35, w: 0.75 },
    tous: [0.9, 1.7],
    arrivee: (v) => v.m.jump(0.3),
    elan: (v) => v.varier([() => v.zieuter(0.9, 0.2, 0.5), () => v.zieuter(-0.9, 0.2, 0.5), () => v.agir('frisson'), () => v.voir(0.7)]),
  },
  assure: {
    port: 0.06,
    mine: { open: 0, smile: 0.9, w: 1.1 },
    tous: [1.8, 3],
    arrivee: (v) => v.poser(3, 1.3),
    elan: (v) => v.varier([() => v.voir(1.4), () => v.m.jump(0.45), () => v.poser(3, 1.1)]),
  },
  inquiet: {
    moral: 0.3,
    mine: { open: 0.12, smile: -0.5, w: 0.7 },
    tous: [2, 3.2],
    arrivee: (v) => v.voir(1.2),
    elan: (v) => v.varier([() => v.agir('gratte'), () => v.zieuter(0, 0.8, 1.2), () => v.agir('soupir')]),
  },
  curieux: {
    mine: { open: 0, smile: 0.35, w: 0.9 },
    tous: [1.5, 2.6],
    arrivee: (v) => v.poser(1, 1.6),
    elan: (v) => v.varier([() => v.agir('curieux'), () => v.voir(1.6), () => v.poser(1, 1)]),
  },
};

export function creerMonstre(el, { monstre, palette = 0, humeur = 'calme', voisin = { x: 0.9, y: 0 } }, { surPret } = {}) {
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches,
    toile = document.createElement('canvas'),
    { scene, cam } = studio(),
    tete = new THREE.Vector3();
  // Cadrée dès maintenant : `suivre` projette avec elle avant la première image. Posée à l'origine, elle divise par zéro,
  // et un regard devenu NaN fait disparaître les pupilles pour de bon.
  viser(cam, 0, 1.2, 3.5, 3.05, 1);
  toile.className = 'pp-vivant';
  toile.setAttribute('aria-hidden', 'true');
  entrer();
  el.append(toile);

  let dpr = 1,
    fini = false,
    demande = 0,
    ombre,
    anciens = [],
    taille = 0, // il pousse en arrivant
    tailleBut = 0,
    cadre = 0,
    prochain = 0.9 + Math.random() * 0.9,
    dernier = -1,
    poseFin = 0,
    regardFin = 0,
    tapes = [],
    doigt = null;

  const v = {
    m: null,
    get repos() {
      return v.m.mic ? MICRO : 0;
    },
    visible: true,
    hasard: (n) => Math.floor(Math.random() * n),
    agir(k) {
      v.m.act = { k, t: 0, d: { soupir: 2.4, curieux: 2, gratte: 1.5, frisson: 0.7 }[k], s: v.hasard(2) ? 1 : -1 };
      if (k === 'curieux') v.zieuter(v.m.act.s * 0.8, 0.1, 1.8);
    },
    // un geste au hasard, jamais deux fois le même de suite
    varier(gestes) {
      const n = v.hasard(gestes.length - (dernier < 0 ? 0 : 1));
      dernier = dernier >= 0 && n >= dernier ? n + 1 : n;
      gestes[dernier]();
    },
    voir: (duree) => v.zieuter(voisin.x, voisin.y, duree),
    poser(p, duree) {
      v.m.mood = p;
      poseFin = duree;
    },
    zieuter(x, y, duree) {
      if (doigt) return;
      v.m.lookTo = { x, y };
      regardFin = duree;
    },
    pas(dt) {
      const { m } = v;
      if (!m) return;
      const h = HUMEURS[humeur];
      if (poseFin > 0 && (poseFin -= dt) <= 0) m.mood = v.repos;
      if (regardFin > 0 && (regardFin -= dt) <= 0) doigt = null;
      if (doigt) suivre();
      else if (regardFin <= 0) m.lookTo = { x: 0, y: h.regard ?? 0 };
      m.moral = vers(m.moral, m.wow > 0 ? 0 : (h.moral ?? 0), 5, dt);
      m.port = vers(m.port, h.port ?? 0, 5, dt);
      m.tape = vers(m.tape, calme || m.wow > 0 || poseFin > 0 ? 0 : (h.tape ?? 0), 8, dt);
      m.mine = h.mine ?? null;
      if (!calme && !m.appui && (prochain -= dt) < 0) {
        prochain = h.tous[0] + Math.random() * (h.tous[1] - h.tous[0]);
        h.elan(v);
      }
      taille = calme ? tailleBut : vers(taille, tailleBut, 14, dt);
      m.root.scale.setScalar(Math.max(0.001, taille));
      m.step(dt);
      cadre = cadre ? vers(cadre, hauteur(), 6, dt) : hauteur();
      ombre.scale.setScalar(taille / (1 + m.y * 0.9));
    },
    dessiner() {
      if (!v.m || !toile.width) return;
      const aspect = toile.width / toile.height,
        h = Math.max(cadre, 3.5 / aspect);
      viser(cam, 0, h / 2 - 0.32, 3.5, h, aspect); // de quoi voir toute son ombre
      avecEncres(palette, () => tirer(toile, scene, cam, dpr));
      anciens.forEach((a) => a.dispose());
      anciens = [];
    },
  };
  const hauteur = () => Math.max(3.05, v.m.top + 0.7);

  function suivre() {
    const r = toile.getBoundingClientRect(),
      { m } = v;
    if (!r.width) return;
    tete.set(0, (m.s.eyes[0]?.[1] ?? m.top - 0.4) * taille + m.y, 0).project(cam);
    const x = doigt.x - (r.left + ((tete.x + 1) / 2) * r.width),
      y = r.top + ((1 - tete.y) / 2) * r.height - doigt.y,
      d = Math.hypot(x, y) || 1,
      k = Math.min(1, d / (r.width * 0.45)) / d;
    m.lookTo = { x: x * k, y: y * k };
  }

  function creerOmbre() {
    if (ombre) {
      ombre.removeFromParent();
      ombre.geometry.dispose();
      ombre.material.dispose();
    }
    ombre = new THREE.Mesh(new THREE.CircleGeometry(1.12, 48).rotateX(-PI / 2), aplat(ink.d));
    ombre.scale.setScalar(0.001);
    ombre.position.set(0.1, -0.02, -0.05);
    scene.add(ombre);
  }

  // Remplace le monstre sur place. L'ancien ne disparaît qu'une fois le nouveau dessiné.
  function incarner(neuf) {
    avecEncres(palette, () => {
      const vieux = v.m,
        m = (v.m = new Monster(neuf, graine(neuf) + v.hasard(1e5)));
      m.quiet = m.watched = true;
      m.calm = calme;
      creerOmbre();
      if (vieux) {
        Object.assign(m, { look: vieux.look, lookTo: vieux.lookTo, moral: vieux.moral, port: vieux.port, t: vieux.t, phase: vieux.phase, allure: vieux.allure });
        if (vieux.s === m.s) {
          m.y = vieux.y;
          m.vy = vieux.vy;
        }
        vieux.root.removeFromParent();
        anciens.push(vieux);
      }
      scene.add(m.root);
      if (vieux && !calme) {
        m.body.vst = -2.2;
        m.u.uJel.value = 0.6;
      }
    });
  }

  async function installer(neuf) {
    const n = ++demande;
    await chargerMonstres([neuf.type]);
    if (fini || n !== demande) return;
    const ancien = monstre,
      premier = !v.m;
    monstre = neuf;
    if (!premier && ancien.type !== neuf.type) taille = 0.55;
    incarner(neuf);
    tailleBut = 1;
    // Il salue en arrivant. Un nouveau micro s'essaie tout de suite.
    if (!calme && premier) HUMEURS[humeur].arrivee ? HUMEURS[humeur].arrivee(v) : humeur !== 'depite' && v.poser(1, 1.6);
    if (!calme && !premier && neuf.tete && neuf.tete !== ancien.tete) v.m.accS.y = 1.4; // le chapeau lui tombe dessus
    if (!calme && !premier && neuf.main && !ancien.main) v.poser(4, 2.6);
    else if (!poseFin) v.m.mood = v.repos;
    if (premier) {
      v.pas(0.001);
      v.dessiner();
      surPret?.();
    }
  }

  // ——— La souris et le doigt ———
  // Les yeux ne suivent que la souris : sur un téléphone on touche surtout sous lui, il regarderait toujours par terre.
  const regarder = (e) => {
      if (e.pointerType !== 'mouse') return;
      doigt = { x: e.clientX, y: e.clientY };
      regardFin = 1.8;
    },
    appuyer = (e) => {
      if (!v.m || e.button > 0) return;
      v.m.appui = 1;
    },
    lacher = (e) => {
      const { m } = v;
      if (!m?.appui) return;
      m.appui = 0;
      if (e.type === 'pointercancel') return; // la page défile : ce n'était pas pour lui
      const r = toile.getBoundingClientRect(),
        t = performance.now();
      tapes = [...tapes.filter((x) => t - x < 1800), t];
      m.poke(((e.clientX - r.left) / r.width - 0.5) * 2);
      navigator.vibrate?.(8);
      if (calme) return;
      prochain = Math.max(prochain, 2.5);
      if (tapes.length >= 5) {
        tapes = [];
        v.agir('frisson');
        v.poser(3, 1.4);
      } else if (humeur === 'depite') v.agir('frisson');
      else if (tapes.length === 2 && (monstre.pose || m.mic)) v.poser(m.mic ? 4 : Math.min(monstre.pose, 3), 2.4); // la pose 4 se fait au micro
      else m.jump(0.7);
    },
    ecoute = new AbortController(),
    o = { passive: true, signal: ecoute.signal };
  window.addEventListener('pointermove', regarder, o);
  window.addEventListener('pointerdown', regarder, o);
  el.addEventListener('pointerdown', appuyer, o);
  window.addEventListener('pointerup', lacher, o);
  window.addEventListener('pointercancel', lacher, o);

  // clientWidth et pas getBoundingClientRect : le soleil arrive à l'échelle 0, et la toile garderait ses 300 × 150 par défaut.
  const mesurer = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      const w = Math.round(el.clientWidth * dpr),
        h = Math.round(el.clientHeight * dpr);
      if (!w || !h || (toile.width === w && toile.height === h)) return;
      toile.width = w;
      toile.height = h;
      v.dessiner();
    },
    ro = new ResizeObserver(mesurer),
    io = new IntersectionObserver((e) => {
      v.visible = e.at(-1).isIntersecting;
    });
  ro.observe(el);
  io.observe(el);
  mesurer();
  vivants.add(v);
  if (vivants.size === 1) image = requestAnimationFrame(tour);

  const detruire = () => {
    if (fini) return;
    fini = true;
    ecoute.abort();
    ro.disconnect();
    io.disconnect();
    vivants.delete(v);
    if (!vivants.size) cancelAnimationFrame(image);
    anciens.forEach((a) => a.dispose());
    v.m?.dispose();
    ombre?.geometry.dispose();
    ombre?.material.dispose();
    toile.remove();
    sortir();
  };
  return {
    pret: installer(monstre),
    changer(neuf) {
      if (neuf.humeur && neuf.humeur !== humeur) {
        humeur = neuf.humeur;
        prochain = 0.1 + Math.random() * 0.6;
        dernier = -1;
      }
      const teinte = neuf.palette ?? palette;
      if (teinte === palette && !neuf.monstre) return Promise.resolve();
      palette = teinte;
      return installer({ ...monstre, ...neuf.monstre });
    },
    detruire,
    pas: v.pas,
    dessiner: v.dessiner,
  };
}
