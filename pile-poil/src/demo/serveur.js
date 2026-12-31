// Le jeu entier dans le navigateur, avec une équipe inventée : /pile-poil/demo. Mêmes règles et mêmes vues que le vrai
// serveur (server/regles.js, server/vues.js) ; rien n'est enregistré, recharger la page remet tout à zéro.
import { accessoire, estGardee } from '../../server/accessoires.js';
import { dateReleve, jourParis, plusJours } from '../../server/regles.js';
import { garderobeDe, vueAccueil, vueClassement, vueRevelation } from '../../server/vues.js';

const H = 36e5, J = 24 * H;
let graine = 11;
const alea = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
const id = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const refuser = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

const PSEUDOS = ['Momo', 'La Baronne', 'Kiki', 'Turbo', 'Sucre', 'Jojo', 'Prune', 'Zaz', 'Biscotte', 'Nono', 'Olive'];
const joueurs = [
  { id: id(1), pseudo: null, email: 'toi@demo.fr', admin: true, monstre: { type: 0, couleur: 0, motif: 0, yeux: 0, bouche: 0, pose: 0 } },
  ...PSEUDOS.map((pseudo, i) => ({ id: id(i + 2), pseudo, email: `${pseudo.toLowerCase().replace(/\W/g, '')}@demo.fr`, admin: false, talent: 0.16 + alea() * 0.4, monstre: { type: (i * 5 + 1) % 16, couleur: (i * 5 + 1) % 6, motif: (i * 5) % 6, yeux: i % 5, bouche: (i * 2) % 5, pose: i % 5 } })),
].map((j) => ({ ...j, arrivee: new Date(Date.now() - 300 * J), depart: null }));

const concerts = [], paris = [], vus = [], gains = [];
const moi = joueurs[0];
let numero = 0, connecte = true, invitation = 'demo1';
const changerLien = () => { invitation = `demo${Number(invitation.slice(4)) + 1}`; };

function concert(artiste, salle, ville, jauge, cloture, plus = {}) {
  const c = { id: ++numero, artiste, salle, ville, date: plusJours(jourParis(cloture), 80 + numero * 9), jauge, gros: false, prevente: null, cloture, vendus: null, complet: false, duree: null, annule: false, corrige: null, ...plus };
  c.releve = plus.releve ?? dateReleve(jourParis(cloture), c.gros);
  concerts.push(c);
  return c;
}
// Un pari plausible autour d'une vraie valeur, plus ou moins près selon le talent.
function parier(c, j, cible) {
  const montant = Math.min(c.jauge, Math.max(3, Math.round(cible * Math.exp((alea() + alea() - 1) * 2.2 * (j.talent ?? 0.3)))));
  const complet = c.gros && montant > c.jauge * 0.93;
  paris.push({ concert: c.id, joueur: j.id, montant: complet ? c.jauge : montant, complet, duree: complet ? ['1h', '3h', 'jour'][Math.floor(alea() * 3)] : null, jauge: c.jauge, prevente: c.prevente });
}
const autres = joueurs.slice(1);
const passe = (nom, salle, ville, jauge, jours, vendus, avecMoi = true) => {
  const c = concert(nom, salle, ville, jauge, new Date(Date.now() - jours * J), { releve: jourParis(new Date(Date.now() - (jours - 7) * J)), vendus, revele: true });
  for (const j of autres) if (alea() > 0.12) parier(c, j, vendus);
  if (avecMoi) parier(c, { ...moi, talent: 0.32 }, vendus);
  return c;
};
for (const c of [
  passe('Grand Froid', 'Le Hangar', 'Nantes', 650, 48, 212),
  passe('Les Cousines', 'La Cave', 'Lyon', 300, 39, 88),
  passe('Belle Humeur', 'Salle Pleyard', 'Paris', 1200, 31, 940),
  passe('Nuit Blanche', 'Le Hangar', 'Nantes', 650, 24, 47, false),
  passe('Tonton Disco', 'Le Moulin', 'Marseille', 900, 17, 388),
]) vus.push(c.id);
passe('Les Faux Départs', 'La Cave', 'Lyon', 300, 9, 104); // révélations à regarder
passe('Velours Côtelé', 'Le Hangar', 'Nantes', 650, 9, 431);
{
  const c = concert('Mur Mur', 'Le Moulin', 'Marseille', 900, new Date(Date.now() - 7.2 * J), { releve: jourParis() }); // chiffres à rentrer
  const c2 = concert('Bouche Bée', 'La Cave', 'Lyon', 300, new Date(Date.now() - 7.1 * J), { releve: jourParis() });
  for (const j of [...autres.slice(2), moi]) parier(c2, j, 140);
  for (const j of [...autres.slice(0, 9), moi]) parier(c, j, 350);
}
const minuit = (d) => new Date(new Date(d).setHours(24, 0, 0, 0)); // comme dans le formulaire
const ouvert = (nom, salle, ville, jauge, dans, nb, plus) => {
  const c = concert(nom, salle, ville, jauge, minuit(Date.now() + dans), plus);
  for (const j of autres.slice(0, nb)) parier(c, j, jauge * 0.45);
  return c;
};
ouvert('Zénobie', 'Le Grand Zénith', 'Paris', 6000, 5 * H, 8, { gros: true });
ouvert('Papier Mâché', 'Salle Pleyard', 'Paris', 1200, 3 * J, 4, { prevente: 60 });
ouvert('Mégaphone', 'La Cave', 'Lyon', 300, 26 * H, 6);
ouvert('Les Grands Ducs', 'Le Moulin', 'Marseille', 900, 6 * J, 1);
parier(ouvert('Chat Perché', 'Le Hangar', 'Nantes', 650, 2 * J, 9), moi, 300); // pari déjà posé
const A_VENIR = [['Radio Silence', 'Le Hangar', 'Nantes', 650], ['Les Invisibles', 'La Cave', 'Lyon', 300], ['Sauvage Dimanche', 'Le Moulin', 'Marseille', 900]];

