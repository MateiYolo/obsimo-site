// La révélation en course : tout le monde court, le pari le plus proche passe la ligne en premier. Le nombre de billets
// vendus reste secret jusqu'au bout, sinon on devinerait le gagnant avant le départ.
// L'ordre d'arrivée est écrit d'avance (c'est le classement) ; ce qui se passe avant est tiré au sort, pareil pour toute l'équipe.
// `scenario` se lit de haut en bas : chaque `yield` attend un nombre de secondes, ou qu'une condition soit vraie.
import * as THREE from 'three';
import { accessoire, gage } from '../../server/accessoires.js';
import { pilePoil } from '../jeu.js';
import { enumerer, nb, NOM_DUREE, ordinal, pluriel } from '../outils.js';
import { FONDS } from '../palettes.js';
import { Acteur } from './acteurs.js';
import { Compteur } from './compteur.js';
import { aplat, ink, mat, rayonner, setInk, U } from './encres.js';
import { hasard } from './hasard.js';
import { chargerMonstres } from './moules.js';
import { ARRIVEE, cap, COULOIR, COULOIRS, creerPiste, FIN_VIRAGE, LARG, point, Ruban } from './piste.js';
import { Plateau } from './plateau.js';
import { Confettis } from './tickets.js';
import { cadreTete, viser as cadrerTete } from './vivant.js';
import './rebours.css';
import './course.css';

