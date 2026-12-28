// La révélation, en six temps : le noir, les enveloppes, la salle qui se remplit, le gagnant, la plantade, et toi.
// Tout est écrit comme une partition (`scenario`) : chaque `yield` dit combien de temps on attend avant la suite.
import * as THREE from 'three';
import { pilePoil } from '../jeu.js';
import { NOM_DUREE, enumerer, nb } from '../outils.js';
import { Acteur } from './acteurs.js';
import { Compteur } from './compteur.js';
import { colonnes, creerDecor } from './decor.js';
import { ink, setInk, U } from './encres.js';
import { chargerMonstres } from './moules.js';
import { Plateau } from './plateau.js';
import { Confettis, Tickets } from './tickets.js';

const borner = (x, a, b) => Math.min(b, Math.max(a, x)),
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PLACES = 56;
const TICKETS = ['#c43c40', '#17866f', '#ee9a2a', '#8d78e4']; // un ton sous le fond : les tickets se font oublier derrière les joueurs
const billets = (n) => `${nb(n)} billet${n > 1 ? 's' : ''}`;

// Où chacun s'assoit. Les places suivent l'ordre des paris, moitié selon les chiffres, moitié selon le rang : des paris
// serrés restent lisibles et un pari délirant n'écrase pas les autres. On évite aussi les étiquettes qui se chevauchent.
// `place` et `billet` traduisent un nombre de billets en place, et l'inverse.
export function placer(joueurs, vendus, sieges, pixel = 0.035) {
  const tri = [...joueurs].sort((a, b) => a.pari - b.pari),
    n = tri.length,
    max = Math.max(1, vendus, ...tri.map((j) => j.pari)) * 1.05;
  const large = tri.map((j) => (20 + Math.min(12, j.pseudo.length) * 6.3 + (j.complet ? 7 : String(j.pari).length) * 9) * pixel); // l'étiquette, à l'échelle de la salle
  // On garde à chaque étape les meilleures façons d'asseoir tout le monde jusqu'ici.
  let pistes = [{ cout: 0, pris: [] }];
  tri.forEach((j, i) => {
    const vise = (0.45 * (j.pari / max) + 0.55 * ((i + 0.7) / (n + 0.4))) * PLACES,
      suite = [];
    for (const { cout, pris } of pistes)
      for (let s = (pris.at(-1) ?? -1) + 1; s <= PLACES - n + i; s++) {
        if (Math.abs(s - vise) > 9 && s !== (pris.at(-1) ?? -1) + 1) continue;
        const a = sieges[s];
        let c = cout + Math.abs(s - vise) * 0.5;
        pris.forEach((k, q) => {
          const b = sieges[k],
            dx = Math.abs(a.x - b.x);
          if (a.rang === b.rang && dx < (large[i] + large[q]) / 2) c += 6;
          if (a.rang === b.rang + 1 && dx < 1.9) c += 2.5;
        });
        suite.push({ cout: c, pris: [...pris, s] });
      }
    pistes = suite.sort((a, b) => a.cout - b.cout).slice(0, 80);
  });
  const { pris } = pistes[0];
  const noeuds = [[0, 0]];
  tri.forEach((j, i) => {
    if (j.pari === noeuds.at(-1)[0]) noeuds.at(-1)[1] = pris[i];
    else noeuds.push([j.pari, pris[i]]);
  });
  noeuds.push([Math.max(max, noeuds.at(-1)[0] + 1), PLACES]);
  const passer = (x, de, vers) => {
    let i = 1;
    while (i < noeuds.length - 1 && x > noeuds[i][de]) i++;
    const a = noeuds[i - 1],
      b = noeuds[i],
      l = b[de] - a[de];
    return l ? a[vers] + ((b[vers] - a[vers]) * borner(x - a[de], 0, l)) / l : b[vers];
  };
  return { tri, sieges: pris, place: (v) => passer(v, 0, 1), billet: (p) => passer(p, 1, 0) };
}

