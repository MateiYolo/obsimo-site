import { useEffect, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export { DUREES } from '../server/regles.js';

/* ---------- Mots et nombres ---------- */

export const nb = (n) => n.toLocaleString('fr-FR');
export const NOM_DUREE = { '1h': 'Moins d’1 h', '3h': 'Moins de 3 h', jour: 'Dans la journée', releve: 'Après le 1er jour' };
export const pluriel = (n, mot) => `${nb(n)} ${mot}${Math.abs(n) > 1 ? 's' : ''}`;
export const ordinal = (n) => (n === 1 ? '1er' : `${n}e`);
export const nomSaison = (s) => `${ordinal(Number(s[6]))} trimestre ${s.slice(0, 4)}`;
export const nomMois = (m) => new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(new Date(`${m}-15T12:00`));
export const lieu = (c) => [c.salle, c.ville].filter(Boolean).join(', ');
export const pari = (p) => (p.complet ? 'complet' : pluriel(p.montant ?? p.pari, 'billet'));
export const enumerer = (noms, max = 3) => {
  const reste = noms.length - max;
  const vus = reste > 1 ? noms.slice(0, max) : noms;
  const fin = reste > 1 ? `${reste} autres` : vus.at(-1);
  const debut = reste > 1 ? vus : vus.slice(0, -1);
  return debut.length ? `${debut.join(', ')} et ${fin}` : fin;
};

/* ---------- Dates ---------- */

const format = (options) => { const f = new Intl.DateTimeFormat('fr-FR', options); return (d) => f.format(typeof d === 'string' && d.length === 10 ? new Date(`${d}T12:00`) : new Date(d)); };
export const jour = format({ weekday: 'long', day: 'numeric', month: 'long' });
export const jourCourt = format({ weekday: 'short', day: 'numeric', month: 'short' });
const memeJour = (a, b) => a.toDateString() === b.toDateString();
// « aujourd’hui », « demain », sinon le jour écrit en long ou en court
export function bientot(d, ecrire = jour) {
  const cible = new Date(`${d}T12:00`), t = new Date();
  if (cible < t || memeJour(cible, t)) return 'aujourd’hui';
  return memeJour(cible, new Date(t.getTime() + 864e5)) ? 'demain' : ecrire(d);
}
const heure = (d) => format({ hour: 'numeric', minute: '2-digit' })(d).replace(':', '\u00a0h\u00a0').replace('h\u00a000', 'h');
// Les paris ferment à minuit quand le jour de la mise en vente commence : on écrit « la veille à 23 h 59 », sans doute possible sur le jour.
// Les concerts créés quand on choisissait encore une heure la gardent, et on l'écrit.
export const finParis = (d) => {
  const t = new Date(d);
  const fin = t.getHours() || t.getMinutes() ? t : t - 1;
  return `${jour(fin)} à ${heure(fin)}`;
};

const deuxChiffres = (n) => String(n).padStart(2, '0');
export function rebours(d, t = Date.now()) {
  const s = Math.max(0, Math.round((new Date(d) - t) / 1000));
  if (s < 3600) return `${Math.floor(s / 60)}:${deuxChiffres(s % 60)}`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ${deuxChiffres(Math.floor((s % 3600) / 60))}`;
  if (s < 172800) return `${Math.floor(s / 3600)} h`;
  return pluriel(Math.round(s / 86400), 'jour');
}
// Compte à rebours vivant : à la seconde dans la dernière heure, à la minute avant.
export function useRebours(d) {
  const [t, setT] = useState(Date.now);
  const court = new Date(d) - t < 3.6e6;
  useEffect(() => { const i = setInterval(() => setT(Date.now()), court ? 1000 : 20000); return () => clearInterval(i); }, [court]);
  return rebours(d, t);
}

/* ---------- Serveur ---------- */

const RACINE = '/pile-poil';
export const DEMO = location.pathname.startsWith(`${RACINE}/demo`);
const BASE = DEMO ? `${RACINE}/demo` : RACINE;

export async function api(chemin, corps) {
  if (DEMO) return (await import('./demo/serveur.js')).repondre(chemin, corps);
  let r;
  try {
    const enRoute = chemin === 'accueil' && window.accueilEnRoute; // la première demande est partie d'index.html
    if (enRoute) window.accueilEnRoute = null;
    r = await (enRoute || fetch(`${RACINE}/api/${chemin}`, corps && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }));
  } catch {
    throw new Error('Pas de réseau. Réessaie quand tu auras du réseau.');
  }
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(json.erreur || 'Ça n’a pas marché. Réessaie dans un instant.'), { status: r.status });
  return json;
}

/* ---------- Navigation ---------- */

// Le lien que Jeanne envoie porte un secret (?i=…) qui permet de s'inscrire. Une fois connecté, il quitte la barre
// d'adresse, pour ne pas repartir avec un lien copié de là.
export const INVITATION = new URLSearchParams(location.search).get('i') ?? undefined;
export const oublierInvitation = () => { if (new URLSearchParams(location.search).has('i')) history.replaceState(null, '', location.pathname); };

export const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const chemin = () => location.pathname.slice(BASE.length).replace(/\/+$/, '') || '/';
const abonner = (f) => { addEventListener('popstate', f); return () => removeEventListener('popstate', f); };
export const useChemin = () => useSyncExternalStore(abonner, chemin);
export const lienVers = (vers) => location.origin + BASE + vers;
export const adresse = (vers) => BASE + vers;

// L'affiche touchée s'agrandit jusqu'à devenir l'écran du concert (view-transition-name dans les composants).
export function aller(vers, { remplacer } = {}) {
  if (vers === chemin()) return scrollTo({ top: 0, behavior: 'smooth' });
  const changer = () => {
    history[remplacer ? 'replaceState' : 'pushState'](null, '', BASE + vers);
    flushSync(() => dispatchEvent(new PopStateEvent('popstate')));
    scrollTo(0, 0);
  };
  if (!document.startViewTransition || calme()) return changer();
  // une transition interrompue par la suivante n'est pas une erreur
  const t = document.startViewTransition(changer);
  for (const p of [t.ready, t.finished]) p.catch(() => {});
}

/* ---------- Petites sensations ---------- */

export const vibrer = (motif = 8) => navigator.vibrate?.(motif);
export const dire = (texte) => dispatchEvent(new CustomEvent('pp-dire', { detail: texte }));
export async function copier(lien) {
  vibrer();
  try {
    await navigator.clipboard.writeText(lien);
    dire('Lien copié');
  } catch {
    dire(lien); // copie refusée par le navigateur : au moins le montrer
  }
}
export async function partager(texte) {
  vibrer();
  if (navigator.share && matchMedia('(pointer: coarse)').matches) return navigator.share({ text: texte }).catch(() => {});
  try {
    await navigator.clipboard.writeText(texte);
    dire('Message copié, colle-le dans WhatsApp');
  } catch {
    open(`https://wa.me/?text=${encodeURIComponent(texte)}`, '_blank', 'noopener');
  }
}
