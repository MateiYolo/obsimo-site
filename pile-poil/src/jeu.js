// Ce que les écrans disent du jeu : quoi faire ensuite, comment nommer un écart, quoi envoyer à l'équipe.
import { lienVers, moment, nb, ordinal } from './outils.js';

// 0 révélation à voir, 1 à parier, 2 pari posé, 3 en attente du chiffre, 4 joué
export const urgence = (c) => (c.etat === 'revele' ? (c.vu ? 4 : 0) : c.etat === 'ouvert' ? (c.monPari && !c.jaugeChangee ? 2 : 1) : 3);
export const parUrgence = (a, b) => urgence(a) - urgence(b) || (urgence(a) === 4 ? -1 : 1) * (new Date(a.cloture) - new Date(b.cloture));
export const aFaire = (concerts) => concerts.filter((c) => c.etat !== 'annule' && urgence(c) < 2).sort(parUrgence);

// De combien on s'est trompé, en proportion (0.1 : 10 % trop haut, -0.1 : 10 % trop bas).
export const erreur = (mise, vendus) => (mise + 10) / (vendus + 10) - 1;

export function verdict({ ecart, gagnant, points }, vendus) {
  const e = Math.abs(erreur(vendus + ecart, vendus));
  if (points >= 1000 || e <= 0.02) return { mot: 'Pile poil !', humeur: 'fier' };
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
// Le score sans le chiffre vendu : les autres n'ont peut-être pas encore vu la révélation.
export function vantardise(c, moi, rang, sur) {
  const pleines = Math.round(Math.min(1000, moi.points) / 200);
  return `🎯 Pile Poil, ${c.artiste}\n${'🟨'.repeat(pleines)}${'⬜'.repeat(5 - pleines)} ${nb(moi.points)} points, ${ordinal(rang)} sur ${sur}\n${lienVers(`/concert/${c.id}`)}`;
}
