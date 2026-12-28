// Le pari, la révélation et les monstres. Contrat avec le reste de l'app : README.md.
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

let webgl;
function aWebgl() {
  if (webgl === undefined) {
    const gl = document.createElement('canvas').getContext('webgl2');
    webgl = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return webgl;
}
const vivant = () => import('./vivant.js');

// Des bustes à fond transparent, un par monstre. null si la 3D est impossible ici.
export const portraits = async (liste, options) =>
  aWebgl() ? vivant().then((m) => m.creerPortraits(liste, options)) : null;

// Un monstre en pied qui vit dans `el`. null si la 3D est impossible ici.
// surPret : il est à l'écran, le repli peut partir. surPanne : le chargement a échoué, le repli reste.
export function ouvrirMonstre(el, donnees, { surPret, surPanne } = {}) {
  if (!aWebgl()) return null;
  let module,
    detruit = false,
    { monstre, palette, humeur } = donnees;
  const panne = () => {
    if (!detruit) surPanne?.();
  };
  vivant()
    .then((m) => {
      if (detruit) return;
      module = m.creerMonstre(el, { monstre, palette, humeur }, { surPret });
      return module.pret;
    })
    .catch(panne);
  return {
    changer(neuf) {
      if (module) module.changer(neuf).catch(panne);
      else {
        monstre = { ...monstre, ...neuf.monstre };
        palette = neuf.palette ?? palette;
        humeur = neuf.humeur ?? humeur;
      }
    },
    detruire() {
      detruit = true;
      module?.detruire();
    },
  };
}
