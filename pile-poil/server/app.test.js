// Le parcours complet contre une vraie base : TEST_DATABASE_URL, une base Postgres jetable (son schéma est recréé).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import postgres from 'postgres';
import { creerApp } from './app.js';
import { dateReleve, jourParis, plusJours, points } from './regles.js';

const URL_BASE = process.env.TEST_DATABASE_URL;
const skip = !URL_BASE && 'TEST_DATABASE_URL absente';
let sql, app;
const mails = [];

before(async () => {
  if (skip) return;
  sql = postgres(URL_BASE, { prepare: false, onnotice() {} });
  await sql`drop schema if exists pilepoil cascade`;
  for (const f of ['20261228000000_pile_poil', '20261228120000_pile_poil_accessoires', '20261230150000_pile_poil_changements', '20261231090000_pile_poil_invitation']) await sql.unsafe(await readFile(new URL(`../../supabase/migrations/${f}.sql`, import.meta.url), 'utf8'));
  await sql`insert into pilepoil.joueurs (email, pseudo, admin, arrivee) values ('jeanne@test.fr', 'Jeanne', true, now() - interval '1 year')`;
  app = creerApp({ sql, envoyer: async (m) => { mails.push(m); } });
});
after(() => sql?.end());

async function appel(qui, chemin, corps, appli = app) {
  const r = await appli(new Request(`https://x.fr/pile-poil/api/${chemin}`, {
    method: corps ? 'POST' : 'GET',
    headers: { ...(corps && { 'Content-Type': 'application/json' }), ...(qui?.cookie && { cookie: qui.cookie }) },
    body: corps && JSON.stringify(corps),
  }));
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], ...(await r.json()) };
}
async function connecter(email) {
  await sql`update pilepoil.codes set cree = cree - interval '2 hours'`; // passe la limite d'envoi
  await appel(null, 'connexion', { email });
  const code = mails.at(-1).sujet.slice(0, 6);
  return { cookie: (await appel(null, 'code', { email, code })).cookie };
}
const fiche = (plus = {}) => {
  const cloture = new Date(Date.now() + 864e5);
  return { artiste: 'Les Tests', salle: 'La Cave', ville: 'Lyon', jauge: 500, gros: false, cloture: cloture.toISOString(), releve: dateReleve(jourParis(cloture), false), ...plus };
};
// Ferme les paris (faits il y a une heure) et fait arriver le relevé.
const fermer = (id) => sql.begin(async (sql) => {
  await sql`update pilepoil.paris set cree = now() - interval '9 days' + id * interval '1 second' where concert = ${id}`;
  await sql`update pilepoil.concerts set cloture = now() - interval '8 days', releve = ${jourParis()} where id = ${id}`;
});

test('connexion par code', { skip }, async () => {
  assert.equal((await appel(null, 'accueil')).status, 401);
  const avant = mails.length;
  assert.deepEqual(await appel(null, 'connexion', { email: 'inconnu@test.fr' }), { status: 200, cookie: undefined, mail: true });
  assert.equal(mails.length, avant);
  await appel(null, 'connexion', { email: ' Jeanne@Test.fr ' });
  assert.equal(mails.length, avant + 1);
  await appel(null, 'connexion', { email: 'jeanne@test.fr' });
  assert.equal(mails.length, avant + 1, 'un seul mail par tranche de 20 s');
  const bon = mails.at(-1).sujet.slice(0, 6), faux = bon === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await appel(null, 'code', { email: 'jeanne@test.fr', code: faux })).status, 400);
  assert.equal((await appel(null, 'code', { email: 'jeanne@test.fr', code: bon })).status, 400, 'bloqué après 5 essais');
  const jeanne = await connecter('jeanne@test.fr');
  assert.equal((await appel(jeanne, 'accueil')).moi.pseudo, 'Jeanne');
  await appel(jeanne, 'sortie', {});
  assert.equal((await appel(jeanne, 'accueil')).status, 401);
});

