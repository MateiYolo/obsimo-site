// Trois révélations, qui tournent d'un concert à l'autre : le théâtre, la course, le compte à rebours. À chaque passage
// du compte à rebours, sa finale change. `tour` est la place du concert dans la suite des relevés : toute l'équipe voit
// donc la même, et jamais deux fois la même d'affilée. Il y a quatre palettes : à trois révélations et trois finales,
// chacune finit par passer dans toutes les couleurs.
import { creerCourse } from './course.js';
import { creerRebours } from './rebours.js';
import { creerRevelation } from './revelation.js';

export const FINALES = ['projecteur', 'podium', 'paris'];
const finale = (tour) => FINALES[Math.floor(tour / 3) % 3];
export const choisir = (tour) => ['theatre', 'course', finale(tour)][tour % 3];

export function creerMise(el, donnees, rappels) {
  const tour = donnees.tour ?? donnees.concert.id - 1;
  const mise = donnees.mise ?? choisir(tour);
  if (mise === 'theatre') return creerRevelation(el, donnees, rappels);
  // La course est faite de mouvements de caméra : pas pour ceux qui ont demandé moins d'animations. Ils ont un
  // compte à rebours à la place, avec une autre finale que celle du concert suivant.
  if (mise === 'course' && !matchMedia('(prefers-reduced-motion: reduce)').matches) return creerCourse(el, donnees, rappels);
  return creerRebours(el, { ...donnees, finale: mise === 'course' ? finale(tour + 3) : mise }, rappels);
}
