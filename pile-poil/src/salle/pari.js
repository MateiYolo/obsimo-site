// Le pari : on tire le curseur (ou on touche la salle), elle se remplit, et notre monstre regarde ça depuis la scène.
import * as THREE from 'three';
import { DUREES, NOM_DUREE, nb } from '../outils.js';
import { Acteur, Enveloppe } from './acteurs.js';
import { Compteur } from './compteur.js';
import { colonnes, creerDecor, echelle } from './decor.js';
import { ink, setInk, U } from './encres.js';
import { chargerMonstres } from './moules.js';
import { Plateau } from './plateau.js';
import { Confettis, Tickets } from './tickets.js';

const borner = (x, a, b) => Math.min(b, Math.max(a, x)),
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PAS = [1, 5, 10, 50, 100, 500];

// Ce que la salle inspire, selon sa part remplie.
const AMBIANCES = [
  [0, 'Personne ? Vraiment personne ?'],
  [0.05, 'Un concert très, très intime.'],
  [0.15, 'Ça papote au premier rang.'],
  [0.3, 'On commence à se tenir chaud.'],
  [0.45, 'Ça prend forme, doucement.'],
  [0.6, 'La moitié de la salle, à vue d’œil.'],
  [0.78, 'Il va faire chaud là-dedans.'],
  [0.93, 'La queue au bar est interminable.'],
  [0.9999, 'Quelques places, et c’est plein.'],
  [9, 'Plein à craquer !'],
];

