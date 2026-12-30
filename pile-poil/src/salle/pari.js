// Le pari : on tire le curseur, le billet géant s'encre d'autant, et notre monstre attend sur la scène.
import * as THREE from 'three';
import { DUREES, NOM_DUREE, nb } from '../outils.js';
import { Acteur } from './acteurs.js';
import { creerBillet } from './billet.js';
import { Compteur } from './compteur.js';
import { ink, setInk, U } from './encres.js';
import { chargerMonstres } from './moules.js';
import { Plateau } from './plateau.js';
import { Confettis } from './tickets.js';

const borner = (x, a, b) => Math.min(b, Math.max(a, x)),
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PAS = [1, 5, 10, 50, 100, 500];
// Beaucoup de concerts vendent 5 à 10 % de la jauge en une semaine : le curseur donne plus de place aux petits chiffres.
// Un dixième de la salle est au tiers du rail, la moitié aux sept dixièmes. Le rail commence à la prévente, on ne peut
// pas parier moins. Le billet, lui, montre la vraie part de la salle.
const echelle = (mini, jauge) => ({
  placeDe: (n) => Math.sqrt(borner((n - mini) / (jauge - mini || 1), 0, 1)),
  billetsA: (place) => mini + (jauge - mini) * place * place,
});
// Un chiffre rond, pour les repères sous le rail.
const enRond = (n) => {
  const dix = 10 ** Math.floor(Math.log10(n));
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 10].map((x) => x * dix).reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
};

// Ce que la salle inspire, selon sa part remplie.
const AMBIANCES = [
  [0, 'Aucun billet vendu ? Vraiment ?'],
  [0.05, 'La salle serait presque vide.'],
  [0.15, 'La salle serait très peu remplie.'],
  [0.3, 'Environ un quart de la salle.'],
  [0.45, 'Un peu moins de la moitié de la salle.'],
  [0.6, 'Environ la moitié de la salle.'],
  [0.78, 'Plus de la moitié de la salle.'],
  [0.93, 'La salle serait presque pleine.'],
  [0.9999, 'À quelques places du complet.'],
  [9, 'Complet !'],
];

