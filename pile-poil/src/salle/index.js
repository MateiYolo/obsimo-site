// Version plate du pari et de la révélation, en attendant la 3D. Le contrat est dans README.md.
import { DUREES, NOM_DUREE, nb } from '../outils.js';
import './salle.css';

const RANGS = 10, COLS = 20;
const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ouvrirPari(el, { concert, valeur }, { surChange, surValider, surScelle }) {
  let pari = { montant: 0, complet: false, duree: null, ...valeur };
  let envoi = false, vivant = true;
  el.innerHTML = `
    <div class="salle"><div class="scene"></div><div class="sieges" aria-hidden="true"></div></div>
    <form class="pari">
      <label class="chiffre"><input name="montant" inputmode="numeric" autocomplete="off" aria-label="Ton pari, en billets vendus"><span></span></label>
      <fieldset hidden><legend>Complet en combien de temps ?</legend></fieldset>
      <p class="erreur" role="alert"></p>
      <button class="gros-bouton">Valider mon pari</button>
    </form>`;
  const $ = (s) => el.querySelector(s);
  const sieges = $('.sieges'), champ = $('input'), durees = $('fieldset'), bouton = $('.gros-bouton'), erreur = $('.erreur');
  sieges.innerHTML = Array(RANGS * COLS).fill('<i></i>').join('');
  durees.insertAdjacentHTML('beforeend', DUREES.map((d) => `<label><input type="radio" name="duree" value="${d}"><span>${NOM_DUREE[d]}</span></label>`).join(''));

  const montrer = (saisie) => {
    const part = pari.montant / concert.jauge;
    // la salle se remplit de gauche à droite, comme le doigt
    [...sieges.children].forEach((s, i) => s.classList.toggle('pris', ((i % COLS) * RANGS + Math.floor(i / COLS)) < part * RANGS * COLS));
    if (!saisie) champ.value = pari.complet ? 'Complet' : nb(pari.montant);
    $('.chiffre span').textContent = pari.complet ? `les ${nb(concert.jauge)} places` : `billets sur ${nb(concert.jauge)}`;
    durees.hidden = !pari.complet;
    for (const r of durees.querySelectorAll('input')) r.checked = r.value === pari.duree;
    bouton.disabled = envoi || (pari.complet && !pari.duree);
  };
  const changer = (plus, saisie) => { pari = { ...pari, ...plus }; if (!pari.complet) pari.duree = null; montrer(saisie); surChange?.(pari); };
  const choisir = (n, saisie) => { const montant = Math.min(concert.jauge, Math.max(0, n)); changer({ montant, complet: concert.gros && montant === concert.jauge }, saisie); };

  const salle = $('.salle');
  const viser = (e) => { 
    const r = sieges.getBoundingClientRect(), part = (e.clientX - r.left) / r.width;
    choisir(Math.round((concert.gros && part > .98 ? 1 : part) * concert.jauge)); // le bord droit aimante vers « complet »
  };
  salle.onpointerdown = (e) => { salle.setPointerCapture(e.pointerId); viser(e); };
  salle.onpointermove = (e) => { if (salle.hasPointerCapture(e.pointerId)) viser(e); };
  champ.onfocus = () => { if (pari.complet) champ.value = pari.montant; champ.select(); };
  champ.oninput = () => choisir(Number(champ.value.replace(/\D/g, '')), true);
  champ.onblur = () => montrer();
  durees.onchange = (e) => changer({ duree: e.target.value });
  $('form').onsubmit = async (e) => {
    e.preventDefault();
    if (bouton.disabled) return;
    envoi = true; erreur.textContent = ''; montrer();
    try { await surValider(pari); surScelle?.(); } catch (x) { if (vivant) erreur.textContent = x.message; }
    envoi = false;
    if (vivant) montrer();
  };
  montrer();
  return { detruire() { vivant = false; el.replaceChildren(); } };
}

// Le compteur grimpe jusqu'au chiffre, puis l'app affiche le tableau.
export function ouvrirRevelation(el, { concert, vendus, complet }, { surFin }) {
  let image, pause;
  el.innerHTML = '<div class="reveal"><p></p><strong></strong><p>billets vendus</p><button class="lien">Passer</button></div>';
  el.querySelector('p').textContent = `${concert.artiste}, ${concert.salle}`;
  const arreter = () => { cancelAnimationFrame(image); clearTimeout(pause); };
  const fin = () => { arreter(); surFin(); };
  el.querySelector('button').onclick = fin;
  const chiffre = el.querySelector('strong'), duree = calme() ? 1 : 3500, t0 = performance.now();
  const tic = (t) => {
    const k = Math.min(1, Math.max(0, (t - t0) / duree));
    chiffre.textContent = k === 1 && complet ? 'Complet' : nb(Math.round(vendus * (1 - (1 - k) ** 4)));
    if (k < 1) image = requestAnimationFrame(tic);
    else pause = setTimeout(fin, 1600);
  };
  image = requestAnimationFrame(tic);
  return { detruire() { arreter(); el.replaceChildren(); } };
}