export function creerRevelation(el, { concert, vendus, complet, duree, moiId, joueurs, rumeurs = [] }, { surFin }) {
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches,
    n = joueurs.length;
  let vivant = true,
    fini = false,
    plateau,
    decor,
    tickets,
    confettis,
    acteurs = [],
    jeu = null,
    attente = 0,
    v = 0,
    rayons = 0,
    tete = null,
    compte = null,
    pluie = 0;
  el.innerHTML = `
    <div class="pp pp-reveal nuit">
      <canvas aria-hidden="true"></canvas><p class="pp-attente">Les enveloppes arrivent…</p>
      <div class="pp-chiffre" style="visibility:hidden"><div><span class="pp-compteur"></span><span class="pp-sous">billets vendus</span></div></div>
      <div class="pp-tags" aria-hidden="true"></div>
      <div class="pp-entete"><p><b></b><span></span></p><button type="button">Passer</button></div>
      <div class="pp-legende" aria-live="polite"></div>
    </div>`;
  const $ = (s) => el.querySelector(s),
    boite = $('.pp'),
    chiffre = $('.pp-chiffre'),
    tags = $('.pp-tags'),
    legende = $('.pp-legende'),
    compteur = new Compteur($('.pp-compteur'));
  $('.pp-entete b').textContent = concert.artiste;
  $('.pp-entete span').textContent = [concert.salle, concert.ville].filter(Boolean).join(', ');

  const dire = (fort, suite = '', or = false) => {
    if (!fort) return legende.replaceChildren();
    const d = document.createElement('div'),
      s = document.createElement('strong');
    s.textContent = fort;
    d.className = or ? 'fort' : '';
    d.append(s);
    if (suite) {
      const x = document.createElement('span');
      x.textContent = suite;
      d.append(x);
    }
    legende.replaceChildren(d);
  };
  const fin = () => {
    if (fini) return;
    fini = true;
    surFin();
  };
  $('.pp-entete button').onclick = fin;

  /* ---------- Outils de mise en scène ---------- */
  const etiqueter = (a) => {
    const t = (a.tag = document.createElement('div')),
      s = document.createElement('span'),
      b = document.createElement('b');
    t.className = `pp-tag${a.j.id === moiId ? ' moi' : ''}`;
    b.textContent = a.j.complet ? 'Complet' : nb(a.j.pari);
    const nom = document.createElement('em');
    nom.textContent = a.j.pseudo;
    s.append(nom, b);
    t.append(s);
    tags.append(t);
    a.large = s.offsetWidth;
  };
  // La tête : celui dont le pari est le plus proche du compteur, à l'instant.
  const mener = (a) => {
    if (a === tete) return;
    if (tete) tete.tag?.classList.remove('tete');
    tete = a;
    if (!a) return plateau.eclairer(0, null);
    a.tag?.classList.add('tete');
    a.moral = 0;
    a.m.poke(0);
    plateau.eclairer(0, a.coeur, 1.75);
  };
  const proche = (x) => {
    const e = (a) => Math.abs(Math.log((a.j.pari + 10) / (x + 10)));
    return acteurs.reduce((m, a) => (!m || e(a) < e(m) ? a : m), null);
  };
  const nuit = (oui) => {
    plateau.nuitBut = oui ? 1 : 0;
    boite.classList.toggle('nuit', oui);
  };
  const eteindre = () => plateau.spots.forEach((_, i) => plateau.eclairer(i, null));
  // Fait descendre des monstres sur le devant de la scène, sous les projecteurs ; les autres restent à leur place.
  const appeler = (as) => {
    // à plus de quatre, sur plusieurs rangs, en quinconce
    const rangs = Math.ceil(as.length / 4),
      parRang = Math.ceil(as.length / rangs),
      ecart = Math.min(2.9, 12 / parRang);
    as.forEach((a, i) => {
      const k = Math.floor(i / parRang),
        m = Math.min(parRang, as.length - k * parRang),
        x = (i % parRang) - (m - 1) / 2 + (rangs > 1 && m === parRang ? (k % 2 ? 0.2 : -0.2) : 0);
      a.place = decor.sieges[plan.sieges[plan.tri.indexOf(a.j)]];
      a.tag.classList.remove('passe');
      a.tailleBut = as.length > 3 ? 1 : 1.25;
      a.m.root.renderOrder = 1;
      a.aller(V(x * ecart, 0, 3.6 - k * 2.3), 0.85, 3.4);
    });
    if (as.length > 3) plateau.eclairer(0, V(0, 1.4, 3.6), 7);
    else as.forEach((a, i) => plateau.eclairer(i, a.coeur, 2.5));
    plateau.cadrer(decor.avant(Math.max(7.4, parRang * ecart + (rangs > 1 ? 3 : 1.8))), 3.2);
    boite.classList.add('gros-plan');
  };
  // Sous les projecteurs, chacun garde son étiquette ; à plus de trois elles se marchent dessus, on ne laisse que la tienne.
  const montrerTags = (as) =>
    acteurs.forEach((a) => a.tag.classList.toggle('sous', !as.includes(a) || (as.length > 3 && a.j.id !== moiId)));
  const renvoyer = (as) => {
    for (const a of as) {
      a.tailleBut = 0.92;
      a.m.mood = 0;
      a.aller(a.place, 0.8, 3.2);
    }
  };

  /* ---------- La partition ---------- */
  function* scenario() {
    const { tri, place, billet } = plan,
      ordre = tri.map((j) => acteurs.find((a) => a.j === j)),
      vue = decor.vues;
    // 1. Le noir : chacun entre avec son enveloppe.
    dire(
      n > 1 ? `${n} enveloppes, un seul chiffre` : n ? 'Une enveloppe, un seul chiffre' : 'Personne n’a parié',
      n ? '' : 'Mais il y a quand même un chiffre.',
    );
    if (n) plateau.cadrer(vue.scene, 4);
    yield n ? 0.7 : 1.6;
    for (const [i, a] of acteurs.entries()) {
      a.tailleBut = a.sceneTaille;
      a.poser(V(a.marque.x, -2.5, a.marque.z));
      a.aller(a.marque, 0.42, 2.6);
      a.tenir(true);
      yield i === n - 1 ? 0.75 : Math.min(0.13, 1.6 / n);
    }
    // 2. Les masques tombent, du plus petit pari au plus grand.
    if (n) {
      nuit(false);
      dire('On ouvre', 'Du plus frileux au plus optimiste');
      plateau.cadrer(vue.salle, 2.2);
      yield 0.95;
      const rythme = borner(2.4 / n, 0.12, 0.6);
      for (const [i, a] of ordre.entries()) {
        const r = rumeurs.find((x) => x.joueurId === a.j.id);
        a.ouvre = 0;
        a.m.poke(0);
        yield 0.17;
        a.tenir(false);
        a.tailleBut = 0.92;
        etiqueter(a);
        const s = decor.sieges[plan.sieges[i]];
        a.aller(s, 0.62, 2.4);
        a.m.lookTo = { x: 0, y: 0 };
        if (r) {
          yield 0.62;
          nuit(true);
          plateau.eclairer(0, a.coeur, 2);
          dire(`C’était ${a.j.pseudo} !`, `La rumeur disait : « ${r.texte} »`);
          a.m.act = { k: 'frisson', t: 0, d: 0.9, s: 1 };
          yield 2.8;
          nuit(false);
          plateau.eclairer(0, null);
          dire('On ouvre', 'Du plus frileux au plus optimiste');
        }
        yield rythme;
      }
      yield 0.7;
    } else {
      nuit(false);
      plateau.cadrer(vue.salle, 2.2);
      yield 0.8;
    }
    // 3. La salle se remplit. Le compteur ralentit, hésite une fois, puis va au bout.
    dire('Et maintenant, le vrai chiffre');
    chiffre.style.visibility = '';
    chiffre.classList.add('tampon');
    nuit(true);
    plateau.eclairer(1, decor.soleil.position, decor.R * 1.02);
    yield 1.2;
    dire('');
    const pFin = place(vendus),
      depasses = tri.filter((j) => j.pari < vendus).length,
      piege = depasses > 1 ? plan.sieges[depasses - 1] - 0.35 : 0,
      ralentir = (u) => 1 - (1 - u) ** 2.3;
    let de = 0;
    const vers = (p, t, f) => {
      const p0 = de;
      de = p;
      compte = { t: 0, duree: t, f: (u) => (u >= 1 && p === pFin ? vendus : Math.min(vendus, billet(p0 + (p - p0) * f(u)))) };
      return t;
    };
    if (piege > pFin * 0.35 && piege < pFin) {
      yield vers(piege, 4.4, ralentir);
      dire('Ça s’arrête là ?');
      yield 1;
      dire('Non, ça repart !');
      yield vers(pFin, 2.6, (u) => 1 - (1 - u) ** 2.6);
    } else yield vers(pFin, 7, ralentir);
    // 4. Le gagnant.
    v = vendus;
    nuit(false);
    eteindre();
    tickets.energie = calme ? 0 : 0.5;
    chiffre.classList.remove('tampon');
    void chiffre.offsetWidth;
    chiffre.classList.add('tampon');
    if (complet) {
      compteur.ecrire('Complet');
      $('.pp-sous').textContent = 'guichets fermés';
    }
    if (!calme) plateau.secousse = 1.2;
    tickets.ola(V(0, 0, 0), 20);
    dire(
      complet ? 'Complet !' : billets(vendus),
      complet && duree ? NOM_DUREE[duree] : `vendu${vendus > 1 ? 's' : ''}. C’est officiel.`,
    );
    yield 1.4;
    const gagnants = acteurs.filter((a) => a.j.gagnant),
      noms = (as) => enumerer(as.map((a) => a.j.pseudo));
    mener(null);
    if (gagnants.length) {
      const g = gagnants[0].j,
        ecart = Math.abs(g.pari - vendus),
        plein = g.complet && complet,
        pile = !plein && pilePoil(ecart, vendus),
        un = gagnants.length === 1,
        // une égalité peut se jouer de part et d'autre du chiffre : même écart, mais pas tout à fait les mêmes points
        gains = [...new Set(gagnants.map((a) => a.j.points))].map((x) => `+${nb(x)}`).join(' et '),
        distance = plein ? 'complet, avec la bonne durée' : ecart ? `à ${billets(ecart)} près` : 'au billet près';
      acteurs.forEach((a) => {
        a.moral = a.j.gagnant ? 0 : 0.35;
      });
      montrerTags(gagnants);
      nuit(true);
      appeler(gagnants);
      yield 0.95;
      for (const a of gagnants) {
        a.m.mood = 3;
        a.tag.classList.add('tete');
      }
      tickets.energie = calme ? 0 : 0.7;
      fete = true;
      if (!calme) for (const a of gagnants) confettis.tirer(a.pos.clone().add(V(0, 1.2, -2.6)), { large: 5, force: 11 });
      dire(
        pile
          ? 'Pile poil !'
          : un
            ? `${g.pseudo}, le plus proche`
            : gagnants.length === 2
              ? `${noms(gagnants)}, à égalité`
              : gagnants.length === n
                ? 'Tout le monde à égalité !'
                : `${gagnants.length} à égalité !`,
        `${pile || gagnants.length > 2 ? `${noms(gagnants)}, ` : ''}${distance}. ${gains}${un || gains.includes(' ') ? '' : ' chacun'}`,
        true,
      );
      for (let i = 0; i < 3; i++) {
        gagnants.forEach((a) => a.m.jump(1.1));
        yield 0.95;
      }
      renvoyer(gagnants);
    } else if (n) {
      dire('Personne n’avait la bonne durée', 'Le bonus reste dans l’enveloppe.');
      yield 2.4;
    }
    fete = false;
    tickets.energie = 0;
    eteindre();
    // 5. La plantade, et son cône.
    const plantes = acteurs.filter((a) => a.j.plantade && !a.j.gagnant);
    if (plantes.length) {
      const [p] = plantes,
        ecart = Math.abs(p.j.pari - vendus);
      montrerTags(plantes);
      dire('Et la plantade du jour…');
      nuit(true);
      appeler(plantes);
      for (const a of plantes) a.moral = 0;
      yield 1.1;
      for (const a of plantes) {
        a.m.lookTo = { x: 0, y: 0.9 };
        a.m.nextLook = 3;
      }
      yield 0.6;
      for (const a of plantes) {
        a.cone = { y: calme ? 0 : 6, v: 0 };
        a.m.coiffer();
      }
      yield 0.62;
      if (!calme) plateau.secousse = 0.8;
      plantes.forEach((a) => {
        a.moral = 1;
        a.m.lookTo = { x: 0, y: -0.5 };
        a.m.nextLook = 6;
      });
      dire(
        plantes.length > 2 ? `${plantes.length} dans le décor` : noms(plantes),
        plantes.length > 1
          ? `${plantes.length > 2 ? `${noms(plantes)}, ex æquo.` : 'Ex æquo dans le décor.'} Un cône chacun.`
          : `${p.j.complet ? 'avait dit complet' : `avait dit ${nb(p.j.pari)}`}. ${ecart ? `À ${billets(ecart)} près, c’était ça.` : ''}`,
      );
      yield 2.8;
      renvoyer(plantes);
      eteindre();
    }
    // 6. Toi.
    nuit(false);
    const moi = acteurs.find((a) => a.j.id === moiId);
    acteurs.forEach((a) => {
      a.tag.classList.toggle('sous', a !== moi);
      if (!a.j.plantade) a.moral = 0;
    });
    if (moi) appeler([moi]);
    else plateau.cadrer(vue.salle, 2.6);
    eteindre();
    if (moi) {
      const { points, rangAvant: x, rangApres: y } = moi.j,
        r = (k) => (k === 1 ? '1re' : `${k}e`);
      moi.tag.classList.remove('passe', 'tete');
      yield 0.9;
      if (!moi.j.plantade) moi.m.jump(0.9);
      dire(
        `+${nb(points)} point${points > 1 ? 's' : ''} pour toi`,
        !y
          ? ''
          : !x
          ? `Tu entres au classement, à la ${r(y)} place`
          : y < x
            ? `Tu passes de la ${r(x)} à la ${r(y)} place`
            : y > x
              ? `Tu descends de la ${r(x)} à la ${r(y)} place`
              : `Tu restes à la ${r(y)} place`,
        !!y && y < (x ?? 99),
      );
      yield 2.8;
    } else {
      dire(n ? 'La salle se vide' : billets(vendus));
      yield 1.4;
    }
    fin();
  }
  let plan,
    fete = false;

  const pas = (dt) => {
    if (jeu && !fini) {
      attente -= dt;
      while (attente <= 0 && !fini) {
        const { value, done } = jeu.next();
        if (done) {
          jeu = null;
          break;
        }
        attente += value ?? 0;
      }
    }
    if (compte) {
      compte.t += dt;
      const u = Math.min(1, compte.t / compte.duree);
      v = compte.f(u);
      if (u === 1) compte = null;
      suivre();
    }
    compteur.mettre(compte ? v : Math.round(v));
    tickets.remplir(v > 0 ? Math.ceil(complet && v >= vendus ? PLACES : plan.place(v)) : 0);
    const but = fete || (complet && v >= vendus && v > 0) ? 1 : 0;
    rayons += (but - rayons) * (1 - Math.exp(-dt * 6));
    decor.rayons.scale.setScalar(Math.max(0.001, rayons));
    decor.rayons.visible = rayons > 0.02;
    if (!calme) decor.rayons.rotation.z -= dt * 0.14;
    if (fete && !calme && (pluie += dt) > 1.5) {
      pluie = 0;
      confettis.tirer(V(0, 1.2, 1), { large: 8, force: 11 });
    }
    for (const a of acteurs) {
      a.avancer(dt);
      a.coeur.copy(a.pos);
      a.coeur.y += a.m.top * a.taille * (a.cone ? 0.68 : 0.5);
      if (a.ouvre !== undefined && a.env) {
        a.ouvre += dt;
        a.env.ouverte = Math.min(1, a.ouvre / 0.16);
      }
      if (a.cone) {
        const c = a.cone;
        if (c.y > 0 || c.v > 0.4) {
          c.v -= 30 * dt;
          c.y += c.v * dt;
          if (c.y <= 0) {
            c.y = 0;
            c.v = -c.v * 0.24;
            a.m.poke(0.3);
          }
        }
        a.m.cone.position.y = a.m.cone.userData.y + Math.max(0, c.y);
      }
    }
    tickets.avancer(dt);
    confettis.avancer(dt);
    plateau.avancer(dt);
    poser();
  };
  // Pendant que ça monte : qui est dépassé, qui est en tête.
  const suivre = () => {
    for (const a of acteurs) {
      const passe = v > a.j.pari && !(a.j.complet && complet);
      if (passe && !a.passe) {
        a.passe = true;
        a.tag?.classList.add('passe');
        a.moral = 0.9;
        a.m.poke(0);
      }
    }
    if (v > 0) mener(proche(v));
    if (tete) tete.moral = 0;
  };
  const poser = () => {
    const p = plateau.ecran(decor.soleil.position),
      r = decor.R / plateau.upp;
    chiffre.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y - r * 0.04).toFixed(1)}px)`;
    boite.style.setProperty('--r', r.toFixed(1));
    for (const a of acteurs)
      if (a.tag) {
        if (a.cone) a.tete.y += 1.15 * a.taille;
        const e = plateau.ecran(a.tete),
          l = (a.large / 2) * 1.22 + 4;
        a.tag.style.transform = `translate(${borner(e.x, l, plateau.W - l).toFixed(1)}px,${(e.y - 3).toFixed(1)}px)`;
      }
  };

  const pret = chargerMonstres(joueurs.map((j) => j.monstre.type))
    .then(() => {
      if (!vivant) return;
      setInk(concert.palette);
      U.uDot.value = 1.7;
      plateau = new Plateau(boite);
      const cols = colonnes(PLACES, plateau.W, plateau.H - 190, 14),
        RANG = Math.round(cols * 0.62);
      decor = creerDecor(plateau.scene, PLACES, { cols, fosse: 7, soleilA: 6.3, nu: true, ombre: 1536 });
      plan = placer(
        joueurs,
        vendus,
        decor.sieges,
        Math.max((decor.largeur + 0.3) / plateau.W, decor.vues.salle.h / (plateau.H - 190)) * (plateau.W >= 760 ? 1.3 : 1),
      );
      tickets = new Tickets(plateau.scene, decor.sieges, {
        taille: 0.85,
        couleur: TICKETS[concert.palette] ?? TICKETS[0],
        encre: ink.d,
        libres: new Set(plan.sieges),
      });
      confettis = new Confettis(plateau.scene, 160);
      // Sur scène, en quinconce, les plus hauts derrière.
      const rangees = Math.max(1, Math.ceil(n / RANG));
      acteurs = joueurs.map((j, i) => {
        const a = new Acteur(plateau.scene, j.monstre, i + 1, 0.001),
          k = Math.floor(i / RANG),
          m = k === rangees - 1 ? n - k * RANG : RANG,
          x = (i % RANG) - (m - 1) / 2;
        a.j = j;
        a.coeur = V();
        a.m.calm = calme;
        a.sceneTaille = 0.95;
        a.marque = V((x + (rangees > 1 && k % 2 ? 0.25 : -0.25 * (rangees > 1))) * 2.3, 0, 0.7 + (rangees - 1 - k) * 2.1);
        a.marque.z += Math.abs(x) * 0.12;
        a.tailleBut = 0.001;
        a.poser(V(a.marque.x, -40, a.marque.z));
        return a;
      });
      const vue = { ...decor.vues.scene };
      plateau.nuit = plateau.nuitBut = 1;
      const cadrer = () => {
        plateau.marges = { haut: 62, bas: Math.max(126, plateau.H * 0.15) };
        plateau.but ??= vue;
        plateau.cadrer(plateau.but, plateau.raideur);
      };
      plateau.surTaille = cadrer;
      cadrer();
      plateau.cadrer(decor.vues.salle, 3);
      plateau.couper();
      pas(0);
      plateau.chauffer();
      boite.classList.add('pret');
      jeu = scenario();
      if (!window.__film) plateau.lancer(pas);
    })
    .catch((e) => {
      console.error(e);
      if (vivant) {
        $('.pp-attente').textContent = 'La 3D n’a pas pu se charger. Le résultat est juste derrière.';
        $('.pp-entete button').textContent = 'Voir le résultat';
      }
    });

  return {
    detruire() {
      vivant = false;
      fini = true;
      for (const a of acteurs) a.detruire();
      plateau?.detruire();
      el.replaceChildren();
    },
    pret,
    pas,
    dessiner: () => plateau.dessiner(),
    get interne() {
      return { plateau, decor, tickets, acteurs };
    },
  };
}
