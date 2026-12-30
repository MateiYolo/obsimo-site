import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vueAccueil, vueClassement, vueRevelation } from './vues.js';

const joueurs = ['a', 'b', 'c'].map((id) => ({ id, pseudo: id, monstre: {}, arrivee: new Date('2026-01-01'), depart: null }));
const concert = (id, releve, plus = {}) => ({ id, artiste: `n${id}`, salle: 's', ville: 'v', jauge: 500, gros: false, prevente: null, cloture: new Date(`${releve}T08:00:00Z`), releve, vendus: 100, complet: false, duree: null, etat: 'revele', ...plus });
// a est toujours le plus proche, puis b, puis c
function monde(concerts, moi, vus = concerts.map((c) => c.id), plus = {}) {
  const paris = concerts.flatMap((c) => [['a', 101], ['b', 120], ['c', 300]].map(([joueur, montant]) => ({ concert: c.id, joueur, montant, complet: false, duree: null, jauge: 500, prevente: null, cree: c.cloture })));
  return { concerts, paris, joueurs, gains: [], vus, tousVus: vus.map((v) => ({ concert: v, joueur: moi.id })), ...plus };
}
const [a] = joueurs;
const cinq = [1, 2, 3, 4, 5].map((i) => concert(i, `2027-01-1${i}`));

test('le nouveau : les résultats d’avant son arrivée ne sont pas « à découvrir »', () => {
  const n = { id: 'n', pseudo: 'n', monstre: {}, arrivee: new Date('2027-01-13T12:00:00Z'), depart: null };
  const tout = { ...monde(cinq, n, []), joueurs: [...joueurs, n] };
  assert.deepEqual(vueAccueil(tout, n, '2027-01-20').concerts.map((c) => c.vu), [true, true, true, false, false]);
  assert.equal(vueClassement(tout, n, null, '2027-01-20').aVoir, 2);
});

test('podium : trois semaines une fois le trimestre figé, et seulement quand on a tout regardé', () => {
  const de = (jour, vus) => vueAccueil(monde(cinq, a, vus), a, jour).bilan;
  assert.equal(de('2027-04-07'), null, 'encore corrigeable');
  const p = de('2027-04-08');
  assert.deepEqual([p.saison, p.lignes.map((l) => [l.rang, l.joueur.pseudo])], ['2027-T1', [[1, 'a'], [2, 'b'], [3, 'c']]]);
  assert.equal(de('2027-04-08', [1, 2, 3, 4]), null, 'il en reste un à regarder');
  assert.equal(de('2027-05-15'), null);
});

test('meilleur du mois : trois paris, et rien qui dévoile un résultat pas regardé', () => {
  assert.deepEqual(vueClassement(monde(cinq, a), a, null, '2027-01-20').mois.joueurs.map((j) => j.pseudo), ['a']);
  assert.equal(vueClassement(monde(cinq, a, [1, 2]), a, null, '2027-01-20').mois, null);
});

test('révélation : combien ont vu le résultat, dans l’équipe du moment', () => {
  const tout = monde(cinq, a, [], { tousVus: [{ concert: 1, joueur: 'b' }] });
  const r = vueRevelation(tout, a, 1, '2027-01-20');
  assert.deepEqual([r.spectateurs, r.equipe], [2, 3]);
  assert.equal(vueRevelation(tout, a, 1, '2027-02-01').equipe, 0, 'plus rien au bout de dix jours');
});
