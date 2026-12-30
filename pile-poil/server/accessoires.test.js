import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACCESSOIRES, COURONNE_GARDEE, gage, GAGES, garderobes, palmares } from './accessoires.js';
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
  assert.equal(new Set(ACCESSOIRES.map((a) => a.id)).size, 20);
  assert.ok(ACCESSOIRES.every((a) => ['tete', 'visage', 'main'].includes(a.place) && a.nom && a.regle && a.annonce));
});

test('un concert : le plus proche, la plantade, pile poil, les choux', () => {
  const c = concert({ a: 100, b: 130, c: 400 }, 101);
  assert.deepEqual(gains([c], 'a'), ['aureole', 'hautdeforme', 'mage']);
  assert.deepEqual(gains([c], 'b'), []);
  assert.deepEqual(gains([c], 'c'), [gage(c.id), 'oeuf'].sort());
  assert.deepEqual(gains([c], 'd'), []);
});

test('au fil des paris : 3, 10, 12 d’affilée, 30', () => {
  const finis = fois(31, (i) => concert(i === 11 ? { b: 120 } : { a: 120 + i, b: 119 }, 100));
  assert.ok(gains(finis.slice(0, 3), 'a').includes('lunettes') && !gains(finis.slice(0, 2), 'a').includes('lunettes'));
  assert.ok(gains(finis.slice(0, 10), 'a').includes('bob') && !gains(finis.slice(0, 9), 'a').includes('bob'));
  assert.ok(!gains(finis.slice(0, 23), 'a').includes('casque'), 'la série repart après un oubli');
  assert.ok(gains(finis.slice(0, 24), 'a').includes('casque'));
  assert.ok(gains(finis.slice(0, 30), 'b').includes('helice') && !gains(finis.slice(0, 30), 'a').includes('helice'));
  assert.equal(palmares(joueurs, finis.slice(0, 14), '2027-02-01').get('a').comptes.casque, 2);
});

test('le plus loin : un objet différent à chaque concert, puis le nuage', () => {
  const finis = fois(5, () => concert({ a: 100, b: 130 }, 100));
  assert.deepEqual(gains(finis.slice(0, 1), 'b'), [gage(finis[0].id)]);
  assert.ok(GAGES.every((x) => gains(finis.slice(0, 4), 'b').includes(x)), 'les quatre en quatre concerts');
  assert.ok(gains(finis, 'b').includes('nuage') && !gains(finis.slice(1), 'b').includes('nuage'));
  assert.ok(!GAGES.some((x) => gains(finis, 'a').includes(x)));
});

test('à répétition : lunettes étoiles, clown', () => {
  const finis = fois(5, () => concert({ a: 100, b: 130 }, 100));
  assert.ok(gains(finis, 'a').includes('etoiles') && !gains(finis.slice(1), 'a').includes('etoiles'));
  assert.ok(gains(finis.slice(1), 'b').includes('clown') && !gains(finis.slice(2), 'b').includes('clown'));
});

test('un concert qui vend peu : tout le monde trop haut, mais un seul œuf', () => {
  const finis = fois(4, () => concert({ a: 100, b: 120, c: 150, d: 300 }, 36));
  const qui = (id) => ['a', 'b', 'c', 'd'].filter((j) => gains(finis, j).includes(id));
  assert.deepEqual(qui('oeuf'), ['d']);
  assert.deepEqual(qui('clown'), ['d'], 'au-dessus du vrai chiffre et de la moyenne de l’équipe');
  assert.ok(!gains([concert({ a: 100, b: 300, c: 300 }, 36)], 'b').includes('oeuf'), 'à égalité, personne');
});

test('mage : gagner loin de tous les autres', () => {
  assert.ok(gains([concert({ a: 40, b: 100, c: 120 }, 36)], 'a').includes('mage'));
  assert.ok(!gains([concert({ a: 100, b: 105, c: 300 }, 36)], 'a').includes('mage'), 'un collègue juste à côté');
});

