// Ce que les écrans disent du jeu : quoi faire ensuite, comment nommer un écart, quoi partager.
import { BONUS, erreur } from '../server/regles.js';
import { lienVers, nb, nomSaison, ordinal } from './outils.js';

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

/* ---------- À partager ---------- */

// Vers l'équipe, le lien seul, sans message : Jeanne parle à son équipe avec ses mots.
// `cle` : le secret qui permet de s'inscrire, seule la billetterie le connaît.
export const lienEquipe = (vers, cle) => lienVers(vers) + (cle ? `?i=${cle}` : '');
export const palmares = ({ saison, lignes }) => `👑 ${nomSaison(saison)} terminé sur Pile Poil !\n${lignes.map((l) => `${['🥇', '🥈', '🥉'][l.rang - 1] ?? '🥉'} ${l.joueur.pseudo}, ${nb(l.moyenne)} points de moyenne`).join('\n')}\n${lienVers('/classement')}`;
// Le score sans le chiffre vendu : les autres n'ont peut-être pas encore vu la révélation.
export function vantardise(c, moi, rang, sur) {
  const pleines = Math.round(Math.min(1000, moi.points) / 200);
  return `🎯 Pile Poil, ${c.artiste}\n${'🟨'.repeat(pleines)}${'⬜'.repeat(5 - pleines)} ${nb(moi.points)} points, ${ordinal(rang)} sur ${sur}\n${lienVers(`/concert/${c.id}`)}`;
}
