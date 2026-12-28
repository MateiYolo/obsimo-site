// Le pari et la révélation. Contrat avec le reste de l'app : README.md.
// La 3D n'est téléchargée qu'à l'ouverture d'un de ces écrans : la liste des concerts reste légère.
import './salle.css';

const differer = (charger) => (el, donnees, rappels) => {
  let module, vivant = true;
  charger().then(
    (ouvrir) => { if (vivant) module = ouvrir(el, donnees, rappels); },
    () => { if (vivant) el.innerHTML = '<p class="pp-panne" role="alert">La salle n’a pas pu se charger. Vérifie ta connexion et recharge la page.</p>'; },
  );
  return { detruire() { vivant = false; module?.detruire(); el.replaceChildren(); } };
};

export const ouvrirPari = differer(() => import('./pari.js').then((m) => m.creerPari));
export const ouvrirRevelation = differer(() => import('./revelation.js').then((m) => m.creerRevelation));