test('la boucle complète', { skip }, async () => {
  const jeanne = await connecter('jeanne@test.fr');
  await appel(jeanne, 'equipe', { emails: 'momo@test.fr, kiki@test.fr\nzaz@test.fr' });
  const [momo, kiki, zaz] = [await connecter('momo@test.fr'), await connecter('kiki@test.fr'), await connecter('zaz@test.fr')];
  await appel(momo, 'profil', { pseudo: 'Momo' });
  assert.equal((await appel(kiki, 'profil', { pseudo: 'momo' })).status, 400);
  await appel(kiki, 'profil', { pseudo: 'Kiki' });
  const { arrivee } = (await sql`select arrivee from pilepoil.joueurs where email = 'kiki@test.fr'`)[0];
  assert.ok(Date.now() - arrivee < 6e4, 'on entre dans le jeu en choisissant son pseudo');
  await sql`update pilepoil.joueurs set arrivee = now() - interval '1 year'`;
  assert.equal((await appel(momo, 'concerts', fiche())).status, 403);
  assert.equal((await appel(momo, 'equipe')).status, 403);

  assert.equal((await appel(jeanne, 'concerts', fiche({ releve: jourParis() }))).status, 400);
  assert.equal((await appel(jeanne, 'concerts', fiche({ cloture: new Date(Date.now() - 1000).toISOString() }))).status, 400);
  const { id } = await appel(jeanne, 'concerts', fiche());
  assert.equal((await appel(momo, `concerts/${id}/pari`, { montant: 501 })).status, 400);
  assert.equal((await appel(momo, `concerts/${id}/pari`, { montant: 1.5 })).status, 400);
  await appel(momo, `concerts/${id}/pari`, { montant: 200 });
  await appel(momo, `concerts/${id}/pari`, { montant: 310 });
  await appel(kiki, `concerts/${id}/pari`, { montant: 77 });

  // secret : ni les autres, ni Jeanne ne voient un montant
  for (const q of [jeanne, zaz]) {
    const c = (await appel(q, 'accueil')).concerts[0];
    assert.deepEqual(c.parieurs.map((p) => p.pseudo).sort(), ['Kiki', 'Momo']);
    assert.equal(c.monPari, null);
    assert.ok(!/\b(310|200|77)\b/.test(JSON.stringify(c).replaceAll(c.cloture, '')), 'un montant a fuité');
    assert.equal((await appel(q, `concerts/${id}/revelation`)).status, 404);
  }
  assert.equal((await appel(momo, 'accueil')).concerts[0].monPari.montant, 310);
  assert.equal((await appel(jeanne, `concerts/${id}/resultat`, { vendus: 300 })).status, 409, 'paris encore ouverts');

  // la jauge baisse : le pari ouvert redescend et le joueur est prévenu
  await appel(jeanne, `concerts/${id}`, fiche({ jauge: 302 }));
  const baisse = (await appel(momo, 'accueil')).concerts[0];
  assert.deepEqual([baisse.monPari.montant, baisse.jaugeChangee], [302, true]);

  // une jauge mal tapée puis corrigée rend les paris
  await appel(jeanne, `concerts/${id}`, fiche());
  assert.equal((await appel(momo, 'accueil')).concerts[0].monPari.montant, 310);
  await appel(jeanne, `concerts/${id}`, fiche({ jauge: 302 }));

  await fermer(id);
  assert.equal((await appel(zaz, `concerts/${id}/pari`, { montant: 10 })).status, 409);
  assert.equal((await appel(momo, `concerts/${id}/resultat`, { vendus: 300 })).status, 403);
  assert.equal((await appel(jeanne, `concerts/${id}/resultat`, { vendus: 300 })).status, 200);

  // rien ne se dévoile avant d'avoir regardé la révélation
  const pasVu = (await appel(momo, 'accueil')).concerts[0];
  assert.deepEqual([pasVu.etat, pasVu.vu, pasVu.resultat], ['revele', false, null]);
  assert.deepEqual([(await appel(momo, 'classement')).aVoir, (await appel(momo, 'classement')).lignes.length], [1, 0]);
  const r = await appel(momo, `concerts/${id}/revelation`);
  assert.equal(r.vendus, 300);
  assert.deepEqual(r.joueurs.map((j) => [j.pseudo, j.points, j.gagnant, j.plantade, j.rangAvant, j.rangApres]), [['Momo', points(302, 300) + 100, true, false, null, 1], ['Kiki', points(77, 300), false, true, null, 2]]);
  await appel(momo, `concerts/${id}/vu`, {});
  assert.equal((await appel(momo, 'classement')).lignes[0].joueur.pseudo, 'Momo');

  // les accessoires : annoncés après la révélation, portés, et invisibles pour qui n'a pas encore regardé
  const { garderobe, monstre } = (await appel(momo, 'accueil')).moi;
  assert.deepEqual([...garderobe.nouveaux].sort(), ['aureole', 'hautdeforme']);
  assert.deepEqual((await appel(kiki, 'accueil')).moi.garderobe.miens, []);
  assert.equal((await appel(kiki, 'profil', { pseudo: 'Kiki', monstre: { ...monstre, tete: 'cone' } })).status, 400, 'pas encore à elle');
  await appel(momo, 'accessoires', { id: 'aureole', porter: true });
  await appel(momo, 'accessoires', { id: 'canard', porter: true });
  const apres = (await appel(momo, 'accueil')).moi;
  assert.deepEqual([apres.monstre.tete, apres.garderobe.nouveaux.includes('aureole')], ['aureole', false]);
  assert.equal((await appel(kiki, 'accueil')).concerts[0].parieurs.find((j) => j.pseudo === 'Momo').monstre.tete, null);
  assert.equal((await appel(momo, 'profil', { pseudo: 'Momo', monstre: { ...apres.monstre, visage: 'hautdeforme' } })).status, 400, 'pas la bonne place');
  assert.equal((await appel(momo, 'profil', { pseudo: 'Momo', monstre: { ...apres.monstre, pose: 1 } })).status, 200);

  // corriger le chiffre corrige tout ; la fiche est verrouillée, mais on peut encore retirer le concert du jeu
  await appel(jeanne, `concerts/${id}/resultat`, { vendus: 80 });
  const l = (await appel(momo, 'classement')).lignes[0];
  assert.deepEqual([l.joueur.pseudo, l.moyenne], ['Kiki', points(77, 80) + 100]);
  assert.equal((await appel(momo, 'accueil')).concerts[0].corrige, true);
  assert.equal((await appel(momo, 'accueil')).moi.monstre.tete, 'aureole', 'un accessoire fêté reste');
  assert.equal((await appel(jeanne, `concerts/${id}`, fiche())).status, 409);
  assert.equal((await appel(momo, `concerts/${id}/annuler`, {})).status, 403);
  assert.equal((await appel(jeanne, `concerts/${id}/annuler`, {})).status, 200);
  assert.deepEqual([(await appel(momo, 'classement')).lignes, (await appel(momo, 'accueil')).concerts[0].etat], [[], 'annule']);
  assert.equal((await appel(momo, `concerts/${id}/revelation`)).status, 404);
  assert.equal((await appel(jeanne, `concerts/${id}/resultat`, { vendus: 90 })).status, 409);
});

