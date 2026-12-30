// Quatre révélations, qui tournent d'un concert à l'autre. `tour` est la place du concert dans la suite des relevés :
// toute l'équipe voit donc la même. La suite se décale d'un cran tous les quatre concerts, pour ne pas rester collée
// à la palette, et sans jamais redonner deux fois la même d'affilée.
import { creerRebours } from './rebours.js';
import { creerRevelation } from './revelation.js';

export const MISES = ['projecteur', 'theatre', 'podium', 'paris'];
export const choisir = (tour) => MISES[(tour + Math.floor(tour / 4)) % 4];

export function creerMise(el, donnees, rappels) {
  const mise = donnees.mise ?? choisir(donnees.tour ?? donnees.concert.id - 1);
  return mise === 'theatre' ? creerRevelation(el, donnees, rappels) : creerRebours(el, { ...donnees, finale: mise }, rappels);
}