export function creerPari(el, { concert, moi, valeur }, { surChange, surValider, surScelle }) {
  const { jauge, gros } = concert,
    calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pari = { montant: 0, complet: false, duree: null, ...valeur },
    choisi = !!valeur,
    scelle = false,
    envoi = false,
    vivant = true;
  let plateau,
    decor,
    tickets,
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
      <p class="pp-attente">La salle ouvre ses portes…</p>
      <div class="pp-haut">
        <div class="pp-chiffre"><div><button type="button" aria-label="Taper le chiffre au clavier"><span class="pp-compteur"></span><span class="pp-sous"></span></button></div></div>
      </div>
      <form class="pp-panneau">
        <fieldset class="pp-durees" hidden><legend>Complet en combien de temps ?</legend>${DUREES.map((d) => `<label><input type="radio" name="duree" value="${d}"><span>${NOM_DUREE[d]}</span></label>`).join('')}</fieldset>
        <p class="pp-mots" aria-live="polite"></p>
        <div class="pp-regle">
          <button type="button" data-pas="-1" aria-label="Un billet de moins">−</button>
          <div class="pp-curseur" tabindex="0" role="slider" aria-label="Billets vendus" aria-valuemin="0" aria-valuemax="${jauge}">
            <div class="pp-rail"><i></i><b><svg viewBox="0 0 44 52" aria-hidden="true"><path d="M2 2h40v18a6 6 0 0 0 0 12v18H2V32a6 6 0 0 0 0-12z"/><path d="M17 20l-6 6 6 6M27 20l6 6-6 6"/></svg></b></div>
          </div>
          <button type="button" data-pas="1" aria-label="Un billet de plus">+</button>
        </div>
        <div class="pp-fait" hidden><strong>C’est sous enveloppe</strong><p></p></div>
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
    { par, places } = echelle(jauge);

  /* ---------- Ce que dit l'interface ---------- */
  const placerCurseur = (part) => curseur.style.setProperty('--v', part.toFixed(4));
  const montrer = () => {
    const part = pari.montant / jauge,
      mot = choisi ? AMBIANCES.find(([p]) => part <= p)[1] : 'Combien de billets, à ton avis ?';
    if (phrase.dataset.mot !== mot) {
      phrase.dataset.mot = mot;
      phrase.innerHTML = `<span>${mot}</span>`;
    }
    phrase.hidden = scelle || pari.complet;
    $('.pp-regle').hidden = scelle;
    if (demo === null) placerCurseur(part);
    durees.hidden = scelle || !pari.complet;
    $('.pp-fait').hidden = !scelle;
    second.hidden = !scelle;
    bouton.hidden = scelle;
    boite.classList.toggle('scelle', scelle);
    compteur.cacher(scelle && !envol);
    compteur.ecrire(pari.complet && !scelle ? 'Complet' : null);
    $('.pp-sous').textContent = scelle ? 'billets, top secret' : `sur ${nb(jauge)} places`;
    const dit = pari.complet
      ? `« complet, ${NOM_DUREE[pari.duree]?.toLowerCase()} »`
      : `${nb(pari.montant)} billet${pari.montant > 1 ? 's' : ''}`;
    $('.pp-fait p').textContent = `Tu as dit ${dit}. Personne ne le saura avant la révélation.`;
    for (const r of durees.querySelectorAll('input')) r.checked = r.value === pari.duree;
    bouton.textContent = envoi
      ? 'On ferme l’enveloppe…'
      : !choisi
        ? 'À toi de remplir la salle'
        : pari.complet
          ? pari.duree
            ? 'Parier « complet »'
            : 'Choisis une durée'
          : `Parier ${nb(pari.montant)}`;
    bouton.disabled = envoi || !choisi || (pari.complet && !pari.duree);
    for (const b of panneau.querySelectorAll('[data-pas]'))
      b.disabled = envoi || (b.dataset.pas < 0 ? pari.montant <= 0 : pari.montant >= jauge);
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
    const montant = borner(Math.round(n), 0, jauge);
    demo = null;
    curseur.classList.remove('demo');
    if (montant === pari.montant && choisi) return;
    const plein = montant === jauge && pari.montant < jauge;
    choisi = true;
    changer({ montant, complet: !!gros && montant === jauge });
    if (plein) feter();
  };

  /* ---------- La salle ---------- */
  const feter = () => {
    if (!heros) return;
    plateau.secousse = calme ? 0 : 1;
    tickets.ola(heros.pos, 16);
    heros.m.jump(1.3);
    if (!calme) confettis.tirer(V(0, decor.soleil.position.y - 3, decor.soleil.position.z + 2), { large: 10 });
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
    const p = plateau.ecran(decor.soleil.position),
      r = decor.R / plateau.upp;
    chiffre.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y - r * 0.06).toFixed(1)}px)`;
    boite.style.setProperty('--r', r.toFixed(1));
    saisie.style.transform = `translate(${p.x}px,${p.y - r * 0.18}px) translate(-50%,-50%)`;
  };
  const pas = (dt) => {
    // Avant le premier geste, la salle montre elle-même comment on joue.
    let n = pari.montant;
    if (demo !== null) {
      demo += dt;
      const u = (demo % 5) / 5;
      n = demo > 15.1 || calme ? 0 : jauge * 0.42 * Math.max(0, Math.sin(borner((u - 0.12) / 0.6, 0, 1) * Math.PI));
      placerCurseur(n / jauge);
    }
    tickets.remplir(Math.ceil(n / par));
    const but = demo === null ? pari.montant : 0,
      d = but - affiche;
    affiche = calme || Math.abs(d) < 0.02 ? but : affiche + d * (1 - Math.exp(-dt * 16));
    compteur.mettre(affiche);
    const plein = pari.montant >= jauge && !scelle;
    tickets.energie += ((plein && !calme ? 0.55 : 0) - tickets.energie) * (1 - Math.exp(-dt * 4));
    rayons += ((plein ? 1 : 0) - rayons) * (1 - Math.exp(-dt * (plein ? 7 : 10)));
    decor.rayons.scale.setScalar(Math.max(0.001, rayons));
    if (!calme) decor.rayons.rotation.z -= dt * 0.12;
    decor.rayons.visible = rayons > 0.02;
    heros.avancer(dt);
    tickets.avancer(dt);
    confettis.avancer(dt);
    if (envol) {
      envol.t += dt;
      const u = Math.min(1, envol.t / 1.15),
        k = borner((u - 0.35) / 0.65, 0, 1) ** 2 * (3 - 2 * borner((u - 0.35) / 0.65, 0, 1)),
        g = envol.env.g,
        cible = V(0, heros.m.top * 0.42, 0.75)
          .multiplyScalar(heros.taille)
          .add(heros.pos);
      g.position.lerpVectors(envol.de, cible, k);
      g.position.y += Math.sin(k * Math.PI) * 1.2;
      g.scale.setScalar((Math.min(1, envol.t / 0.22) * (1 - k) * 3.2 + k) * heros.taille);
      g.rotation.set(-0.1, 0, Math.sin(u * 9) * 0.25 * (1 - u));
      envol.env.ouverte = borner(1 - (envol.t - 0.2) / 0.22, 0, 1);
      if (u === 1) {
        plateau.scene.remove(g);
        envol = null;
        heros.tenir(true);
        chiffre.classList.remove('avale');
        compteur.cacher(true);
        heros.m.poke(0);
        tickets.ola(heros.pos, 13, 0.9);
        adieu = 1.5;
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
    if (calme) {
      heros.tenir(true);
      adieu = 1.2;
      return;
    }
    const env = new Enveloppe();
    env.ouverte = 1;
    chiffre.classList.add('avale');
    envol = { t: 0, env, de: decor.soleil.position.clone().add(V(0, 0, 3)) };
    env.g.position.copy(envol.de);
    plateau.scene.add(env.g);
  };

  /* ---------- Les gestes ---------- */
  // Le curseur : on l'attrape, ou on touche le rail pour l'y amener. Il avance par chiffres ronds, à la taille du doigt ;
  // − et + finissent au billet près.
  const rail = $('.pp-rail'),
    rond = PAS.findLast((p) => p <= jauge / 120) ?? 1;
  let prise = null,
    droit;
  const pencher = (deg) => curseur.style.setProperty('--penche', `${deg.toFixed(1)}deg`);
  const tirer = (e) => {
    const r = rail.getBoundingClientRect(),
      part = borner((e.clientX - prise.ecart - r.left) / r.width, 0, 1);
    pencher(borner((e.clientX - prise.x) * 2.2, -16, 16));
    prise.x = e.clientX;
    clearTimeout(droit);
    droit = setTimeout(pencher, 90, 0);
    regarder(e);
    choisir(part >= 1 ? jauge : Math.min(jauge, Math.round((part * jauge) / rond) * rond));
  };
  curseur.onpointerdown = (e) => {
    if (scelle || envoi) return;
    curseur.setPointerCapture(e.pointerId);
    const r = rail.getBoundingClientRect(),
      ecart = e.clientX - (r.left + (demo === null ? pari.montant / jauge : 0) * r.width),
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
    const p = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: par, PageDown: -par }[e.key];
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? jauge : p && pari.montant + p * (e.shiftKey ? 10 : 1);
    if (n === undefined) return;
    e.preventDefault();
    choisir(n);
  };

  // La salle aussi se touche : elle se remplit jusqu'au siège sous le doigt, et suit si on le déplace.
  let geste = null;
  const viser = (e, partout) => {
    const r = toile.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    let mieux = [partout ? Infinity : 48];
    const ys = decor.sieges.map((s, i) => {
      const p = plateau.ecran({ x: s.x, y: s.y + 0.5, z: s.z }),
        d = Math.hypot(p.x - x, p.y - y);
      if (d < mieux[0]) mieux = [d, i];
      return p.y;
    });
    if (partout && y > Math.max(...ys) + 30) return choisir(0);
    if (partout && y < Math.min(...ys) - 30) return choisir(jauge);
    if (mieux[1] !== undefined) choisir(Math.min(jauge, mieux[1] * par + Math.ceil(par / 2)));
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
    toile.setPointerCapture(e.pointerId);
    geste = { x: e.clientX, y: e.clientY, loin: false };
    viser(e);
  };
  toile.onpointermove = (e) => {
    if (!geste) return;
    geste.loin ||= Math.hypot(e.clientX - geste.x, e.clientY - geste.y) > 8;
    if (!geste.loin) return;
    regarder(e);
    viser(e, true);
  };
  toile.onpointerup = toile.onpointercancel = () => {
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
  $('.pp-chiffre button').onclick = () => {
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
    if (envol) {
      plateau.scene.remove(envol.env.g);
      envol = null;
      chiffre.classList.remove('avale');
    }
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
      decor = creerDecor(plateau.scene, places, { cols: colonnes(places, plateau.W, plateau.H - panneau.offsetHeight, 12.5), fosse: 5.6 });
      tickets = new Tickets(plateau.scene, decor.sieges, { couleur: ink.b, encre: ink.d, cerner: true });
      confettis = new Confettis(plateau.scene, 150);
      heros = new Acteur(plateau.scene, moi.monstre, 1, 1.1);
      heros.m.calm = calme;
      heros.poser(decor.vedette);
      if (!choisi) {
        demo = 0;
        curseur.classList.add('demo');
      }
      const cadrer = () => {
        plateau.marges = { haut: 10, bas: panneau.offsetHeight + 6 };
        plateau.cadrer(decor.vues.salle, 5);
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
      boite.classList.add('pret');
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
      return { plateau, decor, tickets, heros };
    },
  };
}