const etat = (c) => (c.annule ? 'annule' : c.vendus != null ? 'revele' : c.cloture > new Date() ? 'ouvert' : 'ferme');
const tout = () => ({ concerts: concerts.map((c) => ({ ...c, etat: etat(c), cloture: c.cloture })).sort((a, b) => a.cloture - b.cloture), paris: paris.map((p) => ({ ...p, montant: Math.min(p.montant, concerts.find((c) => c.id === p.concert).jauge) })), vus, tousVus: concerts.flatMap((c) => joueurs.filter((_, i) => (i + c.id) % 3).map((j) => ({ concert: c.id, joueur: j.id }))), joueurs, gains });
// Les collègues portent ce qu'ils ont gagné, et changent de temps en temps.
function habiller() {
  for (const [i, j] of autres.entries()) {
    const siens = garderobeDe(tout(), { ...j, arrivee: new Date() }, jourParis()).miens.map(accessoire);
    for (const place of ['tete', 'visage', 'main']) {
      const choix = siens.filter((a) => a.place === place);
      j.monstre[place] = choix.length && (place !== 'visage' || i % 3 === 0) ? choix[(i * 5 + concerts.length) % choix.length].id : null;
    }
  }
}
habiller();
for (const id of garderobeDe(tout(), moi, jourParis()).nouveaux) gains.push({ joueur: moi.id, accessoire: id }); // déjà fêtés
const trouver = (n) => concerts.find((c) => c.id === Number(n)) ?? refuser('Ce concert n’existe pas.', 404);

// « Une semaine plus tard » : tout ferme, les retardataires parient, les chiffres tombent, une nouvelle vente s'ouvre.
export function avancer() {
  for (const c of concerts.filter((x) => ['ouvert', 'ferme'].includes(etat(x)))) {
    const vrai = Math.round(c.jauge * (0.12 + alea() * 0.8));
    for (const j of autres) if (alea() > 0.15 && !paris.some((p) => p.concert === c.id && p.joueur === j.id)) parier(c, j, vrai);
    c.cloture = new Date(Date.now() - 8 * J + c.id * 6e4);
    c.releve = jourParis();
    c.complet = c.gros && alea() > 0.4;
    c.vendus = c.complet ? c.jauge : vrai;
    c.duree = c.complet ? '3h' : null;
  }
  const n = A_VENIR.shift();
  if (n) ouvert(...n, 30 * H, 5);
  habiller();
}

const fiche = (b) => ({ ...b, cloture: new Date(b.cloture), date: b.date || null, prevente: b.prevente ?? null });