test('trimestre figé : ni chiffre corrigé, ni concert retiré', { skip }, async () => {
  const jeanne = await connecter('jeanne@test.fr');
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push((await appel(jeanne, 'concerts', fiche())).id);
  await sql`update pilepoil.concerts set cloture = '2025-02-01', releve = '2025-02-10', vendus = 10, revele = now() where id = any(${ids})`;
  assert.equal((await appel(jeanne, `concerts/${ids[0]}/annuler`, {})).status, 409);
  assert.equal((await appel(jeanne, `concerts/${ids[0]}/resultat`, { vendus: 11 })).status, 409);
  await sql`delete from pilepoil.concerts where id = any(${ids})`;
});

test('mise en vente avancée : le pari fait après ne compte pas', { skip }, async () => {
  const jeanne = await connecter('jeanne@test.fr'), momo = await connecter('momo@test.fr');
  const { id } = await appel(jeanne, 'concerts', fiche());
  await appel(momo, `concerts/${id}/pari`, { montant: 100 });
  await sql`update pilepoil.paris set cree = now() - interval '2 hours' where concert = ${id}`;
  await appel(momo, `concerts/${id}/pari`, { montant: 400 });
  const avance = new Date(Date.now() - 36e5);
  await appel(jeanne, `concerts/${id}`, fiche({ cloture: avance.toISOString() }));
  const c = (await appel(momo, 'accueil')).concerts.find((x) => x.id === id);
  assert.deepEqual([c.etat, c.monPari.montant], ['ferme', 100]);
});

