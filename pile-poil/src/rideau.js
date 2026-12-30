// L'écran de chargement, posé dans index.html pour s'afficher avant le code. Il cache la page le temps que les monstres
// soient dessinés, puis se lève une seule fois.
const el = document.getElementById('rideau');
const barre = el?.querySelector('.barre i');
let leve = !el;

export const rideauLeve = () => leve;

export function avancerRideau(part, mots) {
  if (leve) return;
  barre.style.transform = `scaleX(${part})`;
  if (mots) el.querySelector('p').textContent = mots;
}

export function leverRideau() {
  if (leve) return;
  leve = true;
  el.classList.add('leve');
  setTimeout(() => el.remove(), 600);
}
