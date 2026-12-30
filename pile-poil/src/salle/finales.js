// Les trois façons de départager les deux meilleurs. Chacune laisse les deux camps en place, le gagnant éclairé,
// le second marqué « 2e » ; le reste (il prend tout l'écran) est dans rebours.js.
// `r` est un hasard propre au concert : ça change à chaque fois, mais toute l'équipe voit la même chose.
import { nb } from '../outils.js';

const adoucir = (u) => u * u * (3 - 2 * u);

function eclairer({ camps, bouger }, g) {
  for (const [x, { c }] of camps) c.classList.toggle('ombre', x !== g);
  bouger(camps.get(g).c.querySelector('.rb-vifs'), [{ transform: 'scale(1.07)' }, { transform: 'none' }], 260, 'ease-out', 'none');
}

function trancher(F) {
  const { camps, g1, g2, secouer, demander, noms } = F;
  eclairer(F, g1);
  secouer(1.2);
  demander(`${noms(g1)} !`);
  camps.get(g2).c.classList.add('battu');
  camps.get(g2).vifs.forEach((m) => m?.changer({ humeur: 'depite' }));
  camps.get(g1).vifs.forEach((m) => m?.changer({ humeur: 'content' }));
}

// La lumière passe de l'un à l'autre, de moins en moins vite, et finit sur le gagnant.
async function projecteur(F) {
  const { g1, g2, demander, dormir, complet, vendus, r } = F;
  demander(!g1[0].gagnant ? 'Et le 1er, c’est…' : complet ? 'Et le gagnant, c’est…' : `Le plus proche de ${nb(vendus)}, c’est…`);
  await dormir(1.1);
  // Trois fins possibles : elle s'attarde sur le second puis bascule, elle reste sur le gagnant, ou elle feinte.
  const fin = [[[g2, 1.2]], [[g2, 0.75], [g1, 1.5]], [[g1, 1.1], [g2, 0.5]]][Math.floor(r() * 3)],
    tours = 5 + Math.floor(r() * 4);
  let qui = fin[0][0];
  const debut = [];
  for (let i = 0; i < tours; i++) {
    qui = qui === g1 ? g2 : g1;
    debut.unshift([qui, 0.26 + 0.5 * ((tours - 1 - i) / tours) ** 2]);
  }
  for (const [g, t] of [...debut, ...fin]) {
    eclairer(F, g);
    await dormir(t);
  }
  trancher(F);
  await dormir(1.5);
}

// Les deux marches montent ensemble, puis une seule continue.
async function podium(F) {
  const { camps, ordre, g1, demander, dormir, animer, complet, bonneDuree, vendus, r } = F,
    h = new Map(ordre.map((g) => [g, 24]));
  const monter = (gs, de, t) => {
    const depart = new Map(h);
    return animer(t, (u) =>
      gs.forEach((g) => {
        h.set(g, depart.get(g) + de * adoucir(u));
        camps.get(g).c.style.setProperty('--h', h.get(g));
      }),
    );
  };
  demander(bonneDuree ? 'Qui a la bonne durée ?' : complet ? 'Qui est le plus proche ?' : `Qui est le plus proche de ${nb(vendus)} ?`);
  await dormir(1.5);
  demander(bonneDuree ? 'La bonne durée monte le plus haut' : 'Le plus proche monte le plus haut');
  await monter(ordre, 7, 0.7);
  await dormir(0.35);
  // L'un prend de l'avance, l'autre le rattrape : une ou deux fois.
  const [x, y] = r() < 0.5 ? ordre : [...ordre].reverse();
  for (const [a, b] of r() < 0.5 ? [[x, y]] : [[x, y], [y, x]]) {
    await monter([a], 6, 0.45);
    await dormir(0.45);
    await monter([b], 6, 0.45);
    await dormir(0.4);
  }
  await dormir(0.7);
  await monter([g1], 54 - h.get(g1), 0.75);
  trancher(F);
  await dormir(1.6);
}

// D'abord les deux chiffres, sans les noms. Le bon s'allume, puis on découvre à qui il est.
async function paris(F) {
  const { duel, camps, g1, g2, demander, dormir, bouger, secouer, bonneDuree, vendus, r } = F;
  // sur un complet dont personne n'a la bonne durée, on ne demande que le pari le plus proche
  demander(bonneDuree ? 'Qui a la bonne durée ?' : g1[0].complet ? 'Lequel est le plus proche ?' : `Lequel est le plus proche de ${nb(vendus)} ?`);
  await dormir(2.4 + r() * 1.2);
  camps.get(g2).c.classList.add('ombre');
  secouer(1);
  bouger(camps.get(g1).c.querySelector('.rb-texte'), [{ transform: 'scale(1.35)' }, { transform: 'none' }], 420);
  demander(g1[0].complet ? 'C’est ce pari-là !' : `C’est ${nb(g1[0].pari)} !`);
  await dormir(1.5);
  demander('Et c’est le pari de…');
  await dormir(1.5);
  duel.classList.remove('voile');
  trancher(F);
  await dormir(1.6);
}

export const FINALES = { projecteur, podium, paris };
