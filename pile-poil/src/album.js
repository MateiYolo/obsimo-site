// Les portraits déjà dessinés, gardés dans le navigateur d'une visite à l'autre : les refaire tous à chaque ouverture
// bloquait la page plusieurs secondes. __DESSIN__ change quand le code des monstres change, et vide l'album.
/* global __DESSIN__ */
const MAX = 600;
const fini = (r) => new Promise((ok, non) => { r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });

async function ouvrir() {
  const demande = indexedDB.open('pile-poil', 1);
  demande.onupgradeneeded = () => demande.result.createObjectStore('portraits');
  const base = await fini(demande);
  const portraits = base.transaction('portraits', 'readwrite').objectStore('portraits');
  const [version, combien] = await Promise.all([fini(portraits.get('version')), fini(portraits.count())]);
  if (version !== __DESSIN__ || combien > MAX) {
    portraits.clear();
    portraits.put(__DESSIN__, 'version');
  }
  return base;
}
// Sans album (navigation privée, navigateur bloqué), on redessine, comme avant.
const base = Promise.race([
  (async () => ouvrir())().catch(() => null),
  new Promise((ok) => setTimeout(ok, 1500, null)),
]);

export async function lirePortrait(cle) {
  try {
    return await fini((await base).transaction('portraits').objectStore('portraits').get(cle));
  } catch {
    return undefined;
  }
}
export async function garderPortrait(cle, url) {
  try {
    (await base).transaction('portraits', 'readwrite').objectStore('portraits').put(url, cle);
  } catch { /* tant pis, on le redessinera */ }
}
