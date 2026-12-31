// Ce que les écrans disent du jeu : quoi faire ensuite, comment nommer un écart, quoi envoyer à l'équipe.
import { BONUS, erreur } from '../server/regles.js';
import { enumerer, finParis, lienVers, nb, nomSaison, ordinal } from './outils.js';

export { erreur };

// La jauge ou la prévente a changé depuis le pari : à revoir.
export const aRevoir = (c) => c.jaugeChangee || c.preventeChangee;
// 0 révélation à voir, 1 à parier, 2 pari posé, 3 en attente du chiffre, 4 joué
export const urgence = (c) => (c.etat === 'revele' ? (c.vu ? 4 : 0) : c.etat === 'ouvert' ? (c.monPari && !aRevoir(c) ? 2 : 1) : 3);
// un pari qui ferme dans la journée passe devant les résultats : eux peuvent attendre
const presse = (c) => urgence(c) === 1 && new Date(c.cloture) - Date.now() < 864e5;
export const parUrgence = (a, b) => presse(b) - presse(a) || urgence(a) - urgence(b) || (urgence(a) === 4 ? -1 : 1) * (new Date(a.cloture) - new Date(b.cloture));
export const aFaire = (concerts) => concerts.filter((c) => c.etat !== 'annule' && urgence(c) < 2).sort(parUrgence);
// Ce qui vient après un concert : on finit d'abord ce qu'on a commencé, parier ou découvrir les résultats.
export function suite(concerts, c) {
  const reste = aFaire(concerts).filter((x) => x.id !== c.id);
  const genre = c.etat === 'revele' ? 0 : 1;
  const memes = reste.filter((x) => urgence(x) === genre);
  return { prochain: memes[0] ?? reste[0], memes: memes.length };
}

// À 2 % près, c'est « pile poil » : le même seuil pendant la révélation et sur les écrans de résultat.
export const pilePoil = (ecart, vendus) => Math.abs(erreur(vendus + ecart, vendus)) <= 0.02;

// `points` comprend le bonus : 1 000 sans lui, c'est un « complet » bien vu.
export function verdict({ ecart, gagnant, points }, vendus) {
  const net = points - (gagnant ? BONUS : 0);
  if (net >= 1000 || pilePoil(ecart, vendus)) return { mot: 'Pile poil !', humeur: 'fier' };
  if (gagnant) return { mot: 'Le plus proche !', humeur: 'fier' };
  if (net >= 800) return { mot: 'Très proche', humeur: 'content' };
  if (net >= 600) return { mot: 'Pas loin', humeur: 'content' };
  if (net >= 350) return { mot: 'Assez loin', humeur: 'calme' };
  return { mot: 'Très loin', humeur: 'depite' };
}
export const deCombien = (ecart) => (ecart === 0 ? 'le chiffre exact' : `${nb(Math.abs(ecart))} trop ${ecart > 0 ? 'haut' : 'bas'}`);

/* ---------- Messages à partager ---------- */

// `cle` : le secret qui permet de s'inscrire, seule la billetterie le connaît. Un seul message pour l'équipe, inscrite ou non.
const avec = (cle) => (cle ? `?i=${cle}` : '');
export const inscription = (cle) => `🎯 On joue à Pile Poil : devine combien de billets chaque concert va vendre, le plus proche gagne. Inscris-toi avec ton mail :\n${lienVers('/')}${avec(cle)}`;
export const invitation = (c, cle) => `🎟️ ${c.artiste}, ${c.salle} : combien de billets vendus ${c.gros ? 'au bout d’un jour' : 'au bout d’une semaine'} ? Parie jusqu’au ${finParis(c.cloture)}.\n${lienVers(`/concert/${c.id}`)}${avec(cle)}`;
export const annonce = (c) => `🥁 ${c.artiste}, ${c.salle} : le résultat est arrivé. Viens voir qui a gagné.\n${lienVers(`/concert/${c.id}`)}`;
export const correction = (c) => `✏️ ${c.artiste}, ${c.salle} : le chiffre des ventes a été corrigé. Les points et le classement ont été recalculés, viens voir.\n${lienVers(`/concert/${c.id}`)}`;
// Plusieurs concerts d'un coup : un seul message plutôt qu'une rafale dans le groupe.
export const invitations = (liste, cle) => `🎟️ ${liste.length} paris ouverts sur Pile Poil :\n${liste.map((c) => `• ${c.artiste}, ${c.salle} : jusqu’au ${finParis(c.cloture)}`).join('\n')}\n${lienVers('/')}${avec(cle)}`;
export const annonces = (liste) => `🥁 ${liste.length} résultats sont arrivés : ${enumerer(liste.map((c) => `${c.artiste} (${c.ville || c.salle})`), 9)}. Viens voir qui a gagné.\n${lienVers('/')}`;
export const palmares = ({ saison, lignes }) => `👑 ${nomSaison(saison)} terminé sur Pile Poil !\n${lignes.map((l) => `${['🥇', '🥈', '🥉'][l.rang - 1] ?? '🥉'} ${l.joueur.pseudo}, ${nb(l.moyenne)} points de moyenne`).join('\n')}\n${lienVers('/classement')}`;
// Le score sans le chiffre vendu : les autres n'ont peut-être pas encore vu la révélation.
export function vantardise(c, moi, rang, sur) {
  const pleines = Math.round(Math.min(1000, moi.points) / 200);
  return `🎯 Pile Poil, ${c.artiste}\n${'🟨'.repeat(pleines)}${'⬜'.repeat(5 - pleines)} ${nb(moi.points)} points, ${ordinal(rang)} sur ${sur}\n${lienVers(`/concert/${c.id}`)}`;
}
