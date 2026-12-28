// Ce que les écrans disent du jeu : quoi faire ensuite, comment nommer un écart, quoi envoyer à l'équipe.
import { BONUS } from '../server/regles.js';
import { enumerer, lienVers, moment, nb, ordinal } from './outils.js';

// 0 révélation à voir, 1 à parier, 2 pari posé, 3 en attente du chiffre, 4 joué
export const urgence = (c) => (c.etat === 'revele' ? (c.vu ? 4 : 0) : c.etat === 'ouvert' ? (c.monPari && !c.jaugeChangee ? 2 : 1) : 3);
export const parUrgence = (a, b) => urgence(a) - urgence(b) || (urgence(a) === 4 ? -1 : 1) * (new Date(a.cloture) - new Date(b.cloture));
export const aFaire = (concerts) => concerts.filter((c) => c.etat !== 'annule' && urgence(c) < 2).sort(parUrgence);
// Ce qui vient après un concert : on finit d'abord ce qu'on a commencé, parier ou découvrir les résultats.
export function suite(concerts, c) {
  const reste = aFaire(concerts).filter((x) => x.id !== c.id);
  const genre = c.etat === 'revele' ? 0 : 1;
  const memes = reste.filter((x) => urgence(x) === genre);
  return { prochain: memes[0] ?? reste[0], memes: memes.length };
}

// De combien on s'est trompé, en proportion (0.1 : 10 % trop haut, -0.1 : 10 % trop bas).
export const erreur = (mise, vendus) => (mise + 10) / (vendus + 10) - 1;

// À 2 % près, c'est « pile poil » : le même seuil pendant la révélation et sur les écrans de résultat.
export const pilePoil = (ecart, vendus) => Math.abs(erreur(vendus + ecart, vendus)) <= 0.02;

// `points` comprend le bonus : 1 000 sans lui, c'est un « complet » bien vu.
export function verdict({ ecart, gagnant, points }, vendus) {
  const e = Math.abs(erreur(vendus + ecart, vendus));
  if (points - (gagnant ? BONUS : 0) >= 1000 || pilePoil(ecart, vendus)) return { mot: 'Pile poil !', humeur: 'fier' };
  if (gagnant) return { mot: 'Le plus proche !', humeur: 'fier' };
  if (e <= 0.1) return { mot: 'À un poil près', humeur: 'content' };
  if (e <= 0.3) return { mot: 'Pas loin', humeur: 'content' };
  if (e <= 0.7) return { mot: 'Un peu à côté', humeur: 'calme' };
  return { mot: 'Dans les choux', humeur: 'depite' };
}
export const deCombien = (ecart) => (ecart === 0 ? 'le compte exact' : `${nb(Math.abs(ecart))} de ${ecart > 0 ? 'trop' : 'moins'}`);

/* ---------- Messages à partager ---------- */

export const invitation = (c) => `🎟️ ${c.artiste}, ${c.salle} : combien de billets vendus ${c.gros ? 'dès le lendemain' : 'en une semaine'} ? Tu as jusqu’à ${moment(c.cloture)} pour parier.\n${lienVers(`/concert/${c.id}`)}`;
export const annonce = (c) => `🥁 ${c.artiste}, ${c.salle} : le chiffre est tombé. La révélation est prête.\n${lienVers(`/concert/${c.id}`)}`;
// Plusieurs concerts d'un coup : un seul message plutôt qu'une rafale dans le groupe.
export const invitations = (liste) => `🎟️ ${liste.length} paris ouverts sur Pile Poil :\n${liste.map((c) => `• ${c.artiste}, ${c.salle} : jusqu’à ${moment(c.cloture)}`).join('\n')}\n${lienVers('/')}`;
export const annonces = (liste) => `🥁 ${liste.length} chiffres sont tombés : ${enumerer(liste.map((c) => c.artiste), 9)}. Les révélations sont prêtes.\n${lienVers('/')}`;
// Le score sans le chiffre vendu : les autres n'ont peut-être pas encore vu la révélation.
export function vantardise(c, moi, rang, sur) {
  const pleines = Math.round(Math.min(1000, moi.points) / 200);
  return `🎯 Pile Poil, ${c.artiste}\n${'🟨'.repeat(pleines)}${'⬜'.repeat(5 - pleines)} ${nb(moi.points)} points, ${ordinal(rang)} sur ${sur}\n${lienVers(`/concert/${c.id}`)}`;
}
