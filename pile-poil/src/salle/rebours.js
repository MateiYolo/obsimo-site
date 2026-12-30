// La révélation : le chiffre d'abord, puis les joueurs du dernier au premier, une affiche chacun. Les deux meilleurs
// finissent face à face, et une finale les départage (finales.js).
// `scenario` se lit de haut en bas ; chaque `await dormir(s)` dit combien de temps on laisse regarder.
import { gage } from '../../server/accessoires.js';
import { pilePoil } from '../jeu.js';
import { enumerer, nb, NOM_DUREE, ordinal, pluriel } from '../outils.js';
import { FONDS } from '../palettes.js';
import { Compteur } from './compteur.js';
import { FINALES } from './finales.js';
import { hasard } from './hasard.js';
import { ouvrirMonstre, portraits } from './index.js';
import './rebours.css';

const borner = (x, a, b) => Math.min(b, Math.max(a, x)),
  proteger = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`),
  rangF = (k) => (k === 1 ? '1re' : `${k}e`);
// Les encres du corps de chaque couleur de monstre (`pairs` dans monstres.js).
const CORPS = [['a', 'd'], ['b', 'd'], ['p', 'bg'], ['d', 'a'], ['bg', 'p'], ['b', 'a']];
// Crabe, serpentin, échasse : leurs pattes ou leur queue prennent toute la largeur.
const LARGES = [8, 9, 11];
// Ce qui tombe sur le plus loin, en dessin plat : des formes remplies, puis le même tracé au trait. [encre, tracé],
// x : la première encre qui se voit sur l'affiche.
const OBJETS = {
  cone: [['x', 'M8 92h84v14H8zM41 6h18l24 86H17z'], ['p', 'M34 32h32l7 24H27z']],
  seau: [['x', 'M26 22h48l10 74H16z'], ['p', 'M23 46h54l3 20H20z'], ['x', 'M10 94h80v12H10z']],
  casserole: [['d', 'M84 56h50v11H84z'], ['x', 'M16 44h68v52H16z'], ['x', 'M10 94h80v12H10z']],
  ventouse: [['p', 'M44 4h12v64H44z'], ['x', 'M42 62h16c2 14 30 12 32 44H10c2-32 30-30 32-44z']],
};
const dessinGage = (id, encre) => `<svg class="rb-gage" viewBox="0 0 100 110" aria-hidden="true" stroke="var(--d)" stroke-width="4" stroke-linejoin="round">${OBJETS[id].map(([e, d]) => `<path d="${d}" fill="var(--${e === 'x' ? encre : e})"/>`).join('')}</svg>`;

export function creerRebours(el, { concert, vendus, complet, duree, moiId, joueurs, finale: nomFinale = 'projecteur' }, { surFin, surGagnant }) {
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches,
    palette = concert.palette;
  let vivant = true,
    fini = false,
    passer = null, // toucher l'écran abrège l'attente en cours
    monstres = [];
  // Les ex aequo partagent une affiche. Du meilleur au pire.
  // « Complet » sans la bonne durée rapporte la même chose quelle que soit la durée annoncée.
  const groupes = [],
    memeDuree = (a, b) => a.duree === b.duree || (complet && a.complet && b.complet && a.duree !== duree && b.duree !== duree);
  for (const j of joueurs) {
    const g = groupes.at(-1);
    if (g && g[0].points === j.points && g[0].pari === j.pari && memeDuree(g[0], j) && g[0].gagnant === j.gagnant) g.push(j);
    else groupes.push([j]);
  }
  const rangDe = (g) => 1 + joueurs.filter((j) => j.points > g[0].points).length,
    noms = (g) => proteger(enumerer(g.map((j) => (j.id === moiId ? 'toi' : j.pseudo)))).replace(/^toi/, 'Toi'),
    aMoi = (g) => g.some((j) => j.id === moiId),
    fond = (j) => `var(--${FONDS[j.monstre.couleur]})`,
    ditPari = (j) => (j.complet ? 'Complet' : nb(j.pari)),
    enTemps = ([j, ...autres]) => (j.complet && j.duree && autres.every((x) => x.duree === j.duree) ? `<small>${NOM_DUREE[j.duree]}</small>` : ''),
    // Complet, et quelqu'un a la bonne durée : on la garde pour la finale.
    secret = complet && duree && groupes.length > 1 && groupes[0][0].complet && groupes[0][0].duree === duree;

  el.innerHTML = `<div class="rb">
    <div class="rb-scene"></div>
    <header><p class="rb-vendus"><strong></strong><span>${complet ? '' : `billet${vendus > 1 ? 's' : ''} vendu${vendus > 1 ? 's' : ''}`}</span></p><button type="button">Passer</button></header>
    <section class="rb-chiffre"><p class="rb-qui"><b>${proteger(concert.artiste)}</b>${proteger([concert.salle, concert.ville].filter(Boolean).join(', '))}</p>
      <div><span class="pp-compteur"></span></div><p class="rb-sous">Combien de billets vendus ?</p></section>
    <ol class="rb-file" aria-hidden="true">${joueurs.map((_, i) => `<li><i>${i + 1}</i></li>`).join('')}</ol>
    <p class="invisible" aria-live="polite"></p></div>`;
  const $ = (s) => el.querySelector(s),
    boite = $('.rb'),
    scene = $('.rb-scene'),
    file = $('.rb-file'),
    intro = $('.rb-chiffre'),
    annoncer = (t) => ($('[aria-live]').textContent = t);
  const fin = () => {
    if (fini) return;
    fini = true;
    surFin();
  };
  $('header button').onclick = fin;
  scene.onclick = () => passer?.();

  // Des promesses qui ne finissent jamais une fois l'écran quitté : le scénario s'arrête là, tout simplement.
  const dormir = (s, abregeable) =>
    new Promise((ok) => {
      const suite = () => {
        clearTimeout(t);
        passer = null;
        if (vivant && !fini) ok();
      };
      const t = setTimeout(suite, s * 1000);
      if (abregeable) passer = suite;
    });
  const animer = (duree, f) =>
    new Promise((ok) => {
      const t0 = performance.now();
      const tour = (t) => {
        if (!vivant || fini) return;
        const u = borner((t - t0) / duree / 1000, 0, 1);
        f(u);
        if (u < 1) requestAnimationFrame(tour);
        else ok();
      };
      requestAnimationFrame(tour);
    });
  const bouger = (e, images, duree, easing = 'cubic-bezier(.2, 1.3, .4, 1)', fill = 'backwards') => e.animate(images, { duration: calme ? 1 : duree, easing, fill });
  const secouer = (f = 1) => {
    if (!calme) boite.animate([0, 7, -6, 4, -2, 0].map((x, i) => ({ transform: `translate(${x * f}px, ${(i % 2 ? -x : x) * 0.6 * f}px)` })), { duration: 320 });
  };
  const confettis = () => {
    if (calme) return;
    const encres = ['--a', '--b', '--p', '--d', '--bg'],
      c = document.createElement('div');
    c.className = 'rb-confettis';
    boite.append(c);
    const { width: L, height: H } = boite.getBoundingClientRect();
    for (let i = 0; i < 70; i++) {
      const p = c.appendChild(document.createElement('i')),
        cote = i % 2 ? 1 : -1,
        x = -cote * L * (0.15 + Math.random() * 0.75),
        y = -H * (0.35 + Math.random() * 0.5),
        r = Math.random() * 900 - 450;
      p.style.cssText = `background:var(${encres[i % 5]});${cote > 0 ? 'right' : 'left'}:-12px;width:${8 + (i % 3) * 4}px`;
      p.animate(
        [
          { transform: 'none', easing: 'cubic-bezier(.1, .7, .4, 1)' },
          { transform: `translate(${x}px, ${y}px) rotate(${r}deg)`, offset: 0.35, easing: 'cubic-bezier(.5, 0, .9, .6)' },
          { transform: `translate(${x * 1.15}px, ${H * 0.5}px) rotate(${r * 2.4}deg)` },
        ],
        { duration: 2600 + Math.random() * 1400, delay: Math.random() * 250, fill: 'both' },
      );
    }
    setTimeout(() => c.remove(), 4600);
  };

  // Les encres où ce monstre se détache : jamais celles de son corps ni de son motif.
  const libres = (j) => ['b', 'a', 'p', 'bg'].filter((e) => !CORPS[j.monstre.couleur].includes(e));

  // Les portraits se préparent un par un, dans l'ordre où ils passeront.
  // Le plus loin laisse son chapeau : un autre objet va lui tomber dessus.
  const sansChapeau = (g) => g[0].plantade && groupes.length > 2;
  const photos = new Map();
  for (const g of [...groupes].reverse())
    for (const j of g) photos.set(j, portraits([sansChapeau(g) ? { ...j.monstre, tete: null } : j.monstre], { palette, taille: 300 }).then((r) => r?.[0], () => null));
  const image = (j, url) => (url ? `<img src="${url}" alt="" draggable="false">` : '');

  const ecart = (j) => Math.abs(j.pari - vendus);

  function ranger(g, urls) {
    const r = groupes.slice(0, groupes.indexOf(g)).flat().length;
    g.forEach((j, i) => {
      const li = file.children[r + i];
      li.className = `rb-plein${j.id === moiId ? ' moi' : ''}`;
      li.style.setProperty('--fond', fond(j));
      li.innerHTML = image(j, urls[i]);
      bouger(li, [{ transform: 'translateY(-26px) scale(1.7)' }, { transform: 'none' }], 380);
    });
  }

  let penche = 1;
  async function poserAffiche(g, { dernier } = {}) {
    const urls = await Promise.all(g.map((j) => photos.get(j)));
    if (!vivant || fini) return;
    const j = g[0],
      k = rangDe(g),
      a = document.createElement('article');
    a.className = `rb-affiche${aMoi(g) ? ' moi' : ''}`;
    a.style.setProperty('--fond', fond(j));
    penche = -penche;
    a.style.rotate = `${penche * (1 + (k % 3) * 0.7)}deg`;
    a.innerHTML = `<b class="rb-rang">${k}<sup>${k === 1 ? 'er' : 'e'}</sup></b>${aMoi(g) ? '<em>Toi</em>' : ''}
      <div class="rb-tetes n${Math.min(3, g.length)}">${g.slice(0, 3).map((x) => `<span>${image(x, urls[g.indexOf(x)])}${dernier ? dessinGage(gage(concert.id), FONDS[x.monstre.couleur] === 'a' ? 'b' : 'a') : ''}</span>`).join('')}</div>
      <div class="rb-texte"><h2>${noms(g)}</h2><p>Pari : <b>${ditPari(j)}</b>${enTemps(g)}</p></div>`;
    scene.append(a);
    bouger(a, [{ transform: `translateY(60%) rotate(${penche * 14}deg) scale(1.1)`, opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: 'none' }], 420);
    bouger(a.querySelector('.rb-tetes'), [{ transform: 'translateY(45%) scale(1.1, .7)' }, { transform: 'translateY(-4%) scale(.95, 1.06)', offset: 0.6 }, { transform: 'none' }], 620, 'ease-out');
    while (scene.children.length > 4) scene.firstChild.remove();
    ranger(g, urls);
    annoncer(`${ordinal(k)} : ${enumerer(g.map((x) => x.pseudo))}, pari ${ditPari(j)}`);
  }

  const vivre = (span, j, humeur, url, voisin) => {
    // Le portrait tient la place tant que le monstre animé n'est pas prêt.
    span.innerHTML = image(j, url);
    const m = ouvrirMonstre(span, { monstre: j.monstre, palette, humeur, voisin }, { surPret: () => span.querySelector('img')?.remove() });
    if (m) monstres.push(m);
    return m;
  };

  async function scenario() {
    // 1. Le chiffre
    const compteur = new Compteur($('.pp-compteur'));
    compteur.mettre(0);
    compteur.cacher(true);
    await Promise.all([dormir(1.7), Promise.race([Promise.all(groupes.at(-1)?.map((j) => photos.get(j)) ?? []), dormir(6)])]);
    if (complet) {
      compteur.ecrire('Complet');
      compteur.cacher(false);
    } else {
      compteur.cacher(false);
      $('.rb-sous').textContent = 'billets vendus';
      await dormir(0.5);
      const chiffres = String(vendus).length;
      await animer(borner(1.6 + chiffres * 0.45, 2, 4), (u) => {
        const x = vendus * (1 - (1 - u) ** 3.2);
        compteur.mettre(u === 1 ? vendus : x);
      });
    }
    intro.classList.add('tombe');
    secouer(1.4);
    const paris = joueurs.filter((j) => !j.complet).map((j) => j.pari),
      tous = paris.length > 1 && paris.length === joueurs.length;
    $('.rb-sous').textContent = complet
      ? `Tous les billets sont partis${duree && !secret ? `, ${NOM_DUREE[duree].toLowerCase()}` : ''}`
      : tous && vendus > Math.max(...paris)
        ? 'billets vendus. Tout le monde a parié trop bas !'
        : tous && vendus < Math.min(...paris)
          ? 'billets vendus. Tout le monde a parié trop haut !'
          : `billet${vendus > 1 ? 's' : ''} vendu${vendus > 1 ? 's' : ''}`;
    annoncer(complet ? 'Complet' : pluriel(vendus, 'billet') + ' vendus');
    await dormir(complet || tous ? 2.2 : 1.8);
    if (!groupes.length) return dormir(1.5).then(fin);
    $('.rb-sous').textContent = joueurs.length > 1 ? groupes.length < 3 ? (complet ? 'Qui l’avait vu venir ?' : 'Qui est le plus proche ?') : complet ? 'Qui l’avait vu venir ? On commence par le plus loin.' : 'Qui est le plus proche ? On commence par le plus loin.' : '';
    await dormir(joueurs.length > 1 ? 1.7 : 0);
    // Il file se ranger en haut, où il reste jusqu'au bout.
    const petit = $('.rb-vendus strong'),
      grand = $('.rb-chiffre > div');
    petit.textContent = complet ? 'Complet' : nb(vendus);
    boite.classList.add('compte');
    const [p, q] = [petit, grand].map((e) => e.getBoundingClientRect());
    bouger(petit, [{ transform: `translate(${q.left + q.width / 2 - p.left - p.width / 2}px, ${q.top + q.height / 2 - p.top - p.height / 2}px) scale(${q.height / p.height})` }, { transform: 'none' }], 480, 'cubic-bezier(.5, 0, .2, 1)');
    await dormir(0.35);

    // 2. Du dernier au troisième
    const reste = groupes.slice(2).reverse(),
      rythme = borner(12 / Math.max(1, reste.length), 0.7, 1.35);
    for (const [i, g] of reste.entries()) {
      const dernier = i === 0 && g[0].plantade,
        podium = i === reste.length - 1 && reste.length > 1;
      await poserAffiche(g, { dernier });
      if (dernier) {
        await dormir(0.55);
        secouer(0.8);
      }
      await dormir((dernier ? 1.7 : podium ? 1.9 : rythme) + (aMoi(g) ? 0.7 : 0), true);
    }

    // 3. Le face-à-face
    const finale = groupes.slice(0, 2),
      [g1, g2] = finale;
    const urls = await Promise.all(finale.map((g) => Promise.all(g.map((j) => photos.get(j)))));
    if (!vivant || fini) return;
    // Le plus petit pari toujours en premier : la place ne trahit rien.
    const ordre = [...finale].sort((a, b) => a[0].pari - b[0].pari || (a[0].pseudo < b[0].pseudo ? -1 : 1)),
      duel = document.createElement('div'),
      camps = new Map();
    duel.className = `rb-duel${g2 ? { podium: ' marches', paris: ' voile' }[nomFinale] ?? '' : ''}`;
    // Deux camps, deux encres différentes, et une troisième pour les rayons du gagnant.
    const encre = new Map([[ordre[0], FONDS[ordre[0][0].monstre.couleur]]]);
    if (ordre[1]) encre.set(ordre[1], libres(ordre[1][0]).find((e) => e !== encre.get(ordre[0])));
    // Chacun attend à sa façon, tirée au sort : elle ne dit rien du gagnant.
    const caracteres = ['nerveux', 'assure', 'inquiet', 'curieux'],
      rnd = hasard(concert.id * 53 + 11);
    for (let i = 3; i; i--) {
      const k = Math.floor(rnd() * (i + 1));
      [caracteres[i], caracteres[k]] = [caracteres[k], caracteres[i]];
    }
    const cote = nomFinale === 'podium' || matchMedia('(min-width: 760px) and (orientation: landscape)').matches;
    let tire = 0;
    for (const [n, g] of ordre.entries()) {
      const c = document.createElement('section'),
        sens = n ? -1 : 1; // l'autre est à sa droite ou à sa gauche, dessous ou dessus
      c.className = 'rb-camp';
      c.style.setProperty('--fond', `var(--${encre.get(g)})`);
      c.style.setProperty('--rayon', `var(--${libres(g[0]).find((e) => e !== encre.get(g)) ?? 'p'})`);
      c.innerHTML = `<i class="rb-rayons"></i><div class="rb-vifs n${Math.min(3, g.length)}">${g.slice(0, 3).map((j) => `<span${LARGES.includes(j.monstre.type) ? ' class="rb-large"' : ''}></span>`).join('')}</div>
        <div class="rb-texte"><h2>${noms(g)}</h2><p${g[0].complet ? ' class="rb-mot"' : ''}>Pari : <b>${ditPari(g[0])}</b>${enTemps(g)}</p></div><b class="rb-second">2<sup>e</sup></b>`;
      const vifs = [...c.querySelectorAll('.rb-vifs span')].map((s, i) => vivre(s, g[i], g2 ? caracteres[tire++ % 4] : 'fier', urls[finale.indexOf(g)][i], cote ? { x: 0.95 * sens, y: 0 } : { x: 0.2, y: -0.8 * sens }));
      camps.set(g, { c, vifs });
      duel.append(c);
    }
    const bandeau = document.createElement('p');
    bandeau.className = 'rb-bandeau';
    const demander = (t) => {
      bandeau.innerHTML = `<span>${t}</span>`;
      bouger(bandeau.firstChild, [{ transform: 'translateY(60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260);
      annoncer(bandeau.textContent);
    };
    scene.append(duel);
    const G = camps.get(g1);
    if (g2) {
      duel.children[0].after(bandeau);
      boite.classList.add('finale');
      const debout = getComputedStyle(duel).flexDirection === 'column';
      ordre.forEach((g, i) => bouger(camps.get(g).c, [{ transform: `translate${debout ? 'Y' : 'X'}(${i ? 100 : -100}%)` }, { transform: 'none' }], 460, 'cubic-bezier(.3, 0, .1, 1)'));
      demander('Plus que deux !');
      await dormir(0.4);
      secouer(1.2);
      await dormir(1.6);
      await FINALES[nomFinale]({ duel, camps, ordre, g1, g2, demander, dormir, animer, bouger, secouer, noms, vendus, complet, bonneDuree: !!secret, r: hasard(concert.id * 97 + vendus) });
    }

    // 4. Le gagnant prend toute la place
    const gagne = g1[0].gagnant,
      j = g1[0],
      pile = gagne && !j.complet && pilePoil(ecart(j), vendus);
    G.c.classList.add('gagne');
    const debout = getComputedStyle(duel).flexDirection === 'column',
      premier = duel.firstChild === G.c;
    duel.classList.add('fini');
    if (g2) bouger(G.c, [{ clipPath: `inset(${debout ? (premier ? '0 0 50% 0' : '50% 0 0 0') : premier ? '0 50% 0 0' : '0 0 0 50%'})` }, { clipPath: 'inset(0)' }], 420, 'cubic-bezier(.4, 0, .1, 1)');
    boite.classList.add('finale');
    secouer(1.6);
    const seulMoi = aMoi(g1) && g1.length === 1,
      mieux = joueurs.length > 2 && g1.length === joueurs.length;
    G.c.querySelector('.rb-texte').innerHTML = `${pile ? '<em>Pile poil !</em>' : ''}<h2>${
      mieux ? `Tout le monde ${gagne ? 'gagne' : 'finit 1er'}` : seulMoi ? `Tu ${gagne ? 'gagnes' : 'finis 1er'}` : `${noms(g1)} ${gagne ? (aMoi(g1) ? 'gagnez' : g1.length > 1 ? 'gagnent' : 'gagne') : g1.length > 1 ? 'sont 1ers' : 'finit 1er'}`
    } !</h2><p>Pari : <b>${ditPari(j)}</b>${complet ? (duree && j.complet && j.duree === duree ? `<br>${NOM_DUREE[duree]}, c’est la bonne durée` : '') : `<br>pour <b>${nb(vendus)}</b> ${vendus > 1 ? 'vendus' : 'vendu'}`}</p><p class="rb-gain">+${pluriel(j.points, 'point')}${g1.length > 1 ? ' chacun' : ''}</p>${j.bonus ? `<p class="rb-bonus">dont ${j.bonus} pour ${!complet || !j.complet ? 'le plus proche' : j.duree === duree ? 'la bonne durée' : 'avoir dit complet'}</p>` : ''}`;
    surGagnant?.();
    bouger(G.c.querySelector('.rb-texte'), [{ transform: 'scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], 420);
    G.vifs.forEach((m) => m?.changer({ humeur: 'content' }));
    if (gagne) confettis();
    ranger(g1, urls[0]);
    if (g2) ranger(g2, urls[1]);
    annoncer(G.c.querySelector('h2').textContent);
    await dormir(2.6);

    // 5. Toi
    const moi = joueurs.find((x) => x.id === moiId),
      pied = document.createElement('div');
    pied.className = 'rb-pied';
    let texte = '';
    if (moi) {
      const { rangAvant: a, rangApres: b } = moi,
        place = !b ? '' : !a ? `Tu entres au classement, à la ${rangF(b)} place.` : b < a ? `Au classement, tu passes de la ${rangF(a)} à la ${rangF(b)} place.` : b > a ? `Au classement, tu descends de la ${rangF(a)} à la ${rangF(b)} place.` : `Au classement, tu restes à la ${rangF(b)} place.`;
      texte = `<span class="rb-moi" style="--fond:${fond(moi)}">${image(moi, await photos.get(moi))}</span><p><b>${aMoi(g1) ? '' : `Toi : ${ordinal(rangDe([moi]))}, `}+${pluriel(moi.points, 'point')}</b>${place}</p>`;
    }
    if (!vivant || fini) return;
    pied.innerHTML = `${texte}<button type="button">Voir tous les points</button>`;
    pied.querySelector('button').onclick = fin;
    boite.append(pied);
    boite.classList.add('termine');
    bouger(pied, [{ transform: 'translateY(100%)' }, { transform: 'none' }], 420, 'cubic-bezier(.2, 1.1, .4, 1)');
    pied.querySelector('button').focus({ preventScroll: true, focusVisible: false });
  }
  scenario().catch((e) => {
    console.error(e);
    fin();
  });

  return {
    detruire() {
      vivant = false;
      monstres.forEach((m) => m.detruire());
      el.replaceChildren();
    },
  };
}