export function creerPari(el, { concert, moi, valeur }, { surChange, surValider, surScelle }) {
  const { jauge, gros } = concert,
    mini = Math.min(concert.prevente ?? 0, jauge), // déjà vendus : on ne peut pas parier moins
    { placeDe, billetsA } = echelle(mini, jauge),
    reperes = [...new Set([...[0.3, 0.62].map((x) => Math.round(enRond(billetsA(x)))), jauge])].filter((n) => n === jauge || (placeDe(n) > 0.2 && placeDe(n) < 0.78)),
    calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pari = { montant: 0, complet: false, duree: null, ...valeur },
    choisi = !!valeur,
    scelle = false,
    envoi = false,
    vivant = true;
  let plateau,
    billet,
    heros,
    confettis,
    envol = null,
    demo = null,
    affiche = 0,
    rayons = 0,
    adieu = null;

  pari.montant = Math.min(jauge, pari.montant); // la jauge a pu baisser depuis
  el.innerHTML = `
    <div class="pp pp-pari" style="--haut:${Math.max(0, Math.round(el.getBoundingClientRect().top + scrollY))}px">
      <canvas aria-hidden="true"></canvas>
      <p class="pp-attente">Chargement…</p>
      <div class="pp-haut">
        <div class="pp-chiffre"><div><button type="button" aria-label="Taper le chiffre au clavier"><span class="pp-compteur"></span><span class="pp-sous"></span></button></div></div>
      </div>
      <form class="pp-panneau">
        <fieldset class="pp-durees" hidden><legend>Complet en combien de temps ?</legend>${DUREES.map((d) => `<label><input type="radio" name="duree" value="${d}"><span>${NOM_DUREE[d]}</span></label>`).join('')}</fieldset>
        <div class="pp-dit"><p class="pp-mots" aria-live="polite"></p><button type="button" class="pp-taper">Taper un chiffre</button></div>
        <div class="pp-regle">
          <button type="button" data-pas="-1" aria-label="Un billet de moins">−</button>
          <div class="pp-curseur" tabindex="0" role="slider" aria-label="Billets vendus" aria-valuemin="${mini}" aria-valuemax="${jauge}">
            <div class="pp-rail"><i></i><b><svg viewBox="0 0 44 52" aria-hidden="true"><path d="M2 2h40v18a6 6 0 0 0 0 12v18H2V32a6 6 0 0 0 0-12z"/><path d="M17 20l-6 6 6 6M27 20l6 6-6 6"/></svg></b>${reperes.map((n) => `<span style="left:${(placeDe(n) * 100).toFixed(2)}%">${nb(n)}</span>`).join('')}</div>
          </div>
          <button type="button" data-pas="1" aria-label="Un billet de plus">+</button>
        </div>
        <div class="pp-fait" hidden><strong>Ton pari est enregistré</strong><p></p></div>
        <p class="erreur" role="alert"></p>
        <button class="gros-bouton"></button>
        <button type="button" class="pp-second" hidden>Changer mon pari</button>
      </form>
      <input class="pp-saisie" inputmode="numeric" autocomplete="off" enterkeyhint="done" aria-label="Ton pari, en billets vendus" hidden>
    </div>`;
  const $ = (s) => el.querySelector(s),
    boite = $('.pp'),
    toile = $('canvas'),
    chiffre = $('.pp-chiffre'),
    panneau = $('.pp-panneau'),
    phrase = $('.pp-mots'),
    curseur = $('.pp-curseur'),
    durees = $('fieldset'),
    bouton = $('.gros-bouton'),
    second = $('.pp-second'),
    erreur = $('.erreur'),
    saisie = $('.pp-saisie');
  const compteur = new Compteur($('.pp-compteur')),
    page = Math.max(1, Math.round(jauge / 20));

  /* ---------- Ce que dit l'interface ---------- */
  const etiquettes = [...el.querySelectorAll('.pp-rail span')];
  const placerCurseur = (n) => {
    curseur.style.setProperty('--v', placeDe(n).toFixed(4));
    // un repère à moitié caché par le curseur ne se lit pas
    etiquettes.forEach((e, i) => e.classList.toggle('cache', Math.abs(placeDe(reperes[i]) - placeDe(n)) < 0.2));
  };
  const montrer = () => {
    const part = pari.montant / jauge,
      mot = choisi ? AMBIANCES.find(([p]) => part <= p)[1] : 'Combien de billets, à ton avis ?';
    if (phrase.dataset.mot !== mot) {
      phrase.dataset.mot = mot;
      phrase.innerHTML = `<span>${mot}</span>`;
    }
    phrase.hidden = pari.complet;
    phrase.parentNode.hidden = scelle;
    $('.pp-regle').hidden = scelle;
    if (demo === null) placerCurseur(pari.montant);
    durees.hidden = scelle || !pari.complet;
    $('.pp-fait').hidden = !scelle;
    second.hidden = !scelle;
    bouton.hidden = scelle;
    boite.classList.toggle('scelle', scelle);
    compteur.cacher(scelle);
    compteur.ecrire(pari.complet && !scelle ? 'Complet' : null);
    $('.pp-sous').textContent = scelle ? 'billets, pari secret' : `sur ${nb(jauge)} places`;
    const dit = pari.complet
      ? `« complet, ${NOM_DUREE[pari.duree]?.toLowerCase()} »`
      : `${nb(pari.montant)} billet${pari.montant > 1 ? 's' : ''}`;
    $('.pp-fait p').textContent = `Tu as dit ${dit}. Les autres le verront avec le résultat.`;
    for (const r of durees.querySelectorAll('input')) r.checked = r.value === pari.duree;
    bouton.textContent = envoi
      ? 'Enregistrement…'
      : !choisi
        ? 'Choisis un nombre de billets'
        : pari.complet
          ? pari.duree
            ? 'Parier « complet »'
            : 'Choisis une durée'
          : `Parier ${nb(pari.montant)}`;
    bouton.disabled = envoi || !choisi || (pari.complet && !pari.duree);
    for (const b of panneau.querySelectorAll('[data-pas]'))
      b.disabled = envoi || (b.dataset.pas < 0 ? pari.montant <= mini : pari.montant >= jauge);
    curseur.setAttribute('aria-valuenow', pari.montant);
    curseur.setAttribute('aria-valuetext', pari.complet ? 'Complet' : `${pari.montant} billets`);
  };
  const changer = (plus) => {
    pari = { ...pari, ...plus };
    if (!pari.complet) pari.duree = null;
    montrer();
    surChange?.(pari);
  };
  const choisir = (n) => {
    if (scelle || envoi) return;
    const montant = borner(Math.round(n), mini, jauge);
    demo = null;
    curseur.classList.remove('demo');
    if (montant === pari.montant && choisi) return;
    const plein = montant === jauge && pari.montant < jauge;
    choisi = true;
    changer({ montant, complet: !!gros && montant === jauge });
    if (plein) feter();
  };

  /* ---------- Le billet et la scène ---------- */
  const feter = () => {
    if (!heros) return;
    plateau.secousse = calme ? 0 : 1;
    heros.m.jump(1.3);
    if (!calme) confettis.tirer(V(0, 2, -3), { large: 11, force: 13 });
  };
  // Il ne bouge pas de la scène : seuls ses yeux suivent, et seulement la souris (voir vivant.js).
  const regarder = (e) => {
    if (!heros || e.pointerType !== 'mouse') return;
    const r = toile.getBoundingClientRect(),
      p = plateau.ecran(heros.tete);
    heros.m.lookTo = {
      x: borner((e.clientX - r.left - p.x) / (r.width * 0.4), -1, 1),
      y: borner((p.y - (e.clientY - r.top)) / (r.height * 0.4), -0.5, 1),
    };
    heros.m.nextLook = 1.2;
  };
  const poserChiffre = () => {
    const p = plateau.ecran(billet.chiffre),
      r = billet.R / plateau.upp;
    chiffre.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y - r * 0.06).toFixed(1)}px)`;
    boite.style.setProperty('--r', r.toFixed(1));
    saisie.style.transform = `translate(${p.x}px,${p.y - r * 0.18}px) translate(-50%,-50%)`;
  };
  const pas = (dt) => {
    // Avant le premier geste, le billet montre lui-même comment on joue.
    let n = pari.montant;
    if (demo !== null) {
      demo += dt;
      const u = (demo % 5) / 5;
      n = demo > 15.1 || calme ? 0 : jauge * 0.42 * Math.max(0, Math.sin(borner((u - 0.12) / 0.6, 0, 1) * Math.PI));
      placerCurseur(n);
    }
    billet.avancer(dt, scelle ? 0 : n / jauge, calme);
    heros.moral = choisi && !scelle ? borner((pari.montant / jauge - 0.2) * 1.3, 0, 1) : 0;
    const but = demo === null ? pari.montant : 0,
      d = but - affiche;
    affiche = calme || Math.abs(d) < 0.02 ? but : affiche + d * (1 - Math.exp(-dt * 16));
    compteur.mettre(affiche);
    const plein = pari.montant >= jauge && !scelle;
    rayons += ((plein ? 1 : 0) - rayons) * (1 - Math.exp(-dt * (plein ? 7 : 10)));
    billet.rayons.scale.setScalar(Math.max(0.001, rayons));
    if (!calme) billet.rayons.rotation.z -= dt * 0.12;
    billet.rayons.visible = rayons > 0.02;
    heros.avancer(dt);
    confettis.avancer(dt);
    // la ligne sous le chiffre laisse passer le talon
    boite.classList.toggle('pp-envol', envol !== null && envol < 0.9);
    if (envol !== null) {
      // Le monstre sort une enveloppe, le talon du billet se détache et plonge dedans, elle se referme.
      envol += dt;
      heros.envTaille = Math.min(1, envol / 0.25);
      heros.env.ouverte = borner(1 - (envol - 1.05) / 0.2, 0, 1);
      billet.dechirer(Math.min(1, envol / 1.05), heros.env.g.position);
      if (envol > 1.3) {
        envol = null;
        heros.m.poke(0);
        adieu = 1.2;
      }
    }
    if (adieu !== null && (adieu -= dt) <= 0) {
      adieu = null;
      surScelle?.();
      if (!vivant) return;
    }
    plateau.avancer(dt);
    poserChiffre();
  };
  const sceller = () => {
    if (!heros) return surScelle?.();
    heros.tenir(true);
    if (calme) {
      billet.dechirer(1, heros.pos);
      adieu = 1.2;
    } else envol = heros.envTaille = 0;
  };

  /* ---------- Les gestes ---------- */
  // Le curseur : on l'attrape, ou on touche le rail pour l'y amener. Il avance par chiffres ronds, plus fins à gauche ;
  // − et + finissent au billet près.
  const rail = $('.pp-rail'),
    rondDe = (n) => PAS.findLast((p) => p <= n) ?? 1,
    rond = rondDe(jauge / 120);
  let prise = null,
    droit;
  const pencher = (deg) => curseur.style.setProperty('--penche', `${deg.toFixed(1)}deg`);
  const tirer = (e) => {
    const r = rail.getBoundingClientRect(),
      place = borner((e.clientX - prise.ecart - r.left) / r.width, 0, 1),
      fin = rondDe(((jauge - mini) * place) / 60); // ce que valent deux pixels à cet endroit
    pencher(borner((e.clientX - prise.x) * 2.2, -16, 16));
    prise.x = e.clientX;
    clearTimeout(droit);
    droit = setTimeout(pencher, 90, 0);
    regarder(e);
    choisir(place >= 1 ? jauge : Math.min(jauge, Math.round(billetsA(place) / fin) * fin));
  };
  curseur.onpointerdown = (e) => {
    if (scelle || envoi) return;
    curseur.setPointerCapture(e.pointerId);
    const r = rail.getBoundingClientRect(),
      ecart = e.clientX - (r.left + (demo === null ? placeDe(pari.montant) : 0) * r.width),
      dessus = Math.abs(ecart) < 30;
    prise = { x: e.clientX, ecart: dessus ? ecart : 0 };
    if (!dessus) tirer(e);
    curseur.classList.add('tenu');
  };
  curseur.onpointermove = (e) => {
    if (!prise || e.clientX === prise.x) return;
    curseur.classList.add('tire'); // il colle au doigt, sans transition
    tirer(e);
  };
  curseur.onpointerup = curseur.onpointercancel = () => {
    prise = null;
    curseur.classList.remove('tenu', 'tire');
  };
  curseur.onkeydown = (e) => {
    const p = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: page, PageDown: -page }[e.key];
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? jauge : p && pari.montant + p * (e.shiftKey ? 10 : 1);
    if (n === undefined) return;
    e.preventDefault();
    choisir(n);
  };

  // Le billet aussi se touche : l'encre vient sous le doigt et le suit.
  let geste = null;
  const viser = (e) => {
    const r = toile.getBoundingClientRect(),
      part = borner(billet.viser(e.clientX - r.left, (q) => plateau.ecran(q)), 0, 1);
    choisir(part > 0.985 ? jauge : Math.min(jauge, Math.round((part * jauge) / rond) * rond));
  };
  toile.onpointerdown = (e) => {
    if (scelle || envoi || !heros) return;
    const r = toile.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top,
      pied = plateau.ecran(heros.pos),
      tete = plateau.ecran(heros.tete),
      haut = pied.y - tete.y;
    regarder(e);
    if (y > tete.y && y < pied.y + 8 && Math.abs(x - pied.x) < haut * 0.45) return heros.m.poke((x - pied.x) / haut);
    geste = { x: e.clientX, y: e.clientY, loin: e.pointerType === 'mouse' };
    if (!geste.loin) return; // au doigt, on attend de savoir s'il vise ou s'il fait défiler la page
    toile.setPointerCapture(e.pointerId);
    viser(e);
  };
  toile.onpointermove = (e) => {
    if (!geste) return;
    geste.loin ||= Math.abs(e.clientX - geste.x) > 8;
    if (!geste.loin) return;
    regarder(e);
    viser(e);
  };
  toile.onpointerup = (e) => {
    if (geste && !geste.loin && Math.abs(e.clientY - geste.y) < 8) viser(e);
    geste = null;
  };
  // le navigateur a pris le geste : la page défile, le pari ne bouge pas
  toile.onpointercancel = () => {
    geste = null;
  };
  // − et + : un billet à la fois, de plus en plus vite si on reste appuyé.
  let repete;
  const stop = () => clearTimeout(repete);
  for (const b of panneau.querySelectorAll('[data-pas]')) {
    const s = Number(b.dataset.pas);
    b.onpointerdown = () => {
      let n = 0;
      const tic = () => {
        choisir(pari.montant + s * Math.max(1, Math.floor(n / 14) * Math.ceil(jauge / 400)));
        n++;
        repete = setTimeout(tic, n === 1 ? 380 : 62);
      };
      tic();
    };
    b.onpointerup = b.onpointerleave = b.onpointercancel = stop;
    b.onclick = (e) => {
      if (e.detail === 0) choisir(pari.montant + s);
    };
    b.oncontextmenu = (e) => e.preventDefault();
  }
  durees.onchange = (e) => {
    changer({ duree: e.target.value });
    heros?.m.jump(0.6);
  };

  /* ---------- Le clavier ---------- */
  $('.pp-chiffre button').onclick = $('.pp-taper').onclick = () => {
    if (scelle || envoi) return;
    saisie.hidden = false;
    saisie.value = choisi ? pari.montant : '';
    chiffre.style.visibility = 'hidden';
    saisie.focus();
    saisie.select();
  };
  saisie.oninput = () => {
    const t = saisie.value.replace(/\D/g, '');
    saisie.value = t;
    if (Number(t) > jauge) saisie.value = jauge; // on ne vend pas plus que la salle
    if (t) choisir(Math.min(jauge, Number(t)));
  };
  saisie.onblur = () => {
    saisie.hidden = true;
    chiffre.style.visibility = '';
  };
  saisie.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      saisie.blur();
    }
  };

  /* ---------- Valider, changer d'avis ---------- */
  panneau.onsubmit = async (e) => {
    e.preventDefault();
    if (bouton.disabled) return;
    envoi = true;
    erreur.textContent = '';
    montrer();
    try {
      await surValider(pari);
      if (vivant) {
        scelle = true;
        sceller();
      }
    } catch (x) {
      if (vivant) {
        erreur.textContent = x.message;
        heros?.m.poke(0.6);
      }
    }
    envoi = false;
    if (vivant) montrer();
  };
  second.onclick = () => {
    scelle = false;
    adieu = null;
    envol = null;
    billet?.recoller();
    heros?.tenir(false);
    heros?.m.jump(0.8);
    montrer();
    bouton.focus({ preventScroll: true });
  };

  /* ---------- Ouverture des portes ---------- */
  montrer();
  compteur.mettre(0);
  const pret = chargerMonstres([moi.monstre.type])
    .then(() => {
      if (!vivant) return;
      setInk(concert.palette);
      U.uDot.value = 1.7;
      plateau = new Plateau(boite);
      billet = creerBillet(plateau.scene, moi.monstre.couleur);
      confettis = new Confettis(plateau.scene, 150);
      heros = new Acteur(plateau.scene, moi.monstre, 1, 1.45);
      heros.m.calm = calme;
      heros.poser(billet.scene);
      if (!choisi) {
        demo = 0;
        curseur.classList.add('demo');
      }
      const cadrer = () => {
        plateau.marges = { haut: 10, bas: panneau.offsetHeight + 6 };
        plateau.cadrer(billet.vue, 5);
      };
      plateau.surTaille = cadrer;
      cadrer();
      plateau.couper();
      const ro = new ResizeObserver(cadrer);
      ro.observe(panneau);
      plateau.fin = () => ro.disconnect();
      pas(0);
      plateau.dessiner();
      plateau.chauffer();
      boite.classList.add('pp-pret');
      if (!window.__film) plateau.lancer(pas);
    })
    .catch((e) => {
      console.error(e);
      if (vivant)
        $('.pp-attente').textContent = 'La salle n’a pas pu se charger. Tu peux quand même parier avec les boutons ci-dessous.';
    });

  return {
    detruire() {
      vivant = false;
      stop();
      plateau?.fin?.();
      heros?.detruire();
      plateau?.detruire();
      el.replaceChildren();
    },
    pret,
    pas: (dt) => {
      pas(dt);
    },
    dessiner: () => plateau.dessiner(),
    get interne() {
      return { plateau, billet, heros };
    },
  };
}