const PI = Math.PI,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  borner = (x, a, b) => Math.min(b, Math.max(a, x)),
  adoucir = (u) => u * u * (3 - 2 * u),
  vers = (dt, k) => 1 - Math.exp(-dt * k),
  proteger = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`),
  rangF = (k) => (k === 1 ? '1re' : `${k}e`);
const VITESSE = 9.2,
  FOV = 38,
  TAN = Math.tan((FOV * PI) / 360),
  TAILLE = 0.92;

// La distance parcourue par le peloton au bout de t secondes, départ arrêté compris, et l'inverse.
const base = (t) => VITESSE * (t - 0.8 * (1 - Math.exp(-t / 0.8))),
  FINI = ARRIVEE / VITESSE + 0.8;

// Ce qui arrive à ceux qui étaient trop loin : lui, eux, toi, vous.
const PEPINS = {
  tombe: ['tombe', 'tombent', 'tombes', 'tombez'],
  dort: ['s’endort', 's’endorment', 't’endors', 'vous endormez'],
  lent: ['n’avance plus', 'n’avancent plus', 'n’avances plus', 'n’avancez plus'],
  coucou: ['s’arrête pour dire coucou', 's’arrêtent pour dire coucou', 't’arrêtes pour dire coucou', 'vous arrêtez pour dire coucou'],
  souffle: ['n’en peut plus', 'n’en peuvent plus', 'n’en peux plus', 'n’en pouvez plus'],
};

// Une caméra de retransmission : elle vise un point de la piste (s, l), tourne autour (`rel`, 0 = devant les coureurs)
// et se place à la hauteur `el`. `w` et `h` : ce qui doit tenir à l'écran, en unités de la piste.
class Retransmission extends Plateau {
  camera() {
    const v = this.vue;
    if (!v) return;
    const { cam, W, H } = this,
      upp = Math.max(v.w / W, v.h / Math.max(80, H - v.haut - v.bas)),
      D = (H * upp) / 2 / TAN,
      c = point(v.s, v.l, v.y, (this.cible ??= V())),
      th = (this.az = cap(v.s) + PI / 2 + v.rel);
    this.upp = upp;
    this.D = D;
    cam.fov = FOV;
    cam.near = 1;
    cam.far = 600;
    cam.aspect = W / H;
    cam.position.set(c.x + Math.sin(th) * Math.cos(v.el) * D, c.y + Math.sin(v.el) * D, c.z + Math.cos(th) * Math.cos(v.el) * D);
    cam.lookAt(c);
    const g = this.secousse * upp * 7;
    cam.position.x += Math.sin(this.t * 47) * g;
    cam.position.y += Math.cos(this.t * 39) * g;
    cam.setViewOffset(W, H, 0, (v.bas - v.haut) / 2, W, H);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}

export function creerCourse(el, { concert, vendus, complet, duree, moiId, joueurs }, { surFin, surGagnant }) {
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches,
    palette = concert.palette,
    n = joueurs.length,
    r = hasard(concert.id * 131 + 17);
  const ouverture = performance.now(),
    LECTURE = joueurs.length > 1 ? 2.9 : 1.6;
  let vivant = true,
    fini = false,
    plateau,
    piste,
    ruban,
    confettis,
    pluie,
    rayons,
    coureurs = [],
    jeu = null,
    attente = 0,
    condition = null,
    compte = null,
    tau = -1, // l'heure de la course ; négative tant qu'on n'est pas parti
    rythme = 1,
    rythmeBut = 1,
    plan = null, // le plan de caméra en cours : une fonction qui dit où regarder
    fete = 0;

  // Les ex aequo courent et arrivent ensemble. Du meilleur au pire.
  const groupes = [],
    memeDuree = (a, b) => a.duree === b.duree || (complet && a.complet && b.complet && a.duree !== duree && b.duree !== duree);
  for (const j of joueurs) {
    const g = groupes.at(-1);
    if (g && g[0].points === j.points && g[0].pari === j.pari && memeDuree(g[0], j) && g[0].gagnant === j.gagnant) g.push(j);
    else groupes.push([j]);
  }
  const rangDe = (g) => 1 + joueurs.filter((j) => j.points > g[0].points).length,
    aMoi = (g) => g.some((j) => j.id === moiId),
    noms = (g) => enumerer(g.map((j) => (j.id === moiId ? 'toi' : j.pseudo))).replace(/^toi/, 'Toi'),
    sujet = (g) => (g.length === 1 && aMoi(g) ? 'Tu' : noms(g)),
    accord = (g, f) => f[aMoi(g) ? (g.length > 1 ? 3 : 2) : g.length > 1 ? 1 : 0],
    fond = (j) => `var(--${FONDS[j.monstre.couleur]})`,
    ditPari = (j) => (j.complet ? 'complet' : nb(j.pari));

  el.innerHTML = `<div class="rb cs">
    <canvas aria-hidden="true"></canvas><div class="cs-noms" aria-hidden="true"></div>
    <header><p class="rb-vendus">${proteger(concert.artiste)}</p><button type="button">Passer</button></header>
    <section class="rb-chiffre"><p class="rb-qui"><b>${proteger(concert.artiste)}</b>${proteger([concert.salle, concert.ville].filter(Boolean).join(', '))}</p>
      <div class="cs-question">Combien de billets vendus ?</div><p class="rb-sous">${n > 1 ? 'Le pari le plus proche passe la ligne d’arrivée en premier.' : ''}</p><p class="cs-attente">Chargement…</p></section>
    <section class="cs-vrai" hidden><p>Billets vendus</p><div><span class="pp-compteur"></span></div><p class="cs-suite"></p></section>
    <div class="cs-top" aria-hidden="true"></div>
    <div class="cs-bas"><div class="cs-dire" aria-live="polite"></div><ol class="cs-file" aria-hidden="true"></ol></div></div>`;
  const $ = (s) => el.querySelector(s),
    boite = $('.cs'),
    zoneNoms = $('.cs-noms'),
    zoneDire = $('.cs-dire'),
    file = $('.cs-file'),
    decompte = $('.cs-top'),
    compteur = new Compteur($('.pp-compteur'));
  const fin = () => {
    if (fini) return;
    fini = true;
    surFin();
  };
  $('header button').onclick = fin;
  const bouger = (e, images, d, easing = 'cubic-bezier(.2, 1.3, .4, 1)') => e.animate(images, { duration: calme ? 1 : d, easing, fill: 'backwards' });
  let dit = 0; // depuis combien de temps le bandeau n'a pas changé
  const dire = (fort, suite = '', classe = '') => {
    dit = 0;
    if (!fort) return zoneDire.replaceChildren();
    const d = document.createElement('div');
    d.className = classe;
    d.innerHTML = `<strong>${proteger(fort)}</strong>${suite ? `<span>${suite}</span>` : ''}`;
    zoneDire.replaceChildren(d);
  };

  /* ---------- La course, écrite d'avance ---------- */
  // Au plus quatre pépins, pour les plus loin ; jamais pour les deux premiers groupes.
  const nbPepins = Math.min(groupes.length - 2, n >= 11 ? 4 : n >= 8 ? 3 : n >= 5 ? 2 : 1),
    rates = nbPepins > 0 ? groupes.slice(-nbPepins) : [],
    melanger = (t) => {
      for (let i = t.length - 1; i > 0; i--) {
        const k = Math.floor(r() * (i + 1));
        [t[i], t[k]] = [t[k], t[i]];
      }
      return t;
    };
  const court = groupes.length < 3, // à un ou deux, on va plus vite à la dernière ligne droite
    pepins = melanger([...rates]).map((g, i, t) => ({ g, t: 3.6 + ((FINI - 5.6 - 3.6) * (i + 0.3)) / t.length }));
  {
    const genres = melanger(['dort', 'lent', 'coucou', 'souffle']);
    genres.splice(Math.min(pepins.length - 1, Math.floor(r() * 2)), 0, 'tombe'); // il y a toujours une chute
    // Celui qui tombe est devant tout le monde ; les autres se font distancer.
    pepins.forEach((p, i) => {
      p.k = genres[i];
      p.devant = p.k === 'tombe';
    });
  }
  // L'avance de chacun sur le peloton, à quelques moments clés. Entre deux, on glisse de l'une à l'autre.
  function tracer() {
    const cles = [3, 5.8, 8.6, FINI - 5.2],
      enTete = cles.map(() => Math.floor(r() * n)),
      depart = melanger(coureurs.map((_, i) => i));
    // Les couloirs d'arrivée : les deux derniers groupes en course au milieu, côte à côte.
    const ordre = melanger(groupes.slice(0, 2));
    coureurs.forEach((c, i) => {
      const place = depart[i],
        rang = Math.floor(place / COULOIRS),
        dansRang = Math.min(COULOIRS, n - rang * COULOIRS);
      c.l = c.lBut = ((place % COULOIRS) - (dansRang - 1) / 2) * COULOIR + (r() - 0.5) * 0.3;
      if (dansRang === COULOIRS || dansRang % 2 === 0) c.l = c.lBut = c.l;
      const g0 = -0.4 - rang * 2.5,
        k = groupes.indexOf(c.g),
        T = (c.arrive = FINI + (k === 0 ? 0 : k === 1 ? 0.11 : 0.85 + (k - 2) * 0.34));
      const milieu = cles.map((t, q) => [t, enTete[q] === i ? 7 : (r() * 2 - 1) * 5.4]);
      const bout =
        k > 1
          ? [[FINI - 2.6, -3.4 - k * 0.7 - r() * 2], [FINI, -(T - FINI) * VITESSE]]
          : [[FINI - 3.6, 3.4 + (k ? 0.9 : 0)], [FINI - 2.2, 2.6 + (k ? 0 : 1)], [FINI - 0.9, k ? 1.25 : 0.35], [FINI, k ? -1.5 : 0]];
      c.cles = [[0, g0], ...(court ? milieu.map(([t, x]) => [t, x * 0.3]) : milieu), ...bout];
      const p = pepins.find((p) => p.g === c.g);
      if (p) c.cles = [[0, g0], [p.t - 1.7, (r() * 2 - 1) * 3], [p.t, p.devant ? 9.5 : -8.5], [99, 0]];
      if (k < 2) {
        const camp = ordre.indexOf(c.g) ? 1 : -1,
          q = c.g.indexOf(c.j);
        c.lFin = groupes.length === 1 ? (q - (c.g.length - 1) / 2) * Math.min(1.7, (LARG * 1.8) / c.g.length) : camp * (1.65 + q * Math.min(1.6, 4 / c.g.length));
      }
    });
    // Où chacun s'arrête après la ligne : le gagnant devant, les autres en rangs derrière lui.
    let q = 0;
    const g1 = groupes[0] ?? [];
    for (const c of coureurs.slice().sort((a, b) => a.arrive - b.arrive)) {
      if (c.g === g1) {
        const i = g1.indexOf(c.j),
          parRang = Math.min(4, g1.length);
        c.stop = { d: 13 - Math.floor(i / 4) * 2, l: ((i % 4) - (parRang - 1) / 2) * 2.1 };
        continue;
      }
      if (rates.includes(c.g)) continue;
      const [rg, k, m] = q < 2 ? [0, q, 2] : [1 + Math.floor((q - 2) / 4), (q - 2) % 4, 4];
      c.stop = { d: Math.max(0.5, 9.8 - rg * 3), l: (k - (m - 1) / 2) * (m === 2 ? 5.6 : 2.6) + (rg % 2 ? 0.4 : -0.4) };
      q++;
    }
  }
  const avance = (c, t) => {
    const K = c.cles;
    let i = 1;
    while (i < K.length - 1 && t > K[i][0]) i++;
    const [t0, a] = K[i - 1],
      [t1, b] = K[i];
    return a + (b - a) * adoucir(borner((t - t0) / (t1 - t0), 0, 1));
  };

  /* ---------- Faire bouger un coureur ---------- */
  function mener(c, dt, dtc) {
    const a = c.a,
      m = a.m;
    let penche = 0,
      roule = 0,
      haut = 0,
      s = c.s;
    if (c.pepin) {
      const e = (c.pepin.e += dt),
        k = c.pepin.k;
      if (c.retour) {
        // Il revient, bien plus tard, à son allure.
        c.v += (c.retour.v - c.v) * vers(dt, 5);
        if (s > ARRIVEE + c.retour.d) c.v *= Math.exp(-dt * 9);
        s += c.v * dt;
      } else if (k === 'tombe') {
        const u = Math.min(1, e / 0.85);
        s += VITESSE * 0.75 * (1 - u) * dt;
        penche = adoucir(u) * 2 * PI;
        haut = Math.sin(u * PI) * 1.5;
        roule = u === 1 ? 0.22 * Math.min(1, (e - 0.85) * 6) * c.cote : 0;
        if (u === 1 && !c.pepin.pose) {
          c.pepin.pose = true;
          m.poke(0);
          m.wow = 0;
          if (!calme) plateau.secousse = 1;
        }
        c.v = 0;
      } else if (k === 'dort') {
        c.v *= Math.exp(-dt * 5);
        s += c.v * dt;
        const u = borner((e - 0.45) / 0.55, 0, 1);
        roule = 1.42 * u * u * c.cote;
        haut = 0.5 * u;
        if (u === 1 && !c.pepin.pose) {
          c.pepin.pose = true;
          m.poke(0);
          m.wow = 0;
        }
      } else if (k === 'lent') {
        c.v += (0.7 - c.v) * vers(dt, 6);
        s += c.v * dt;
      } else {
        c.v *= Math.exp(-dt * 6);
        s += c.v * dt;
        if (k === 'souffle') penche = 0.22 * Math.min(1, e * 2);
      }
    } else if (tau >= 0) {
      const e = tau - c.arrive,
        avant = s;
      s = e < 0 ? base(tau) + avance(c, tau) : ARRIVEE + c.stop.d * (1 - Math.exp((-VITESSE * e) / c.stop.d));
      c.v = dtc > 0 ? Math.max(0, (s - avant) / dtc) : c.v;
      if (e > 0) c.lBut = c.stop.l;
      else if (tau > FINI - 4 && c.lFin !== undefined) c.lBut = c.lFin;
    }
    c.s = s;
    // Les jambes tournent avec la vitesse, chacun à sa cadence.
    const dts = c.pepin ? dt : dtc,
      k = borner(Math.abs(c.v) / 5, 0, 1) * (c.pepin && c.v > 0 && !c.retour ? 0.6 : 1),
      f = m.foulee;
    f.k += (k - f.k) * vers(dt, 10);
    if (f.k < 0.02 && k === 0) f.k = 0;
    f.ph += dts * (3 + Math.min(1, Math.abs(c.v) / 9) * 9.5) * c.cadence * Math.min(1, f.k * 3);
    haut += Math.abs(Math.sin(f.ph)) * (m.s.legs || m.s.pattes ? 0.26 : 0.6) * f.k;
    c.l += borner(c.lBut - c.l, -1.6 * dt * 2, 1.6 * dt * 2) + (c.pousse ?? 0) * dt;
    c.l = borner(c.l, -LARG + 0.6, LARG - 0.6);
    a.poser(point(s, c.l, haut, a.pos));
    a.avancer(c.pepin ? dt : Math.max(dtc, dt * 0.35));
    // Penché vers l'intérieur dans le virage ; à l'arrivée, tourné vers la caméra.
    const virage = cap(s) > 0 && cap(s) < PI ? 0.13 * f.k : 0,
      R = a.m.root.rotation;
    R.order = 'YXZ';
    R.set(penche, cap(s) + PI / 2, roule + virage + Math.sin(f.ph) * 0.05 * f.k * c.style.tangue);
    c.tete.set(0, m.top * a.taille, 0).applyEuler(R).add(a.pos);
    c.tete.y = Math.max(c.tete.y, a.pos.y + 1.1) + 0.1;
    if (c.chute) {
      const h = c.chute;
      if (h.y > 0 || h.v > 0.4) {
        h.v -= 30 * dt;
        h.y += h.v * dt;
        if (h.y <= 0) {
          h.y = 0;
          h.v = -h.v * 0.24;
          m.poke(0.3);
        }
      }
      m.gage.position.y = m.gage.userData.y + Math.max(0, h.y);
      c.tete.y = a.pos.y + (m.gage.userData.haut ?? m.top) * a.taille + 0.1;
    }
    if (c.etoiles) {
      c.etoiles.position.copy(c.tete).setY(c.tete.y + 0.15);
      c.etoiles.rotation.y += dt * 3.4;
      const u = Math.min(1, (c.etoiles.userData.t += dt) * 4);
      c.etoiles.scale.setScalar(u);
    }
  }
  // Personne ne se rentre dedans : on se décale sur le côté.
  function ecarter() {
    for (const c of coureurs) c.pousse = 0;
    for (let i = 0; i < n; i++)
      for (let k = i + 1; k < n; k++) {
        const a = coureurs[i],
          b = coureurs[k],
          ds = Math.abs(a.s - b.s),
          dl = a.l - b.l;
        if (ds > 2.1 || Math.abs(dl) > 1.75) continue;
        const f = (1.75 - Math.abs(dl)) * (1 - ds / 2.3) * 5 * (dl || (i % 2 ? 1 : -1) * 0.01 > 0 ? 1 : 1),
          sens = dl === 0 ? 1 : Math.sign(dl);
        if (!a.retour) a.pousse += f * sens;
        if (!b.retour) b.pousse -= f * sens;
      }
  }
  const etoiler = (c) => {
    const g = new THREE.Group(),
      s = new THREE.Shape(),
      m = aplat(ink.a);
    for (let i = 0; i < 10; i++) s[i ? 'lineTo' : 'moveTo'](Math.sin((i * PI) / 5) * (i % 2 ? 0.12 : 0.27), Math.cos((i * PI) / 5) * (i % 2 ? 0.12 : 0.27));
    for (let i = 0; i < 4; i++) {
      const o = new THREE.Mesh(new THREE.ShapeGeometry(s), m);
      o.position.set(Math.sin((i * PI) / 2) * 0.85, i % 2 ? 0.1 : 0, Math.cos((i * PI) / 2) * 0.85);
      o.rotation.y = (i * PI) / 2;
      g.add(o);
    }
    g.userData.t = 0;
    plateau.scene.add(g);
    c.etoiles = g;
  };

  /* ---------- Les noms et le classement en direct ---------- */
  const etiqueter = (c, classe = '', texte = null, zz = false) => {
    if (!c.tag) {
      c.tag = document.createElement('div');
      c.tag.innerHTML = '<span></span>';
      zoneNoms.append(c.tag);
    }
    const s = c.tag.firstChild,
      contenu = `${zz ? '<i class="cs-zz"><u>z</u><u>z</u><u>z</u></i>' : ''}${texte ?? (c.j.id === moiId ? 'Toi' : proteger(c.j.pseudo))}`;
    if (c.contenu !== contenu) {
      s.innerHTML = c.contenu = contenu;
      c.large = s.offsetWidth;
      bouger(s, [{ transform: 'scale(0)' }, { transform: 'none' }], 260, 'cubic-bezier(.2, 1.6, .4, 1)');
    }
    c.tag.className = `cs-nom ${classe}${c.j.id === moiId ? ' moi' : ''}`;
  };
  const taire = (c) => {
    c.tag?.remove();
    c.tag = c.contenu = null;
  };
  let ordreVu = '',
    meneur = null,
    tient = 0,
    rafraichi = 0;
  const image = (url) => (url ? `<img src="${url}" alt="" draggable="false">` : '');
  function classerDirect(dt) {
    if ((rafraichi -= dt) > 0) return;
    rafraichi = 0.2;
    const arrives = (c) => (c.rang ? 1000 - c.rang : 0),
      tri = [...coureurs].sort((a, b) => arrives(b) - arrives(a) || !!a.pepin - !!b.pepin || (a.pepin ? groupes.indexOf(a.g) - groupes.indexOf(b.g) : b.s - a.s)),
      cle = tri.map((c) => c.j.id).join();
    if (cle === ordreVu) return;
    ordreVu = cle;
    tri.forEach((c, i) => {
      c.li.style.translate = `${i * 100}% 0`;
      c.li.style.zIndex = n - i;
    });
  }

  /* ---------- La réalisation ---------- */
  const enCourse = () => coureurs.filter((c) => !c.pepin),
    finalistes = () => coureurs.filter((c) => groupes.indexOf(c.g) < 2),
    large = () => plateau.W > plateau.H; // ordinateur : on regarde davantage de côté
  // Cadre un groupe vu sous l'angle (rel, el) : tout le monde tient en largeur, dans la limite de `max`.
  const cadreSur = (as, rel, el, { w, max = 15.5, h = 7, y = 0.8 }) => {
    const s0 = milieu(as),
      U = as.map((c) => -(c.s - s0) * Math.sin(rel) - c.l * Math.cos(rel)),
      A = as.map((c) => (c.s - s0) * Math.cos(rel) - c.l * Math.sin(rel)),
      [u0, u1, a0, a1] = [Math.min(...U), Math.max(...U), Math.min(...A), Math.max(...A)],
      u = (u0 + u1) / 2,
      a = (a0 + a1) / 2;
    return { s: s0 - u * Math.sin(rel) + a * Math.cos(rel), l: -u * Math.cos(rel) - a * Math.sin(rel), y, rel, el, w: borner(u1 - u0 + 3.8, w, max), h: Math.max(h, (a1 - a0) * Math.sin(el) + 4) };
  };
  const milieu = (as) => {
    const S = as.map((c) => c.s);
    return (Math.max(...S) + Math.min(...S)) / 2;
  };
  const PLANS = {
    grille: () => ({ s: -1.6, l: 0, y: 0.9, rel: large() ? 0.5 : 0.28, el: 0.42, w: large() ? 17 : 11.8, h: 8.5 }),
depart: () => cadreSur(enCourse(), large() ? 0.75 : 0.42, 0.36, { w: large() ? 15 : 9, max: large() ? 21 : 15 }),
    // dans le virage, la caméra monte et prend l'air : c'est la photo
    peloton: () => {
      const as = enCourse(),
        s = milieu(as),
        v = adoucir(borner((s - 40) / 18, 0, 1)) * (1 - adoucir(borner((s - FIN_VIRAGE + 10) / 14, 0, 1)));
      return cadreSur(as, (large() ? 0.75 : 0.42) - v * (large() ? 1.2 : 0.9), 0.44 + v * 0.38, { w: large() ? 15 : 9, max: large() ? 22 : 15 });
    },
    duel: () => cadreSur(finalistes(), large() ? 0.6 : 0.36, 0.25, { w: large() ? 11 : 6.6, max: 15, h: 5.6, y: 1.1 }),
    // au ras de la piste, puis on se penche au moment où ils passent
    ligne: () => {
      const v = adoucir(borner((tau - FINI + 0.9) / 0.6, 0, 1));
      return { s: ARRIVEE - 0.4, l: 0, y: 1.7, rel: (large() ? 0.34 : 0.06) + v * 0.12, el: 0.13 + v * 0.2, w: Math.max((large() ? 13 : 7.8) - v * 1, groupes[0].length * 1.7), h: (large() ? 9.6 : 6.4) - v * 0.6 };
    },
    gagnant: () => ({ s: ARRIVEE + 12.4, l: 0, y: 1.6, rel: 0, el: 0.2, w: Math.max(6.4, Math.min(4, groupes[0].length) * 2.6), h: large() ? 8 : 5.6 }),
    reponse: () => ({ s: ARRIVEE + 12.4, l: 0, y: 1.3, rel: 0, el: 0.14, w: Math.max(6.4, Math.min(4, groupes[0].length) * 2.6), h: 5.4 }),
    arrivees: () => ({ s: ARRIVEE + 6.6, l: 0, y: 1.2, rel: large() ? 0.3 : 0.1, el: 0.62, w: large() ? 19 : 12.6, h: 13.5 }),
    dernier: () => ({ s: ARRIVEE + 1, l: 0, y: 1.3, rel: large() ? 0.5 : 0.3, el: 0.25, w: large() ? 12 : 8, h: large() ? 8 : 6.4 }),
    sur: (cs, w = 6.4) => () => ({ s: milieu(cs), l: cs.reduce((x, c) => x + c.l, 0) / cs.length, y: 1.15, rel: 0.12, el: 0.24, w: Math.max(large() ? w * 1.5 : w, cs.length * 2.4), h: 5.6 }),
  };
  let raideur = 3,
    butS = null;
  const filmer = (p, k = 3, net = false) => {
    plan = p;
    raideur = k;
    butS = null;
    viser(0);
    if (net) plateau.couper();
  };
  // La caméra avance avec ce qu'elle suit, sinon elle traîne derrière.
  const viser = () => {
    const v = plan();
    if (butS !== null) plateau.vue.s += v.s - butS;
    butS = v.s;
    plateau.cadrer(v, raideur);
  };

  /* ---------- Le scénario ---------- */
  function* scenario() {
    // 1. La question. La réponse attendra la fin.
    if (window.__film) yield LECTURE;
    if (!n) return yield* chiffrer();
    boite.classList.add('compte');

    // 2. La grille de départ
    filmer(PLANS.grille, 1.6);
    const moi = coureurs.find((c) => c.j.id === moiId);
    if (n <= 5) coureurs.forEach((c) => etiqueter(c));
    else if (moi) etiqueter(moi);
    yield 0.9;
    for (const t of ['3', '2', '1']) {
      decompte.innerHTML = `<b>${t}</b>`;
      if (t === '1') coureurs.forEach((c) => (c.a.m.appui = 0.55));
      yield 0.62;
    }
    decompte.innerHTML = '<b class="mot">Partez !</b>';
    tau = 0;
    coureurs.forEach((c) => {
      c.a.m.appui = 0;
      c.a.m.poke(0);
      c.a.m.wow = 0;
    });
    if (!calme) plateau.secousse = 0.7;
    filmer(PLANS.depart, 3);
    yield 0.9;
    decompte.innerHTML = '';
    file.classList.add('vu');
    if (n === 1) dire(`${sujet(groupes[0])} ${aMoi(groupes[0]) ? 'cours' : 'court'} tout seul`, 'C’est le seul pari');
    yield () => tau > 2.6;
    filmer(PLANS.peloton, 2);

    // 3. Les pépins
    for (const { g, t, k, devant } of pepins) {
      yield () => tau >= t;
      const cs = coureurs.filter((c) => c.g === g);
      rythmeBut = devant ? 0.16 : 0.6;
      dire('');
      for (const c of cs) {
        c.pepin = { k, e: 0 };
        c.a.m.dort = k === 'dort';
        c.a.moral = k === 'coucou' ? 0 : 1;
        c.a.m.mood = k === 'coucou' ? 1 : 0;
        c.li.classList.add('hors');
        etiqueter(c, 'pepin', null, k === 'dort');
      }
      filmer(PLANS.sur(cs), 6);
      yield k === 'tombe' ? 0.8 : 0.45;
      if (k === 'tombe') cs.forEach(etoiler);
      dire(`${sujet(g)} ${accord(g, PEPINS[k])}${k === 'tombe' ? ' !' : ''}`, `Pari : <b>${ditPari(g[0])}</b>. Trop loin !`);
      const pause = k === 'souffle' ? 0.6 : 0;
      if (pause) {
        yield pause;
        cs.forEach((c) => (c.a.m.act = { k: 'soupir', t: 0, d: 2, s: 1 }));
      }
      yield 1.55 - pause + (aMoi(g) ? 0.5 : 0);
      rythmeBut = 1;
      filmer(PLANS.peloton, 3);
      yield 0.5;
      cs.forEach((c) => c.j.id !== moiId && taire(c));
      dire('');
    }
    if (court) {
      // À un ou deux, pas besoin de faire tout le tour.
      yield () => tau > 3.4;
      dire('');
      tau = FINI - 4.6;
      filmer(PLANS.duel, 2, true);
    }

    // 4. La dernière ligne droite
    yield () => tau > FINI - 4.4;
    meneur = null;
    const finale = groupes.slice(0, 2),
      [g1, g2] = finale,
      deux = [...finale].sort((a, b) => a[0].pari - b[0].pari || (a[0].pseudo < b[0].pseudo ? -1 : 1));
    filmer(PLANS.duel, 2.2);
    coureurs.forEach((c) => (finale.includes(c.g) ? etiqueter(c, 'final') : c.j.id !== moiId && taire(c)));
    dire(g2 ? `${noms(deux[0])} ou ${noms(deux[1]).replace(/^Toi/, 'toi')} ?` : n === 1 ? 'La ligne d’arrivée !' : 'Tous ensemble !', g2 ? 'Dernière ligne droite' : '');
    yield () => tau > FINI - 2.3;
    filmer(PLANS.ligne, 4, true); // la caméra repasse derrière la ligne
    yield () => tau > FINI - 0.5;
    rythmeBut = calme ? 0.5 : 0.22;
    yield () => tau >= FINI - 0.08;
    ruban.rompre();
    yield () => tau >= FINI;
    const G = coureurs.filter((c) => c.g === g1);
    G.forEach((c) => (c.a.m.mood = c.a.m.mic ? 4 : 3));
    if (!calme) {
      plateau.secousse = 1.4;
      confettis.tirer(point(ARRIVEE + 1, 0, 1), { large: 9, force: 12 });
    }
    dire('');
    yield 0.6;
    rythmeBut = 1;

    // 5. Le gagnant, pendant que les autres arrivent derrière lui
    const j = g1[0],
      gagne = j.gagnant,
      seulMoi = aMoi(g1) && g1.length === 1,
      tous = n > 2 && g1.length === n;
    yield 0.35;
    filmer(PLANS.gagnant, 3.2);
    boite.classList.add('sacre');
    coureurs.forEach(taire);
    yield 0.55;
    fete = 1;
    dire(
      tous ? `Tout le monde ${gagne ? 'gagne' : 'finit 1er'} !` : seulMoi ? `Tu ${gagne ? 'gagnes' : 'finis 1er'} !` : `${noms(g1)} ${gagne ? (aMoi(g1) ? 'gagnez' : g1.length > 1 ? 'gagnent' : 'gagne') : g1.length > 1 ? 'sont 1ers' : 'finit 1er'} !`,
      `Pari : <b>${ditPari(j)}</b>`,
      'gagne',
    );
    if (!calme) confettis.tirer(point(ARRIVEE + 14, 2.5, 0.5), { large: 5, force: 13 });
    for (let i = 0; i < 3; i++) {
      if (!calme && i === 1) pluie.tirer(point(ARRIVEE + 14, -2.5, 0.5), { large: 5, force: 13 });
      G.forEach((c, k) => setTimeout(() => c.a.m.jump(1.1), k * 90));
      yield 1.05;
    }
    fete = 0;
    G.forEach((c) => (c.a.m.mood = 1));

    // 6. L'arrivée des autres
    if (groupes.length > 1) {
      boite.classList.remove('sacre');
      filmer(PLANS.arrivees, 2.6);
      yield 0.5;
      const la = groupes.filter((g) => !rates.includes(g));
      dire('');
      for (const g of la) {
        const k = rangDe(g);
        for (const c of coureurs.filter((c) => c.g === g)) {
          c.rang = k;
          etiqueter(c, k === 1 ? 'premier' : '', `<b>${k}</b>${c.j.id === moiId ? 'Toi' : proteger(c.j.pseudo)}`);
          c.a.m.poke(0);
          c.a.m.wow = 0;
        }
        yield borner(1.6 / la.length, 0.12, 0.4);
      }
      yield 1.2;
      const trainards = [...rates];
      if (trainards.length) {
        // Les accidentés finissent par arriver, le pire bon dernier.
        coureurs.forEach((c) => !c.pepin && taire(c));
        dire(trainards.length > 1 ? 'Bien plus tard…' : 'Et bien plus tard…');
        trainards.forEach((g, i) => {
          const der = i === trainards.length - 1;
          coureurs
            .filter((c) => c.g === g)
            .forEach((c, q, t) => {
              c.retour = { v: der ? 3 : 4.8, d: der ? 2.2 : 60 };
              c.s = ARRIVEE - 5 - i * 5.4 + (der ? 1 : 0);
              c.v = c.retour.v;
              c.l = c.lBut = der ? (q - (t.length - 1) / 2) * 1.9 : (i % 2 ? 3.3 : -3.3) + q * 0.4;
              c.a.m.act = null;
              c.a.m.dort = false;
              c.a.moral = 1;
              c.a.m.mood = 0;
              c.a.pos.y = 0;
              etiqueter(c, 'pepin');
            });
        });
        // la piste est à eux
        coureurs.forEach((c) => {
          if (!c.pepin) c.a.m.root.visible = false;
        });
        filmer(PLANS.dernier, 3, true);
      }
      const D = coureurs.filter((c) => c.j.plantade && !c.j.gagnant),
        gd = D[0]?.g;
      for (const g of trainards) {
        const cs = coureurs.filter((c) => c.g === g),
          k = rangDe(g);
        yield () => cs[0].s > ARRIVEE + 0.4;
        cs.forEach((c) => {
          c.rang = k;
          etiqueter(c, 'pepin', `<b>${k}</b>${c.j.id === moiId ? 'Toi' : proteger(c.j.pseudo)}`);
        });
        if (g === gd) continue;
        dire(`${ordinal(k)} : ${noms(g)}`, `Pari : <b>${ditPari(g[0])}</b>`);
      }
      if (D.length) {
        // Le plus loin, et ce qui lui tombe dessus.
        yield 0.3;
        const k = rangDe(gd);
        coureurs.forEach((c) => c.g !== gd && taire(c));
        filmer(PLANS.sur(D, 4.8), 3);
        dire(`${ordinal(k)} et dernier : ${noms(gd)}`, `Pari : <b>${ditPari(gd[0])}</b>`);
        yield 1.1;
        for (const c of D) {
          c.a.m.lookTo = { x: 0, y: 0.9 };
          c.a.m.nextLook = 3;
          c.chute = { y: calme ? 0 : 7, v: 0 };
          c.a.m.punir(gage(concert.id));
        }
        yield 0.68;
        if (!calme) plateau.secousse = 0.9;
        const cadeau = accessoire(gage(concert.id)).annonce.replace('À toi ', '');
        dire(`${sujet(gd)} ${accord(gd, ['prend', 'prennent', 'prends', 'prenez'])} ${cadeau}`, `Le pari le plus loin : <b>${ditPari(gd[0])}</b>`);
        yield 2.4;
      }
    }

    // 7. La réponse, puis toi
    dire('');
    file.classList.remove('vu');
    yield* chiffrer(G);
    const m = moi?.j,
      pied = document.createElement('div');
    pied.className = 'rb-pied';
    let texte = '';
    if (m) {
      const { rangAvant: a, rangApres: b } = m,
        place = !b ? '' : !a ? `Tu entres au classement, à la ${rangF(b)} place.` : b < a ? `Au classement, tu passes de la ${rangF(a)} à la ${rangF(b)} place.` : b > a ? `Au classement, tu descends de la ${rangF(a)} à la ${rangF(b)} place.` : `Au classement, tu restes à la ${rangF(b)} place.`;
      texte = `<span class="rb-moi" style="--fond:${fond(m)}">${image(tetes?.[joueurs.indexOf(m)])}</span><p><b>${aMoi(g1) ? '' : `Toi : ${ordinal(rangDe([m]))}, `}+${pluriel(m.points, 'point')}</b>${place}</p>`;
      coureurs.forEach((c) => {
        c.a.m.root.visible = c === moi;
        if (c.etoiles) c.etoiles.visible = c === moi;
        if (c !== moi) taire(c);
      });
      taire(moi);
      if (!moi.j.plantade) {
        moi.a.moral = 0;
        moi.a.m.mood = 1;
        moi.a.m.jump(0.9);
      }
      // Un traînard est déjà sorti du cadre : on le retrouve juste après la ligne.
      const parti = moi.retour && moi.s > ARRIVEE + 4;
      if (parti) {
        Object.assign(moi, { s: ARRIVEE + 4, l: 0, lBut: 0, v: 0 });
        moi.retour.v = 0;
        moi.a.pos.y = 0;
      }
      filmer(PLANS.sur([moi], 6), 2.6, parti);
    } else {
      coureurs.forEach((c) => (c.a.m.root.visible = !c.pepin));
      filmer(PLANS.arrivees, 2.6);
    }
    pied.innerHTML = `${texte}<button type="button">Voir tous les points</button>`;
    pied.querySelector('button').onclick = fin;
    boite.append(pied);
    boite.classList.add('termine');
    bouger(pied, [{ transform: 'translateY(100%)' }, { transform: 'none' }], 420, 'cubic-bezier(.2, 1.1, .4, 1)');
    pied.querySelector('button').focus({ preventScroll: true, focusVisible: false });
  }

  // Le nombre de billets vendus, gardé pour la fin, au-dessus de celui qui en était le plus près.
  function* chiffrer(G = []) {
    const vrai = $('.cs-vrai'),
      suite = $('.cs-suite'),
      g = groupes[0],
      j = g?.[0];
    boite.classList.add('compte', 'reponse');
    if (G.length) {
      coureurs.forEach((c) => {
        taire(c);
        c.a.m.root.visible = c.g === g;
        if (c.etoiles) c.etoiles.visible = false;
      });
      G.forEach((c) => (c.a.m.mood = 0));
      filmer(PLANS.reponse, 3, true);
    }
    vrai.hidden = false;
    compteur.mettre(0);
    compteur.cacher(true);
    bouger(vrai, [{ transform: 'translateY(-30px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], 320);
    yield 1.2;
    compteur.cacher(false);
    if (complet) compteur.ecrire('Complet');
    else {
      yield 0.5;
      const d = borner(1.2 + String(vendus).length * 0.4, 1.6, 3.2);
      compte = { t: 0, d };
      yield d;
    }
    vrai.classList.add('tombe');
    surGagnant?.(); // le résultat n'est complet qu'ici
    if (!calme) plateau.secousse = 1.2;
    const pile = j?.gagnant && !j.complet && pilePoil(Math.abs(j.pari - vendus), vendus);
    if (pile) vrai.classList.add('pile');
    if (j) {
      suite.innerHTML = `${complet && duree ? `${NOM_DUREE[duree]}. ` : ''}${proteger(sujet(g))} ${accord(g, ['avait', 'avaient', 'avais', 'aviez'])} parié <b>${ditPari(j)}</b><i>+${pluriel(j.points, 'point')}${g.length > 1 ? ' chacun' : ''}</i>`;
      bouger(suite, [{ transform: 'translateY(12px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300);
      fete = 1;
      G.forEach((c) => {
        c.a.m.mood = c.a.m.mic ? 4 : 3;
        c.a.m.jump(1.1);
      });
      if (!calme) confettis.tirer(point(ARRIVEE + 13, 0, 1), { large: 8, force: 13 });
    }
    yield 3;
    fete = 0;
    if (!n) {
      yield 1;
      fin();
    }
  }

  /* ---------- Chaque image ---------- */
  const Z = V();
  const pas = (dt) => {
    if (jeu && !fini) {
      attente -= dt;
      for (let i = 0; i < 20 && !fini && (condition ? condition() : attente <= 0); i++) {
        condition = null;
        const { value, done } = jeu.next();
        if (done) {
          jeu = null;
          break;
        }
        if (typeof value === 'function') condition = value;
        else attente = value ?? 0;
      }
    }
    if (compte) {
      const u = Math.min(1, (compte.t += dt) / compte.d);
      compteur.mettre(u === 1 ? vendus : vendus * (1 - (1 - u) ** 3.2));
      if (u === 1) compte = null;
    }
    rythme += (rythmeBut - rythme) * vers(dt, 9);
    const dtc = tau >= 0 ? dt * rythme : 0;
    if (tau >= 0) tau += dtc;
    ecarter();
    for (const c of coureurs) mener(c, dt, dtc);
    ruban.avancer(dtc, ruban.tenu ? coureurs.filter((c) => c.s > ARRIVEE - 3 && c.s < ARRIVEE + 2 && !c.pepin).map((c) => Z.clone().set(c.a.pos.x - 0.7, 0, c.a.pos.z)) : []);
    for (const c of [confettis, pluie]) c.avancer(dt * Math.max(0.35, rythme));
    if (plan) viser();
    if (plateau.vue) {
      plateau.marges = marges();
      plateau.avancer(dt);
      const { cam, az, D, cible } = plateau,
        loin = 170,
        h = Math.hypot(cam.position.x - cible.x, cam.position.z - cible.z) + loin;
      piste.soleil.position.set(cible.x - Math.sin(az) * loin, cam.position.y + h * 0.035, cible.z - Math.cos(az) * loin);
      piste.soleil.rotation.y = az;
      piste.soleil.scale.setScalar(h * (large() ? 0.17 : 0.105));
      piste.eclairer(cible, az + 0.75);
      const f = (rayons.userData.f += (fete - rayons.userData.f) * vers(dt, 6));
      rayons.visible = f > 0.02;
      rayons.position.copy(piste.soleil.position);
      rayons.rotation.set(0, az, (rayons.userData.z -= dt * 0.14), 'YXZ');
      rayons.scale.setScalar(Math.max(0.001, (f * h) / 40));
    }
    // Le bandeau dit qui passe en tête, quand rien d'autre ne se passe.
    dit += dt;
    if (tau > 2 && tau < FINI - 5 && !court && rythmeBut === 1) {
      const t = enCourse().reduce((a, b) => (b.s > a.s ? b : a));
      if (t !== meneur) {
        meneur = t;
        tient = 0;
      } else if ((tient += dt) > 0.35 && tient - dt <= 0.35 && dit > 0.5) {
        coureurs.forEach((c) => c !== t && !c.pepin && c.j.id !== moiId && taire(c));
        etiqueter(t, 'tete');
        if (moiId && t.j.id !== moiId) coureurs.filter((c) => c.j.id === moiId && !c.pepin).forEach((c) => etiqueter(c));
        dire(t.j.id === moiId ? 'Tu es en tête !' : `${t.j.pseudo} est en tête`);
      }
    }
    classerDirect(dt);
    for (const c of coureurs)
      if (c.tag) {
        const e = plateau.ecran(c.tete),
          l = (c.large ?? 40) / 2 + 6,
          vu = e.x > -40 && e.x < plateau.W + 40 && e.y > 40 && e.y < plateau.H + 60;
        c.tag.style.visibility = vu ? '' : 'hidden';
        c.tag.style.transform = `translate(${borner(e.x, l, plateau.W - l).toFixed(1)}px,${(e.y - 4).toFixed(1)}px)`;
      }
  };
  const marges = () => ({ haut: boite.classList.contains('reponse') ? Math.min(400, plateau.H * 0.46) : 70, bas: boite.classList.contains('sacre') ? 210 : boite.classList.contains('termine') ? 190 : boite.classList.contains('reponse') ? 60 : 150 });

  let tetes = null;
  // Les têtes du classement, photographiées avec le rendu de la course pendant que l'image est encore cachée. Passer par
  // `portraits` ouvrirait un deuxième rendu et recompilerait tout : c'était le plus long du chargement.
  function photographier() {
    const { rendu, scene, dpr, W, H } = plateau,
      px = Math.round(96 * Math.min(dpr, 2)),
      cote = px / dpr,
      parRang = Math.max(1, Math.floor(W / cote)),
      cam = new THREE.PerspectiveCamera(20, 1, 1, 60),
      planche = document.createElement('canvas'),
      toile = document.createElement('canvas'),
      x = toile.getContext('2d'),
      fondScene = scene.background,
      vus = scene.children.filter((o) => o.visible && !o.isLight);
    for (const o of vus) o.visible = false;
    piste.eclairer(V(), -0.4);
    rendu.render(scene, cam); // des ombres vides, qui servent à toutes les photos
    rendu.shadowMap.autoUpdate = false;
    rendu.setScissorTest(true);
    const places = coureurs.map((_, i) => [(i % parRang) * cote, Math.floor(i / parRang) * cote]);
    coureurs.forEach(({ j, a: { m } }, i) => {
      const { root } = m,
        pos = root.position.clone();
      root.visible = true;
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
      root.scale.setScalar(1);
      m.look = { x: 0, y: 0 };
      m.eyes.forEach((e) => (e.blink = 0));
      m.pose(0.001);
      const [y, c] = cadreTete(m);
      cadrerTete(cam, 0, y, c, c, 1);
      scene.background = new THREE.Color(ink[FONDS[j.monstre.couleur]]);
      rendu.setViewport(...places[i], cote, cote);
      rendu.setScissor(...places[i], cote, cote);
      rendu.render(scene, cam);
      root.visible = false;
      root.position.copy(pos);
    });
    // Une seule copie de l'image, puis on découpe : relire le rendu à chaque tête coûte cher.
    const h = Math.ceil(n / parRang) * px;
    planche.width = parRang * px;
    planche.height = h;
    planche.getContext('2d').drawImage(rendu.domElement, 0, rendu.domElement.height - h, planche.width, h, 0, 0, planche.width, h);
    toile.width = toile.height = px;
    tetes = places.map(([u, v]) => {
      x.drawImage(planche, Math.round(u * dpr), h - Math.round(v * dpr) - px, px, px, 0, 0, px, px);
      return toile.toDataURL('image/webp', 0.9);
    });
    rendu.shadowMap.autoUpdate = true;
    rendu.setScissorTest(false);
    rendu.setViewport(0, 0, W, H);
    scene.background = fondScene;
    for (const o of vus) o.visible = true;
  }
  const souffler = () => new Promise((ok) => setTimeout(ok)); // rend la main au navigateur
  const pret = Promise.all([chargerMonstres(joueurs.map((j) => j.monstre.type)), document.fonts?.load("84px 'Dela Gothic One'").catch(() => {})])
    .then(async () => {
      if (!vivant) return;
      setInk(palette);
      U.uDot.value = 1.7;
      U.uGrain.value = 0;
      plateau = new Retransmission(boite);
      piste = creerPiste(plateau.scene, concert.artiste);
      ruban = new Ruban(plateau.scene);
      confettis = new Confettis(plateau.scene, 150, 1.3);
      pluie = new Confettis(plateau.scene, 150, 1.3);
      rayons = rayonner(3, ink.b);
      rayons.userData = { f: 0, z: 0 };
      rayons.traverse((o) => {
        if (o.material) o.material.depthWrite = false;
        o.renderOrder = -2;
      });
      plateau.scene.add(rayons);
      for (const [i, j] of joueurs.entries()) {
        const a = new Acteur(plateau.scene, j.monstre, i + 1, TAILLE),
          g = groupes.find((g) => g.includes(j)),
          bras = r() < 0.62;
        a.m.calm = calme;
        a.m.foulee = { k: 0, ph: r() * 6, bras };
        a.m.mood = a.repos = bras ? 0 : 3;
        const li = document.createElement('li');
        li.style.setProperty('--fond', fond(j));
        li.className = j.id === moiId ? 'moi' : '';
        file.append(li);
        coureurs.push({ j, g, a, li, s: 0, l: 0, v: 0, tete: V(), cadence: 0.88 + r() * 0.28, cote: r() < 0.5 ? -1 : 1, style: { tangue: 0.5 + r() * 2 } });
        if (i % 3 === 2) await souffler();
        if (!vivant) return;
      }
      file.style.setProperty('--n', n);
      tracer();
      coureurs.forEach((c) => (c.s = c.cles[0][1]));
      plateau.marges = marges();
      plateau.surTaille = () => plan && viser();
      filmer(() => ({ ...PLANS.grille(), rel: 0.9, el: 0.75, w: 17 }), 3, true);
      pas(0);
      await plateau.rendu.compileAsync(plateau.scene, plateau.cam);
      if (!vivant) return;
      if (n) photographier();
      coureurs.forEach((c, i) => (c.li.innerHTML = image(tetes[i])));
      await souffler();
      if (!vivant) return;
      pas(0);
      plateau.chauffer();
      boite.classList.add('cs-pret');
      // La question s'affiche dès l'ouverture : le chargement compte dans son temps de lecture. Rien ne tourne en attendant.
      if (!window.__film) await new Promise((ok) => setTimeout(ok, LECTURE * 1000 - (performance.now() - ouverture)));
      if (!vivant || fini) return;
      jeu = scenario();
      if (!window.__film) plateau.lancer(pas);
    })
    .catch((e) => {
      console.error(e);
      if (vivant) fin();
    });

  return {
    detruire() {
      vivant = false;
      fini = true;
      U.uGrain.value = 1;
      for (const c of coureurs) c.a.detruire();
      piste?.detruire();
      plateau?.detruire();
      el.replaceChildren();
    },
    pret,
    pas,
    dessiner: () => plateau.dessiner(),
    get interne() {
      return { plateau, coureurs, pepins, tau, FINI };
    },
  };
}
