import { useSyncExternalStore } from 'react';

export { DUREES } from '../server/regles.js';

export const nb = (n) => n.toLocaleString('fr-FR');
export const NOM_DUREE = { '1h': 'Moins d’1 h', '3h': 'Moins de 3 h', jour: 'Dans la journée', releve: 'Avant le relevé' };
export const pluriel = (n, mot) => `${nb(n)} ${mot}${n > 1 ? 's' : ''}`;

const format = (options) => { const f = new Intl.DateTimeFormat('fr-FR', options); return (d) => f.format(typeof d === 'string' && d.length === 10 ? new Date(`${d}T12:00`) : new Date(d)); };
export const jour = format({ weekday: 'long', day: 'numeric', month: 'long' });
export const jourAn = format({ day: 'numeric', month: 'long', year: 'numeric' });
export const heure = (d) => format({ hour: 'numeric', minute: '2-digit' })(d).replace(':', ' h ').replace(' h 00', ' h');
export const moment = (d) => `${jour(d)} à ${heure(d)}`;

export function dans(d) {
  const min = Math.max(1, Math.round((new Date(d) - Date.now()) / 6e4));
  if (min < 60) return pluriel(min, 'minute');
  if (min < 48 * 60) return `${Math.round(min / 60)} h`;
  return pluriel(Math.round(min / 1440), 'jour');
}

export const participation = (n, total) => `${n} sur ${total} ${n > 1 ? 'ont' : 'a'} parié`;
export const montant = (p) => (p.complet ? `Complet, ${NOM_DUREE[p.duree].toLowerCase()}` : pluriel(p.montant ?? p.pari, 'billet'));

/* ---------- Serveur ---------- */

export async function api(chemin, corps) {
  let r;
  try {
    r = await fetch(`/pile-poil/api/${chemin}`, corps && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  } catch {
    throw new Error('Pas de réseau. Réessaie quand ça capte.');
  }
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(json.erreur || 'Ça a coincé. Réessaie dans un instant.'), { status: r.status });
  return json;
}

/* ---------- Navigation ---------- */

const BASE = '/pile-poil';
const chemin = () => location.pathname.slice(BASE.length).replace(/\/+$/, '') || '/';
const abonner = (f) => { addEventListener('popstate', f); return () => removeEventListener('popstate', f); };
export const useChemin = () => useSyncExternalStore(abonner, chemin);
export function aller(vers, { remplacer } = {}) {
  history[remplacer ? 'replaceState' : 'pushState'](null, '', BASE + vers);
  dispatchEvent(new PopStateEvent('popstate'));
  scrollTo(0, 0);
}
export const lienVers = (vers) => location.origin + BASE + vers;