test('gros concert : complet, avec la durée', { skip }, async () => {
  const jeanne = await connecter('jeanne@test.fr'), momo = await connecter('momo@test.fr'), kiki = await connecter('kiki@test.fr');
  const { id } = await appel(jeanne, 'concerts', fiche({ gros: true, jauge: 6000 }));
  assert.equal((await appel(momo, `concerts/${id}/pari`, { complet: true })).status, 400, 'durée obligatoire');
  await appel(momo, `concerts/${id}/pari`, { complet: true, duree: '3h' });
  await appel(kiki, `concerts/${id}/pari`, { complet: true, duree: '1h' });
  await fermer(id);
  await sql`update pilepoil.concerts set releve = ${plusJours(jourParis(), 3)} where id = ${id}`;
  assert.equal((await appel(jeanne, `concerts/${id}/resultat`, { vendus: 100 })).status, 409, 'relevé pas arrivé');
  assert.equal((await appel(jeanne, `concerts/${id}/resultat`, { complet: true, duree: '3h' })).status, 200, 'complet : pas besoin d’attendre');
  const r = await appel(momo, `concerts/${id}/revelation`);
  assert.deepEqual([r.vendus, ...r.joueurs.map((j) => j.points)], [6000, 1100, 1000]);
});

test('annulation, départ, retour, code à la main', { skip }, async () => {
  const jeanne = await connecter('jeanne@test.fr'), zaz = await connecter('zaz@test.fr');
  const { id } = await appel(jeanne, 'concerts', fiche());
  await appel(jeanne, `concerts/${id}/annuler`, {});
  assert.equal((await appel(zaz, `concerts/${id}/pari`, { montant: 1 })).status, 409);
  const { joueurs } = await appel(jeanne, 'equipe');
  const de = (m) => joueurs.find((j) => j.email === m).id;
  assert.equal((await appel(jeanne, `equipe/${de('jeanne@test.fr')}/retirer`, {})).status, 400);
  await appel(jeanne, `equipe/${de('zaz@test.fr')}/retirer`, {});
  assert.equal((await appel(zaz, 'accueil')).status, 401);
  assert.equal((await appel(jeanne, `equipe/${de('momo@test.fr')}/code`, {})).status, 409, 'fermé quand les mails marchent');
  await appel(jeanne, 'equipe', { emails: 'zaz@test.fr' });
  const sansMail = creerApp({ sql });
  assert.equal((await appel(null, 'connexion', { email: 'zaz@test.fr' }, sansMail)).mail, false);
  const { code } = await appel(jeanne, `equipe/${de('zaz@test.fr')}/code`, {}, sansMail);
  assert.ok((await appel(null, 'code', { email: 'zaz@test.fr', code }, sansMail)).cookie);
});

test('équipe : une liste collée depuis un mail, l’adresse qui cloche est nommée, un retour garde les points', { skip }, async () => {
  const jeanne = await connecter('jeanne@test.fr');
  const mauvaise = await appel(jeanne, 'equipe', { emails: 'ok@test.fr, pas-une-adresse' });
  assert.deepEqual([mauvaise.status, mauvaise.erreur.includes('pas-une-adresse')], [400, true]);
  assert.equal((await appel(jeanne, 'equipe', { emails: 'Bob Martin <bob@test.fr>, lea@test.fr\n"Zoé, compta" <zoe@test.fr>; tom@test.fr max@test.fr' })).status, 200);
  const mails = (await appel(jeanne, 'equipe')).joueurs.map((j) => j.email);
  assert.deepEqual(['ok@test.fr', 'bob@test.fr', 'lea@test.fr', 'zoe@test.fr', 'tom@test.fr', 'max@test.fr'].map((m) => mails.includes(m)), [false, true, true, true, true, true]);
  const arrivee = async () => (await sql`select extract(year from arrivee)::int as an from pilepoil.joueurs where email = 'bob@test.fr'`)[0].an;
  await sql`update pilepoil.joueurs set arrivee = '2020-01-01', depart = now() where email = 'bob@test.fr'`;
  await appel(jeanne, 'equipe', { emails: 'bob@test.fr' });
  assert.equal(await arrivee(), 2020, 'retiré par erreur : ses points sont encore là');
  await sql`update pilepoil.joueurs set depart = now() - interval '6 months' where email = 'bob@test.fr'`;
  await appel(jeanne, 'equipe', { emails: 'bob@test.fr' });
  assert.ok(await arrivee() > 2020);
});

