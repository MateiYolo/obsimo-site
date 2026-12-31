// Cinq révélations, qui tournent d'un concert à l'autre. `tour` est la place du concert dans la suite des relevés :
// toute l'équipe voit donc la même, et jamais deux fois la même d'affilée. Il y a quatre palettes : à cinq, chaque
// révélation finit par passer dans toutes les couleurs.
import { creerCourse } from './course.js';
import { creerRebours } from './rebours.js';
import { creerRevelation } from './revelation.js';

export const MISES = ['projecteur', 'theatre', 'podium', 'course', 'paris'];
export const choisir = (tour) => MISES[tour % MISES.length];

export function creerMise(el, donnees, rappels) {
  const mise = donnees.mise ?? choisir(donnees.tour ?? donnees.concert.id - 1);
  if (mise === 'theatre') return creerRevelation(el, donnees, rappels);
  // La course est faite de mouvements de caméra : pas pour ceux qui ont demandé moins d'animations.
  if (mise === 'course' && !matchMedia('(prefers-reduced-motion: reduce)').matches) return creerCourse(el, donnees, rappels);
  return creerRebours(el, { ...donnees, finale: mise === 'course' ? 'projecteur' : mise }, rappels);
}
