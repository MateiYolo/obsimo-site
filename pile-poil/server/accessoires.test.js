import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACCESSOIRES, COURONNE_GARDEE, garderobes, palmares } from './accessoires.js';
import { noter } from './regles.js';

const joueurs = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, arrivee: 0, depart: null }));
let numero = 0;
// concert({ a: 100, b: 200 }, 150) : les montants de chacun, puis les ventes. « complet » s'écrit { complet: true, duree }.
function concert(paris, vendus, { saison = '2027-T1', ...plus } = {}) {
  const r = { vendus, complet: false, duree: null, ...plus };
  const id = ++numero;
  return { id, cloture: id, saison, ...r, notes: noter(Object.entries(paris).map(([joueur, p]) => (typeof p === 'number' ? { joueur, montant: p, complet: false, duree: null } : { joueur, montant: vendus, ...p })), r) };
}
const gains = (finis, qui, jour = '2027-02-01') => [...palmares(joueurs, finis, jour).get(qui).gains].sort();
const fois = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test('chaque accessoire a une place et un nom unique', () => {
  assert.equal(new Set(ACCESSOIRES.map((a) => a.id)).size, 17);
  assert.ok(ACCESSOIRES.every((a) => ['tete', 'visage', 'main'].includes(a.place) && a.nom && a.regle && a.annonce));
});

test('un concert : le plus proche, la plantade, pile poil, les choux', () => {
  const c = concert({ a: 100, b: 130, c: 400 }, 101);
  assert.deepEqual(gains([c], 'a'), ['aureole', 'hautdeforme', 'lunettes', 'mage']);
  assert.deepEqual(gains([c], 'b'), ['lunettes']);
  assert.deepEqual(gains([c], 'c'), ['cone', 'lunettes', 'oeuf']);
  assert.deepEqual(gains([c], 'd'), []);
});

test('au fil des paris : 5, 8 d’affilée, 20', () => {
  const finis = fois(20, (i) => concert(i === 7 ? { b: 120 } : { a: 120 + i, b: 119 }, 100));
  assert.ok(gains(finis.slice(0, 5), 'a').includes('bob'));
  assert.ok(!gains(finis.slice(0, 4), 'a').includes('bob'));
  assert.ok(!gains(finis.slice(0, 15), 'a').includes('casque'), 'la série repart après un oubli');
  assert.ok(gains(finis.slice(0, 16), 'a').includes('casque'));
  assert.ok(gains(finis, 'b').includes('helice') && !gains(finis, 'a').includes('helice'));
  assert.equal(palmares(joueurs, finis.slice(0, 10), '2027-02-01').get('a').comptes.casque, 2);
});

test('trois fois : lunettes étoiles, nuage, clown', () => {
  const finis = fois(3, () => concert({ a: 100, b: 130 }, 100));
  assert.ok(gains(finis, 'a').includes('etoiles'));
  assert.ok(['nuage', 'clown'].every((x) => gains(finis, 'b').includes(x)));
  assert.ok(!gains(finis.slice(1), 'b').includes('clown'));
});

test('moustache : le même chiffre, et complet annoncé : chapeau de fête sans œuf', () => {
  assert.ok(gains([concert({ a: 150, b: 150, c: 100 }, 100)], 'a').includes('moustache'));
  const plein = concert({ a: { complet: true, duree: '3h' }, b: { complet: true, duree: '1h' }, c: 200 }, 6000, { complet: true, duree: '3h' });
  assert.deepEqual(gains([plein], 'a'), ['fete', 'hautdeforme', 'lunettes']);
  assert.deepEqual(gains([plein], 'b'), ['fete', 'lunettes']);
});

test('micro : quatre places d’un coup', () => {
  const un = concert({ a: 100, b: 101, c: 102, d: 103, e: 300 }, 100);
  const deux = concert({ a: 900, b: 800, c: 700, d: 600, e: 100 }, 100);
  assert.ok(gains([un, deux, deux], 'e').includes('micro'));
  assert.ok(!gains([un], 'e').includes('micro'));
});

test('couronne : au premier du moment, puis gardée ; canard : au dernier du trimestre figé', () => {
  const finis = fois(5, () => concert({ a: 100, b: 120, c: 200 }, 100));
  const p = palmares(joueurs, finis, '2027-02-01');
  assert.deepEqual([p.get('a').trone, p.get('b').trone, p.get('c').fins], [true, false, {}]);
  assert.deepEqual(palmares(joueurs, finis.slice(1), '2027-02-01').get('a').trone, false, 'il faut 5 paris');
  assert.deepEqual(palmares(joueurs, finis, '2027-04-05').get('c').fins, {}, 'encore corrigeable');
  const fige = palmares(joueurs, finis, '2027-04-08');
  assert.deepEqual(Object.keys(fige.get('a').fins).sort(), ['couronne', COURONNE_GARDEE]);
  assert.deepEqual([fige.get('b').fins, Object.keys(fige.get('c').fins)], [{}, ['canard']]);
});

test('garde-robe : rien ne dévoile une révélation pas encore regardée', () => {
  const [un, deux] = [concert({ a: 100, b: 130, c: 135 }, 100), concert({ a: 130, b: 100, c: 131 }, 100)];
  const voir = (moi, vus, fetes = []) => garderobes({ joueurs, vus, gains: fetes }, [un, deux], joueurs.find((j) => j.id === moi), '2027-02-01');
  assert.deepEqual(voir('b', []).miens, []);
  assert.equal(voir('a', [un.id]).possede('b', 'hautdeforme'), false);
  assert.equal(voir('a', [un.id, deux.id]).possede('b', 'hautdeforme'), true);
  assert.equal(voir('a', [un.id], [{ joueur: 'b', accessoire: 'hautdeforme' }]).possede('b', 'hautdeforme'), false, 'fêté par lui, mais pas encore vu par moi');
  assert.equal(voir('a', [un.id, deux.id]).collegues.hautdeforme, 1);
  assert.equal(garderobes({ joueurs, vus: [], gains: [] }, [un, deux], { id: 'f', arrivee: 1e9 }, '2027-02-01').possede('b', 'hautdeforme'), true, 'joué avant son arrivée');
});

test('garde-robe : fêté une fois, gagné pour de bon, sauf la couronne', () => {
  const c = concert({ a: 100, b: 130 }, 100);
  const moi = joueurs[1];
  const g = garderobes({ joueurs, vus: [c.id], gains: [{ joueur: 'b', accessoire: 'lunettes' }, { joueur: 'b', accessoire: 'aureole' }, { joueur: 'b', accessoire: 'couronne' }] }, [c], moi, '2027-02-01');
  assert.ok(g.miens.includes('aureole') && !g.miens.includes('couronne'));
  assert.ok(!g.nouveaux.includes('lunettes') && g.nouveaux.includes('cone'));
  assert.equal(garderobes({ joueurs, vus: [c.id], gains: [{ joueur: 'b', accessoire: 'aureole' }] }, [c], joueurs[0], '2027-02-01').possede('b', 'aureole'), true, 'effacé par une correction');
});
