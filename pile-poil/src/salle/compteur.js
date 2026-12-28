// Le chiffre dans le soleil : un compteur à rouleaux.
const ROULEAU = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, '?'].map((c) => `<i>${c}</i>`).join('');

export class Compteur {
  constructor(el) {
    this.el = el;
    this.cols = [];
    this.v = -1;
    this.mot = null;
    el.innerHTML = '<span class="pp-rouleaux" aria-hidden="true"></span><span class="pp-mot"></span>';
    [this.zone, this.elMot] = el.children;
  }
  // Affiche v, même entre deux chiffres : les rouleaux tournent avec les unités, comme un compteur kilométrique.
  mettre(v) {
    if (this.v === v) return;
    this.v = v;
    const n = Math.max(1, String(Math.floor(v + 1e-6)).length);
    if (n !== this.cols.length) {
      while (this.cols.length < n) {
        const c = document.createElement('span');
        c.innerHTML = `<b>${ROULEAU}</b>`;
        this.zone.prepend(c);
        this.cols.unshift(c.firstChild);
      }
      while (this.cols.length > n) {
        this.zone.firstChild.remove();
        this.cols.shift();
      }
      [...this.zone.children].forEach((c, i) => c.classList.toggle('mille', i > 0 && (n - i) % 3 === 0));
      this.el.style.setProperty('--n', n + (n > 3 ? 0.3 : 0));
    }
    let reste = v % 1;
    for (let k = 0; k < n; k++) {
      const x = Math.floor(v / 10 ** k + 1e-9) % 10;
      this.cols[n - 1 - k].style.transform = `translateY(${-(x + reste) / 0.12}%)`;
      reste = x === 9 ? reste : 0;
    }
  }
  cacher(oui) {
    this.el.classList.toggle('secret', oui);
  }
  ecrire(mot) {
    if (this.mot === mot) return;
    this.mot = mot;
    this.elMot.textContent = mot ?? '';
    this.el.classList.toggle('en-mots', !!mot);
  }
}
