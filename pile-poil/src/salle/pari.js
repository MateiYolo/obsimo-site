// Le pari : on fait glisser le doigt, la salle se remplit, et notre monstre court en tête de la foule.
import * as THREE from 'three';
import { DUREES, NOM_DUREE, nb } from '../outils.js';
import { Acteur, Enveloppe } from './acteurs.js';
import { Compteur } from './compteur.js';
import { colonnes, creerDecor, echelle } from './decor.js';
import { ink, setInk, U } from './encres.js';
import { Confettis, Foule } from './foule.js';
import { pairs } from './monstres.js';
import { chargerFoule, chargerMonstres } from './moules.js';
import { Plateau } from './plateau.js';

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
    foule,
    heros,
    confettis,
    envol = null,
    demo = null,
    affiche = 0,
    rayons = 0,
    siege = -1,
    adieu = null,
    brut = pari.montant;

  pari.montant = brut = Math.min(jauge, pari.montant); // la jauge a pu baisser depuis
  el.innerHTML = `
    <div class="pp pp-pari" style="--haut:${Math.max(0, Math.round(el.getBoundingClientRect().top + scrollY))}px">
      <canvas tabindex="0" role="slider" aria-label="Billets vendus" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="${jauge}"></canvas>
      <p class="pp-attente">La salle ouvre ses portes…</p>
      <div class="pp-haut">
        <div class="pp-chiffre"><div><button type="button" aria-label="Taper le chiffre au clavier"><span class="pp-compteur"></span><span class="pp-sous"></span></button></div></div>
        <p class="pp-aide">Glisse vers le haut pour remplir la salle</p>
      </div>
      <form class="pp-panneau">
        <div class="pp-regle"><button type="button" data-pas="-1" aria-label="Un billet de moins">−</button><p aria-live="polite"></p><button type="button" data-pas="1" aria-label="Un billet de plus">+</button></div>
        <fieldset class="pp-durees" hidden><legend>Complet en combien de temps ?</legend>${DUREES.map((d) => `<label><input type="radio" name="duree" value="${d}"><span>${NOM_DUREE[d]}</span></label>`).join('')}</fieldset>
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
    phrase = $('.pp-regle p'),
    durees = $('fieldset'),
    bouton = $('.gros-bouton'),
    second = $('.pp-second'),
    erreur = $('.erreur'),
    saisie = $('.pp-saisie'),
    aide = $('.pp-aide');
  const compteur = new Compteur($('.pp-compteur')),
    { par, places } = echelle(jauge);

  /* ---------- Ce que dit l'interface ---------- */
  const montrer = () => {
    const part = pari.montant / jauge,
      mot = AMBIANCES.find(([p]) => part <= p)[1];
    if (phrase.dataset.mot !== mot) {
      phrase.dataset.mot = mot;
      phrase.innerHTML = `<span>${mot}</span>`;
    }
    $('.pp-regle').hidden = scelle || pari.complet;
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
    toile.setAttribute('aria-valuenow', pari.montant);
    toile.setAttribute('aria-valuetext', pari.complet ? 'Complet' : `${pari.montant} billets`);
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
    aide.classList.add('parti');
    if (montant === pari.montant && choisi) return;
    const plein = montant === jauge && pari.montant < jauge;
    choisi = true;
    changer({ montant, complet: !!gros && montant === jauge });
    if (plein) feter();
  };

  /* ---------- La salle ---------- */
  const placeDe = (n) => borner(Math.floor(n / par), 0, places - 1);
  const feter = () => {
    if (!heros) return;
    plateau.secousse = calme ? 0 : 1;
    foule.ola(heros.pos, 16);
    heros.m.jump(1.3);
    if (!calme) confettis.tirer(V(0, decor.soleil.position.y - 3, decor.soleil.position.z + 2), { large: 10 });
  };
  const remplir = (n, plein) => {
    foule.remplir(plein ? places : placeDe(n));
    const s = placeDe(n);
    if (s === siege) return;
    const d = decor.sieges[s],
      loin = Math.min(6, Math.hypot(d.x - heros.pos.x, d.y - heros.pos.y));
    heros.aller(d, 0.2 + loin * 0.035, 0.35 + loin * 0.16);
    siege = s;
    heros.m.lookTo = { x: borner(d.x * -0.1, -0.5, 0.5), y: 0.1 };
    heros.m.nextLook = 1;
  };
  const poserChiffre = () => {
    const p = plateau.ecran(decor.soleil.position),
      r = decor.R / plateau.upp;
    chiffre.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y - r * 0.24).toFixed(1)}px)`;
    boite.style.setProperty('--r', r.toFixed(1));
    saisie.style.transform = `translate(${p.x}px,${p.y - r * 0.3}px) translate(-50%,-50%)`;
  };
  const pas = (dt) => {
    // Avant le premier geste, la salle montre elle-même comment on joue.
    let n = pari.montant;
    if (demo !== null) {
      demo += dt;
      const u = (demo % 5) / 5;
      n = demo > 15.1 || calme ? 0 : jauge * 0.42 * Math.max(0, Math.sin(borner((u - 0.12) / 0.6, 0, 1) * Math.PI));
    }
    remplir(n, false);
    const but = demo === null ? pari.montant : 0,
      d = but - affiche;
    affiche = calme || Math.abs(d) < 0.02 ? but : affiche + d * (1 - Math.exp(-dt * 16));
    compteur.mettre(affiche);
    const plein = pari.montant >= jauge && !scelle;
    foule.energie += ((plein && !calme ? 0.55 : 0) - foule.energie) * (1 - Math.exp(-dt * 4));
    rayons += ((plein ? 1 : 0) - rayons) * (1 - Math.exp(-dt * (plein ? 7 : 10)));
    decor.rayons.scale.setScalar(Math.max(0.001, rayons));
    if (!calme) decor.rayons.rotation.z -= dt * 0.12;
    decor.rayons.visible = rayons > 0.02;
    heros.avancer(dt);
    foule.avancer(dt);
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
        foule.ola(heros.pos, 13, 0.9);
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
  let geste = null;
  const billetsParPixel = () => {
    const s = decor.sieges,
      h = Math.max(140, plateau.ecran(s[0]).y - plateau.ecran(s[places - 1]).y);
    return jauge / h;
  };
  toile.onpointerdown = (e) => {
    if (scelle || envoi || !heros) return;
    toile.setPointerCapture(e.pointerId);
    geste = { y: e.clientY, t: e.timeStamp, v: 0.2, m: 0 };
    brut = demo === null ? pari.montant : 0;
    boite.classList.add('tire');
  };
  // Un geste vif remplit la salle à la vitesse du doigt, un geste lent règle au billet près.
  toile.onpointermove = (e) => {
    if (!geste) return;
    const dy = geste.y - e.clientY,
      dt = Math.max(1, e.timeStamp - geste.t);
    geste.y = e.clientY;
    geste.t = e.timeStamp;
    geste.m += Math.abs(dy);
    if (geste.m < 5) return;
    geste.v += (Math.abs(dy) / dt - geste.v) * 0.4;
    const vif = borner((geste.v - 0.03) / 0.24, 0, 1);
    brut = borner(brut + dy * billetsParPixel() * (0.1 + 0.9 * vif), 0, jauge);
    const rond = vif > 0.6 ? (PAS.findLast((p) => p <= jauge / 120) ?? 1) : 1;
    let n = Math.round(brut / rond) * rond;
    if (gros && brut > jauge * 0.985) n = jauge;
    choisir(n);
  };
  const lacher = (e) => {
    if (!geste) return;
    if (e.type === 'pointerup' && geste.m < 5) toucher(e);
    geste = null;
    boite.classList.remove('tire');
  };
  toile.onpointerup = toile.onpointercancel = lacher;
  // Toucher une place : le monstre y saute directement.
  const toucher = (e) => {
    const r = toile.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    let mieux = [48];
    decor.sieges.forEach((s, i) => {
      const p = plateau.ecran({ x: s.x, y: s.y + 0.7, z: s.z }),
        d = Math.hypot(p.x - x, p.y - y);
      if (d < mieux[0]) mieux = [d, i];
    });
    if (mieux[1] === undefined) return;
    if (mieux[1] === siege && choisi) heros.m.poke((x - r.width / 2) / 200);
    else choisir(Math.min(jauge - 1, mieux[1] * par + Math.ceil(par / 2) - (par === 1 ? 1 : 0)));
  };
  toile.onkeydown = (e) => {
    const p = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: par, PageDown: -par }[e.key];
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? jauge : p && pari.montant + p * (e.shiftKey ? 10 : 1);
    if (n === undefined) return;
    e.preventDefault();
    choisir(n);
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
  if (choisi) aide.classList.add('parti');
  const pret = Promise.all([chargerFoule(), chargerMonstres([moi.monstre.type])])
    .then(([moules]) => {
      if (!vivant) return;
      setInk(concert.palette);
      U.uDot.value = 1.7;
      plateau = new Plateau(boite);
      decor = creerDecor(plateau.scene, places, { cols: colonnes(places, plateau.W, plateau.H - panneau.offsetHeight, 11.5) });
      const [corps] = pairs()[moi.monstre.couleur]; // notre monstre reste seul de sa couleur
      foule = new Foule(plateau.scene, moules, decor.sieges, {
        couleurs: [ink.a, ink.b, ink.d, ink.a, ink.b].filter((c) => c !== corps),
      });
      confettis = new Confettis(plateau.scene, 150);
      heros = new Acteur(plateau.scene, moi.monstre, 1, 0.98);
      heros.m.calm = calme;
      siege = placeDe(pari.montant);
      heros.poser(decor.sieges[siege]);
      if (!choisi) demo = 0;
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
      return { plateau, decor, foule, heros };
    },
  };
}