test('inscription avec le lien', { skip }, async () => {
  const jeanne = await connecter('jeanne@test.fr');
  const lien = async () => (await appel(jeanne, 'equipe')).invitation;
  const demander = (email, invitation) => appel(null, 'connexion', { email, invitation });
  const inscrit = async (email) => (await appel(jeanne, 'equipe')).joueurs.some((j) => j.email === email && !j.parti);
  const premier = await lien();
  assert.match(premier, /^[0-9a-f]{20}$/);
  assert.equal((await appel(jeanne, 'accueil')).invitation, premier);

  let avant = mails.length;
  assert.equal((await demander('neuf@test.fr', 'faux')).invitation, false);
  assert.equal((await demander('neuf@test.fr')).invitation, undefined);
  assert.equal(mails.length, avant, 'sans le bon lien, aucun code');
  assert.equal((await demander('Neuf@test.fr', premier)).invitation, true);
  await demander('neuf@test.fr', premier);
  assert.equal(mails.length, avant + 1, 'un seul mail par tranche de 20 s');
  assert.equal(await inscrit('neuf@test.fr'), false, 'pas dans l’équipe avant le bon code');
  const code = mails.at(-1).sujet.slice(0, 6);
  assert.equal((await appel(null, 'code', { email: 'autre@test.fr', code })).status, 400);
  const neuf = { cookie: (await appel(null, 'code', { email: 'neuf@test.fr', code })).cookie };
  const arrivee = await appel(neuf, 'accueil');
  assert.deepEqual([arrivee.moi.pseudo, arrivee.moi.admin, arrivee.invitation], [null, false, undefined]);
  assert.equal((await appel(null, 'code', { email: 'neuf@test.fr', code })).status, 400, 'un code ne sert qu’une fois');
  assert.equal((await appel(neuf, 'invitation', {})).status, 403);

  // changer le lien coupe l'ancien, même pour un code déjà envoyé ; un joueur inscrit se connecte quand même
  await demander('lent@test.fr', premier);
  const lent = mails.at(-1).sujet.slice(0, 6);
  await appel(jeanne, 'invitation', {});
  const second = await lien();
  assert.notEqual(second, premier);
  assert.equal((await appel(null, 'code', { email: 'lent@test.fr', code: lent })).status, 400);
  avant = mails.length;
  await demander('lent@test.fr', premier);
  assert.equal(mails.length, avant);
  await demander('neuf@test.fr', premier);
  assert.equal(mails.length, avant + 1);

  // quelqu'un de retiré ne revient pas tout seul, et le lien qu'il connaît ne marche plus
  await appel(jeanne, `equipe/${(await appel(jeanne, 'equipe')).joueurs.find((j) => j.email === 'neuf@test.fr').id}/retirer`, {});
  const troisieme = await lien();
  assert.notEqual(troisieme, second);
  assert.equal((await demander('neuf@test.fr', troisieme)).status, 403);
  assert.equal((await demander('neuf@test.fr', second)).status, 200, 'ne dit rien sans le bon lien');
  assert.equal(await inscrit('neuf@test.fr'), false);

  await sql`insert into pilepoil.codes (email, empreinte, expire) select 'x' || n, '', now() from generate_series(1, 60) n`;
  assert.equal((await demander('encore@test.fr', troisieme)).status, 429);
  await sql`delete from pilepoil.codes where joueur is null`;
});

test('prévente : pari minimum, et prévenu si elle change ; vente repoussée : les paris rouvrent au grand jour', { skip }, async () => {
  const jeanne = await connecter('jeanne@test.fr'), momo = await connecter('momo@test.fr');
  const { id } = await appel(jeanne, 'concerts', fiche({ prevente: 120 }));
  const voir = async () => (await appel(momo, 'accueil')).concerts.find((c) => c.id === id);
  assert.equal((await appel(momo, `concerts/${id}/pari`, { montant: 119 })).status, 400);
  assert.equal((await appel(momo, `concerts/${id}/pari`, { montant: 130 })).status, 200);
  assert.deepEqual([(await voir()).preventeChangee, (await voir()).rouvert], [false, false]);
  await appel(jeanne, `concerts/${id}`, fiche({ prevente: 200 }));
  assert.equal((await voir()).preventeChangee, true);
  await appel(momo, `concerts/${id}/pari`, { montant: 210 });
  assert.equal((await voir()).preventeChangee, false);
  await sql`update pilepoil.concerts set cloture = now() - interval '1 minute' where id = ${id}`;
  assert.equal((await voir()).etat, 'ferme');
  await appel(jeanne, `concerts/${id}`, fiche({ prevente: 200 }));
  assert.deepEqual([(await voir()).etat, (await voir()).rouvert], ['ouvert', true]);
});