const ROUTES = {
  'GET accueil': () => (connecte ? { ...vueAccueil(tout(), moi, jourParis()), invitation } : refuser('Connecte-toi.', 401)),
  'POST connexion': (_, b) => ({ mail: true, invitation: b.invitation && b.invitation === invitation }),
  'POST invitation': () => { changerLien(); },
  'POST code': (_, b) => { if (b.code === '000000') refuser('Ce code ne marche pas. Vérifie les chiffres.'); connecte = true; },
  'GET classement': (_, __, q) => vueClassement(tout(), moi, q.get('saison'), jourParis()),
  'GET concerts/revelation': (n) => vueRevelation(tout(), moi, Number(n), jourParis()) ?? refuser('Le résultat n’est pas encore publié.', 404),
  'POST concerts/vu': (n) => { if (!vus.includes(Number(n))) vus.push(Number(n)); },
  'POST concerts/pari': (n, b) => {
    const c = trouver(n);
    if (etat(c) !== 'ouvert') refuser('Trop tard, les paris sont fermés.', 409);
    const i = paris.findIndex((p) => p.concert === c.id && p.joueur === moi.id);
    if (i >= 0) paris.splice(i, 1);
    paris.push({ concert: c.id, joueur: moi.id, montant: b.complet ? c.jauge : b.montant, complet: !!b.complet, duree: b.complet ? b.duree : null, jauge: c.jauge, prevente: c.prevente });
  },
  'POST profil': (_, b) => {
    if (joueurs.some((j) => j !== moi && j.pseudo?.toLowerCase() === b.pseudo.trim().toLowerCase())) refuser('Ce pseudo est déjà pris.');
    moi.pseudo = b.pseudo.trim();
    if (b.monstre) moi.monstre = b.monstre;
  },
  'POST accessoires': (_, b) => {
    const { place, id: porte } = accessoire(estGardee(b.id) ? 'couronne' : b.id);
    gains.push({ joueur: moi.id, accessoire: b.id });
    if (b.porter) moi.monstre = { ...moi.monstre, [place]: porte };
  },
  'POST sortie': () => { connecte = false; },
  'POST concerts': (n, b) => {
    if (n) {
      const c = trouver(n), f = fiche(b);
      return void Object.assign(c, f, { rouvert: c.rouvert || (etat(c) === 'ferme' && f.cloture > new Date()) });
    }
    if (new Date(b.cloture) <= new Date()) refuser('La mise en vente est déjà passée. Choisis une date plus tard.');
    const { artiste, salle, ville, jauge, cloture, ...plus } = fiche(b);
    return { id: concert(artiste, salle, ville, jauge, cloture, plus).id };
  },
  'POST concerts/annuler': (n) => { trouver(n).annule = true; },
  'POST concerts/resultat': (n, b) => {
    const c = trouver(n);
    if (c.vendus != null) c.corrige = new Date();
    Object.assign(c, { complet: !!b.complet, duree: b.duree ?? null, vendus: b.complet ? c.jauge : b.vendus });
  },
  'GET equipe': () => ({ mail: true, invitation, joueurs: joueurs.map((j) => ({ ...j, parti: !!j.depart, connecte: true })) }),
  'POST equipe': (_, b) => {
    for (const email of b.emails.split(/[\s,;]+/).filter(Boolean)) joueurs.push({ id: id(joueurs.length + 1), email, pseudo: null, admin: false, arrivee: new Date(), depart: null, monstre: { type: 5, couleur: 2, motif: 0, yeux: 0, bouche: 0, pose: 0 } });
  },
  'POST equipe/retirer': (n) => { joueurs.find((j) => j.id === n).depart = new Date(); changerLien(); },
  'POST equipe/admin': (n, b) => { joueurs.find((j) => j.id === n).admin = b.admin; },
};

export async function repondre(chemin, corps) {
  await new Promise((ok) => setTimeout(ok, 120));
  const url = new URL(chemin, 'http://demo/');
  const [quoi, n, action] = url.pathname.slice(1).split('/');
  const route = ROUTES[`${corps ? 'POST' : 'GET'} ${quoi}${action ? `/${action}` : ''}`] ?? refuser('Cette page n’existe pas.', 404);
  // comme à travers le réseau : des copies, avec des dates en texte
  return JSON.parse(JSON.stringify(route(n, corps, url.searchParams) ?? { ok: true }));
}
