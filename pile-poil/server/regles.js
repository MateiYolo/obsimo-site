// Les règles du jeu : points, classement, trimestres, date du relevé.
// Fonctions pures, partagées par le serveur (Edge Function) et l'interface. Rien n'est stocké : tout se recalcule
// à partir des paris et du chiffre déclaré, donc corriger un chiffre corrige les points et le classement.

export const DUREES = ['1h', '3h', 'jour', 'releve']; // « complet en… » : < 1 h, < 3 h, dans la journée, avant le relevé
export const BONUS = 100;
export const MIN_CONCERTS = 5; // un trimestre plus court s'ajoute au suivant
export const MIN_PARIS = 5; // pour prétendre à la couronne
export const MIN_PARIS_MOIS = 3; // pour être le meilleur du mois

// 0 à 1000, sur l'écart en proportion. Le + 10 évite de massacrer tout le monde quand il se vend 4 billets.
const distance = (pari, vendus) => Math.abs(Math.log((pari + 10) / (vendus + 10)));
export const points = (pari, vendus) => Math.round(1000 * Math.exp(-2 * distance(pari, vendus)));

// De combien on s'est trompé, en proportion (0.1 : 10 % trop haut, -0.1 : 10 % trop bas).
export const erreur = (mise, vendus) => (mise + 10) / (vendus + 10) - 1;

// paris : [{ joueur, montant, complet, duree }], resultat : { vendus, complet, duree }
// → les paris triés du meilleur au pire, avec points (bonus compris), bonus, ecart, gagnant, plantade.
export function noter(paris, resultat) {
  const plein = resultat.complet && paris.some((p) => p.complet);
  const trouvee = plein && paris.some((p) => p.complet && p.duree === resultat.duree);
  const notes = paris.map((p) => ({
    ...p,
    ecart: p.montant - resultat.vendus,
    points: resultat.complet && p.complet ? 1000 : points(p.montant, resultat.vendus),
  }));
  // le plus proche se juge comme les points, en proportion, et avant l'arrondi : le gagnant est toujours en tête
  const mini = Math.min(...paris.map((p) => distance(p.montant, resultat.vendus)));
  const pire = Math.min(...notes.map((n) => n.points));
  const meilleur = Math.max(...notes.map((n) => n.points));
  for (const n of notes) {
    // complet annoncé et arrivé : le bonus va à ceux qui ont trouvé la bonne durée, ou à tous ceux qui ont dit complet si
    // personne ne l'a ; sinon au(x) plus proche(s)
    n.gagnant = plein ? n.complet && (!trouvee || n.duree === resultat.duree) : distance(n.montant, resultat.vendus) === mini;
    n.plantade = !n.gagnant && pire < meilleur && n.points === pire;
    n.bonus = n.gagnant ? BONUS : 0;
    n.points += n.bonus;
  }
  return notes.sort((a, b) => b.points - a.points || Math.abs(a.ecart) - Math.abs(b.ecart));
}

// joueurs : [{ id, arrivee, depart }], concerts révélés : [{ cloture, notes }] (dates comparables avec >).
// Moyenne des paris ; un quart des concerts (arrondi au-dessus) peut être raté, chaque oubli au-delà vaut 0.
export function classer(joueurs, concerts) {
  const lignes = joueurs.map((j) => {
    const siens = concerts.filter((c) => c.cloture > j.arrivee && (!j.depart || c.cloture <= j.depart));
    const notes = siens.map((c) => c.notes.find((n) => n.joueur === j.id)).filter(Boolean);
    const zeros = Math.max(0, siens.length - notes.length - Math.ceil(siens.length / 4));
    return {
      joueur: j.id,
      paris: notes.length,
      concerts: siens.length,
      zeros,
      gagnes: notes.filter((n) => n.gagnant).length,
      moyenne: notes.length ? Math.round(notes.reduce((t, n) => t + n.points, 0) / (notes.length + zeros)) : 0,
      trophee: notes.length >= MIN_PARIS,
    };
  });
  const ordre = (a, b) => b.moyenne - a.moyenne || b.gagnes - a.gagnes;
  const tries = lignes.filter((l) => l.paris).sort(ordre);
  tries.forEach((l, i) => { l.rang = i && !ordre(tries[i - 1], l) ? tries[i - 1].rang : i + 1; });
  return tries;
}

/* ---------- Dates (chaînes AAAA-MM-JJ, à l'heure de Paris) ---------- */

export const jourParis = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
export const plusJours = (jour, n) => new Date(Date.parse(`${jour}T12:00Z`) + n * 864e5).toISOString().slice(0, 10);

export function paques(annee) { // algorithme de Meeus
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return `${String(annee).padStart(4, '0')}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
}

export function chome(jour) {
  if ([0, 6].includes(new Date(`${jour}T12:00Z`).getUTCDay())) return true;
  if (['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].includes(jour.slice(5))) return true;
  const p = paques(Number(jour.slice(0, 4)));
  return [1, 39, 50].some((n) => plusJours(p, n) === jour);
}

// J+7, ou J+1 pour un gros concert, repoussé au jour ouvré suivant.
export function dateReleve(jourVente, gros) {
  let jour = plusJours(jourVente, gros ? 1 : 7);
  while (chome(jour)) jour = plusJours(jour, 1);
  return jour;
}

/* ---------- Trimestres ---------- */

export const trimestre = (jour) => `${jour.slice(0, 4)}-T${Math.ceil(Number(jour.slice(5, 7)) / 3)}`;
const suivant = (t) => (t.endsWith('4') ? `${Number(t.slice(0, 4)) + 1}-T1` : `${t.slice(0, 6)}${Number(t[6]) + 1}`);

// Dernier jour où un chiffre du trimestre peut être corrigé : une semaine après sa fin.
export function dernierJourCorrection(t) {
  const s = suivant(t);
  return plusJours(`${s.slice(0, 4)}-${String(Number(s[6]) * 3 - 2).padStart(2, '0')}-01`, 6);
}

// releves : dates de relevé des concerts joués. → fonction trimestre brut → saison, sachant qu'un trimestre terminé
// avec moins de 5 concerts s'ajoute au suivant.
export function saisons(releves, aujourdhui) {
  const compte = {};
  for (const r of releves) compte[trimestre(r)] = (compte[trimestre(r)] || 0) + 1;
  const courant = trimestre(aujourdhui);
  const cible = {};
  let attente = [], total = 0;
  for (let t = Object.keys(compte).sort()[0]; t && t <= courant; t = suivant(t)) {
    attente.push(t);
    total += compte[t] || 0;
    if (t === courant || total >= MIN_CONCERTS) {
      for (const x of attente) cible[x] = t;
      attente = [];
      total = 0;
    }
  }
  return (t) => cible[t] || t;
}
