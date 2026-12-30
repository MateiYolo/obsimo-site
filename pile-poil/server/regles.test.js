import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chome, classer, dateReleve, dernierJourCorrection, noter, paques, points, saisons } from './regles.js';

const pari = (joueur, montant, plus = {}) => ({ joueur, montant, complet: false, duree: null, ...plus });

test('points : les valeurs du tableau du concept', () => {
  for (const [vendus, montant, attendu] of [[12, 5, 465], [12, 10, 826], [85, 60, 543], [85, 120, 534], [420, 400, 909], [420, 600, 497], [4200, 3000, 511], [4200, 6000, 491]]) {
    assert.equal(points(montant, vendus), attendu, `${montant} pour ${vendus}`);
  }
  assert.equal(points(420, 420), 1000);
});

test('noter : le plus proche gagne le bonus, ceux qui ont dit le même chiffre aussi', () => {
  const n = noter([pari('a', 110), pari('b', 110), pari('c', 300)], { vendus: 100, complet: false });
  assert.deepEqual(n.filter((x) => x.gagnant).map((x) => x.joueur), ['a', 'b']);
  assert.deepEqual(n.filter((x) => x.plantade).map((x) => x.joueur), ['c']);
  assert.equal(n.find((x) => x.joueur === 'b').points, points(110, 100) + 100);
});

test('noter : le gagnant est toujours celui qui a le plus de points', () => {
  const n = noter([pari('a', 50), pari('b', 151)], { vendus: 100, complet: false });
  assert.deepEqual(n.map((x) => [x.joueur, x.points, x.gagnant, x.plantade]), [['b', 567, true, false], ['a', 298, false, true]]);
  // à 10 billets près de chaque côté, il n'y a qu'un gagnant
  assert.deepEqual(noter([pari('a', 94), pari('b', 114)], { vendus: 104, complet: false }).map((x) => [x.joueur, x.gagnant]), [['b', true], ['a', false]]);
  // l'arrondi des points ne crée pas d'égalité
  assert.deepEqual(noter([pari('a', 9999), pari('b', 10000)], { vendus: 10000, complet: false }).map((x) => [x.joueur, x.gagnant]), [['b', true], ['a', false]]);
});

test('noter : un seul pari gagne sans être une plantade, aucun pari ne casse rien', () => {
  const [seul] = noter([pari('a', 5)], { vendus: 100, complet: false });
  assert.equal(seul.gagnant, true);
  assert.equal(seul.plantade, false);
  assert.deepEqual(noter([], { vendus: 100, complet: false }), []);
});

test('noter : complet, le bonus va à la bonne durée', () => {
  const plein = { vendus: 1000, complet: true, duree: '3h' };
  const n = noter([pari('a', 1000, { complet: true, duree: '3h' }), pari('b', 1000, { complet: true, duree: '1h' }), pari('c', 950)], plein);
  assert.deepEqual(n.map((x) => [x.joueur, x.points]), [['a', 1100], ['b', 1000], ['c', points(950, 1000)]]);
  // personne n'a la bonne durée : tous ceux qui ont dit complet prennent le bonus, pas celui qui a donné un chiffre
  const sans = noter([pari('a', 1000, { complet: true, duree: '3h' }), pari('b', 1000, { complet: true, duree: '1h' }), pari('c', 999)], { ...plein, duree: 'releve' });
  assert.deepEqual(sans.map((x) => [x.joueur, x.bonus]), [['a', 100], ['b', 100], ['c', 0]]);
  // personne n'y croyait : le plus proche prend le bonus
  assert.equal(noter([pari('c', 950), pari('d', 500)], plein)[0].bonus, 100);
});

test('classer : un quart des concerts peut être raté, le reste vaut 0', () => {
  const c = (i, notes) => ({ cloture: i, notes: notes.map(([joueur, p, gagnant = false]) => ({ joueur, points: p, gagnant })) });
  const cinq = [c(1, [['a', 800], ['b', 600]]), c(2, [['a', 800], ['b', 600]]), c(3, [['a', 800], ['b', 600]]), c(4, [['b', 600]]), c(5, [['b', 600], ['n', 900]])];
  const r = classer([{ id: 'a', arrivee: 0 }, { id: 'b', arrivee: 0 }, { id: 'n', arrivee: 4 }, { id: 'z', arrivee: 0 }], cinq);
  const de = (id) => r.find((l) => l.joueur === id);
  assert.equal(de('a').moyenne, 800); // 2 oublis permis sur 5
  assert.equal(de('n').moyenne, 900); // arrivé après le 4e
  assert.equal(de('n').trophee, false);
  assert.equal(de('b').trophee, true);
  assert.equal(de('z'), undefined);
  const plus = classer([{ id: 'a', arrivee: 0 }], [...cinq, c(6, []), c(7, []), c(8, [])]);
  assert.equal(plus[0].moyenne, Math.round(2400 / 6)); // 8 concerts, 5 ratés, 2 permis, 3 zéros
});

test('classer : à moyenne égale, le plus souvent gagnant passe devant', () => {
  const r = classer([{ id: 'a', arrivee: 0 }, { id: 'b', arrivee: 0 }, { id: 'c', arrivee: 0 }], [{ cloture: 1, notes: [{ joueur: 'a', points: 700, gagnant: false }, { joueur: 'b', points: 700, gagnant: true }, { joueur: 'c', points: 700, gagnant: false }] }]);
  assert.deepEqual(r.map((l) => [l.joueur, l.rang]), [['b', 1], ['a', 2], ['c', 2]]);
});

test('relevé : jamais un week-end ni un jour férié', () => {
  assert.equal(paques(2027), '2027-03-28');
  assert.ok(chome('2027-03-29') && chome('2027-05-06') && chome('2027-05-17'));
  assert.equal(dateReleve('2027-01-15', true), '2027-01-18'); // vendredi → lundi
  assert.equal(dateReleve('2027-01-12', false), '2027-01-19');
  assert.equal(dateReleve('2026-12-25', false), '2027-01-04'); // 1er janvier, puis week-end
});

test('saisons : un trimestre terminé trop court rejoint le suivant', () => {
  const s = saisons(['2027-01-05', '2027-02-05', ...Array(5).fill('2027-05-03')], '2027-08-01');
  assert.equal(s('2027-T1'), '2027-T2');
  assert.equal(s('2027-T2'), '2027-T2');
  assert.equal(s('2027-T3'), '2027-T3');
  assert.equal(saisons(['2027-01-05'], '2027-02-01')('2027-T1'), '2027-T1');
  assert.equal(dernierJourCorrection('2027-T4'), '2028-01-07');
});

test('une année tapée à moitié ne bloque pas le calcul du relevé', () => {
  assert.equal(dateReleve('0002-01-15', false).slice(0, 4), '0002');
});
