// Le pari, la révélation et les monstres. Contrat avec le reste de l'app : README.md.
// La 3D n'est téléchargée qu'à l'ouverture d'un de ces écrans : la liste des concerts reste légère.
import './salle.css';

// Une page restée ouverte pendant une mise en ligne demande des fichiers qui n'existent plus : la recharger suffit. Une
// seule fois par minute, et seulement si le site répond, pour ne pas tourner en rond ni perdre la page hors ligne.
async function rafraichir() {
  try {
    if (Date.now() - Number(sessionStorage.getItem('pp-recharge')) < 6e4) return false;
    if (!(await fetch(location.href, { cache: 'no-store' })).ok) return false;
    sessionStorage.setItem('pp-recharge', Date.now());
    location.reload();
    return true;
  } catch {
    return false;
  }
}

function panne(el, { surFin }) {
  el.innerHTML = `<div class="pp-panne" role="alert"><p>${surFin ? 'L’animation' : 'L’écran de pari'} n’a pas pu se charger. Vérifie ta connexion.</p>
    <button type="button" class="gros-bouton">Recharger la page</button>${surFin ? '<button type="button" class="lien">Voir le résultat sans l’animation</button>' : ''}</div>`;
  const [recharger, voir] = el.querySelectorAll('button');
  recharger.onclick = () => location.reload();
  if (voir) voir.onclick = () => surFin();
}

const differer = (charger) => (el, donnees, rappels) => {
  let module, vivant = true;
  charger().then(
    (ouvrir) => { if (vivant) module = ouvrir(el, donnees, rappels); },
    async () => { if (!(await rafraichir()) && vivant) panne(el, rappels); },
  );
  return { detruire() { vivant = false; module?.detruire(); el.replaceChildren(); } };
};

export const ouvrirPari = differer(() => import('./pari.js').then((m) => m.creerPari));
export const ouvrirRevelation = differer(() => import('./mises.js').then((m) => m.creerMise));

// À appeler quand on sait que la révélation va venir : le code et les monstres sont là quand on appuie sur le bouton.
export const preparerRevelation = (monstres) =>
  Promise.all([import('./mises.js'), import('./moules.js').then((m) => m.chargerMonstres(monstres.map((x) => x.type)))]).catch(() => {});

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
    { monstre, palette, humeur, voisin } = donnees;
  const panne = () => {
    if (!detruit) surPanne?.();
  };
  vivant()
    .then((m) => {
      if (detruit) return;
      module = m.creerMonstre(el, { monstre, palette, humeur, voisin }, { surPret });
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