test('moustache : le même chiffre à quatre ; chapeau de fête : complet et la bonne durée, sans œuf', () => {
  assert.ok(gains([concert({ a: 150, b: 150, c: 150, d: 150, e: 100 }, 100)], 'a').includes('moustache'));
  assert.ok(!gains([concert({ a: 150, b: 150, c: 150, e: 100 }, 100)], 'a').includes('moustache'));
  const plein = concert({ a: { complet: true, duree: '3h' }, b: { complet: true, duree: '1h' }, c: 200 }, 6000, { complet: true, duree: '3h' });
  assert.deepEqual(gains([plein], 'a'), ['fete', 'hautdeforme']);
  assert.deepEqual(gains([plein], 'b'), []);
  const rate = concert({ a: { complet: true, duree: '3h' }, b: { complet: true, duree: '1h' }, c: 200 }, 6000, { complet: true, duree: '24h' });
  assert.deepEqual(gains([rate], 'a'), ['hautdeforme'], 'le bonus sans la bonne durée ne donne pas le chapeau de fête');
});

test('micro : quatre places d’un coup, une fois le trimestre lancé', () => {
  const un = () => concert({ a: 100, b: 101, c: 102, d: 103, f: 104, e: 108 }, 100);
  const deux = concert({ a: 900, b: 800, c: 700, d: 600, f: 500, e: 100 }, 100);
  assert.ok(gains([...fois(5, un), deux], 'e').includes('micro'));
  assert.ok(!gains([un(), deux], 'e').includes('micro'), 'trop tôt');
  assert.ok(!gains(fois(5, un), 'e').includes('micro'));
});

test('couronne : au premier du moment, puis gardée ; canard : au dernier du trimestre figé', () => {
  const finis = fois(5, () => concert({ a: 100, b: 120, c: 200 }, 100));
  const p = palmares(joueurs, finis, '2027-02-01');
  assert.deepEqual([p.get('a').trone, p.get('b').trone, p.get('c').fins], [true, false, {}]);
  assert.deepEqual(palmares(joueurs, finis.slice(1), '2027-02-01').get('a').trone, false, 'il faut 5 paris');
  assert.deepEqual(palmares(joueurs, finis, '2027-04-05').get('c').fins, {}, 'encore corrigeable');
  const fige = palmares(joueurs, finis, '2027-04-08');
  assert.deepEqual(Object.keys(fige.get('a').fins).sort(), ['couronne', `${COURONNE_GARDEE}:2027-T1`]);
  assert.deepEqual([fige.get('b').fins, Object.keys(fige.get('c').fins)], [{}, ['canard']]);
  assert.equal(palmares(joueurs, finis, '2027-04-05').get('a').trone, true, 'gardée la semaine des corrections');
});

test('couronne : au premier de ceux qui ont 5 paris, et fêtée à chaque trimestre gagné', () => {
  const un = [...fois(5, () => concert({ a: 120, b: 200 }, 100)), concert({ a: 120, b: 200, z: 100 }, 100)];
  const nouveau = [...joueurs, { id: 'z', arrivee: un[4].cloture, depart: null }];
  assert.deepEqual(['a', 'z'].map((j) => palmares(nouveau, un, '2027-02-01').get(j).trone), [true, false]);
  const deux = fois(5, () => concert({ a: 120, b: 200 }, 100, { saison: '2027-T2' }));
  const p = palmares(nouveau, [...un, ...deux], '2027-07-20').get('a');
  assert.deepEqual([Object.keys(p.fins).sort(), p.comptes.couronnes], [['couronne', 'couronne-gardee:2027-T1', 'couronne-gardee:2027-T2'], 2]);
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
  assert.ok(!g.nouveaux.includes('lunettes') && g.nouveaux.includes(gage(c.id)));
  assert.equal(garderobes({ joueurs, vus: [c.id], gains: [{ joueur: 'b', accessoire: 'aureole' }] }, [c], joueurs[0], '2027-02-01').possede('b', 'aureole'), true, 'effacé par une correction');
});
