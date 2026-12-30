// Ce que chaque joueur a le droit de voir. Fonctions pures, partagées par le serveur et la démo (src/demo/serveur.js).
// Deux secrets à tenir : le pari des autres avant le résultat, et le résultat avant d'avoir regardé la révélation.
import { PLACES, garderobes } from './accessoires.js';
import { MIN_PARIS_MOIS, classer, dernierJourCorrection, noter, plusJours, saisons, trimestre } from './regles.js';

const fiche = (c) => ({
  id: c.id, artiste: c.artiste, salle: c.salle, ville: c.ville, date: c.date, jauge: c.jauge, gros: c.gros,
  prevente: c.prevente, palette: (c.id - 1) % 4, cloture: c.cloture, releve: c.releve, rouvert: c.etat === 'ouvert' && !!c.rouvert,
});
// un compte créé à la main dans la base n'a pas encore de monstre
const DE_BASE = { type: 0, couleur: 0, motif: 0, yeux: 0, bouche: 0, pose: 0, tete: null, visage: null, main: null };
export const monstreDe = (j) => ({ ...DE_BASE, ...j.monstre });
// Un joueur tel que `garde` permet de le voir : un accessoire perdu, ou dont on ne sait encore rien, ne se montre pas.
const cartes = (garde) => (j) => {
  const monstre = monstreDe(j);
  for (const p of PLACES) if (!garde.possede(j.id, monstre[p])) monstre[p] = null;
  return { id: j.id, pseudo: j.pseudo || 'Sans nom', monstre };
};
export const garderobeDe = (tout, moi, aujourdhui) => garderobes(tout, reveles(tout, aujourdhui), moi, aujourdhui);

// Les résultats qui ne sont plus un secret pour lui : ceux qu'il a regardés, et ceux d'avant son arrivée.
const connus = ({ concerts, vus }, moi) => new Set([...vus, ...concerts.filter((c) => c.etat === 'revele' && c.cloture <= moi.arrivee).map((c) => c.id)]);

// Concerts révélés, notés, dans l'ordre des relevés, avec la saison de chacun.
export function reveles({ concerts, paris }, aujourdhui) {
  const finis = concerts.filter((c) => c.etat === 'revele').sort((a, b) => a.releve.localeCompare(b.releve) || a.id - b.id);
  const saison = saisons(finis.map((c) => c.releve), aujourdhui);
  return finis.map((c) => ({ ...c, saison: saison(trimestre(c.releve)), notes: noter(paris.filter((p) => p.concert === c.id), c) }));
}

export function vueAccueil(tout, moi, aujourdhui) {
  const { concerts, paris, joueurs } = tout;
  const vus = connus(tout, moi);
  const notes = new Map(reveles(tout, aujourdhui).map((c) => [c.id, c.notes]));
  const actifs = joueurs.filter((j) => !j.depart);
  const { lignes } = vueClassement(tout, moi, null, aujourdhui);
  const garde = garderobeDe(tout, moi, aujourdhui);
  const carte = cartes(garde);
  const rang = lignes.findIndex((l) => l.joueur.id === moi.id);
  const devant = lignes.slice(0, Math.max(0, rang)).findLast((l) => l.rang < lignes[rang].rang);

  // paris d'affilée, du concert fermé le plus récent en remontant
  let serie = 0;
  for (const c of concerts.filter((x) => x.etat === 'ferme' || x.etat === 'revele').toReversed()) {
    if (!paris.some((p) => p.concert === c.id && p.joueur === moi.id)) break;
    serie++;
  }

  return {
    moi: { ...carte(moi), pseudo: moi.pseudo, admin: moi.admin, serie, garderobe: { miens: garde.miens, nouveaux: garde.nouveaux, comptes: garde.comptes, collegues: garde.collegues } },
    bilan: bilan(tout, vus, carte, aujourdhui),
    equipe: actifs.map((j) => ({ ...carte(j), inscrit: !!j.pseudo })),
    classement: rang < 0 ? null : {
      rang: lignes[rang].rang, sur: lignes.length, moyenne: lignes[rang].moyenne,
      devant: devant ? { pseudo: devant.joueur.pseudo, ecart: devant.moyenne - lignes[rang].moyenne } : null,
    },
    concerts: concerts.map((c) => {
      const les = paris.filter((p) => p.concert === c.id);
      const mien = les.find((p) => p.joueur === moi.id);
      const vu = c.etat === 'revele' && vus.has(c.id);
      const note = vu ? notes.get(c.id).find((n) => n.joueur === moi.id) : null;
      return {
        ...fiche(c), etat: c.etat, vu, corrige: vu && !!c.corrige,
        resultat: vu ? { vendus: c.vendus, complet: c.complet, duree: c.duree } : null,
        maNote: note ? { points: note.points, ecart: note.ecart, gagnant: note.gagnant, plantade: note.plantade } : null,
        parieurs: les.map((p) => carte(joueurs.find((j) => j.id === p.joueur))),
        monPari: mien ? { montant: mien.montant, complet: mien.complet, duree: mien.duree } : null,
        jaugeChangee: !!mien && c.etat === 'ouvert' && mien.jauge !== c.jauge,
        preventeChangee: !!mien && c.etat === 'ouvert' && (mien.prevente ?? null) !== (c.prevente ?? null),
      };
    }),
  };
}

// Le trimestre qui vient de se figer, pendant trois semaines : le podium pour toute l'équipe, une fois tout regardé.
function bilan(tout, vus, carte, aujourdhui) {
  const finis = reveles(tout, aujourdhui);
  const saison = [...new Set(finis.map((c) => c.saison))].filter((s) => s < trimestre(aujourdhui)).sort().at(-1);
  if (!saison) return null;
  const fin = dernierJourCorrection(saison), concerts = finis.filter((c) => c.saison === saison);
  if (aujourdhui <= fin || aujourdhui > plusJours(fin, 21) || !concerts.every((c) => vus.has(c.id))) return null;
  const podium = classer(tout.joueurs, concerts).filter((l) => l.trophee).slice(0, 3);
  // les places entre ceux qui ont assez parié
  return podium.length ? { saison, lignes: podium.map((l) => ({ moyenne: l.moyenne, rang: 1 + podium.filter((x) => x.rang < l.rang).length, joueur: carte(tout.joueurs.find((j) => j.id === l.joueur)) })) } : null;
}

export function vueRevelation(tout, moi, id, aujourdhui) {
  const { joueurs } = tout;
  const vus = connus(tout, moi);
  const finis = reveles(tout, aujourdhui);
  const c = finis.find((x) => x.id === id);
  if (!c) return null;
  const carte = cartes(garderobes(tout, finis, moi, aujourdhui));
  // avant / après : seulement avec ce que ce joueur a déjà vu, pour ne pas dévoiler un autre concert
  const base = finis.filter((x) => x.saison === c.saison && x.id !== c.id && vus.has(x.id));
  const rangs = Object.fromEntries(classer(joueurs, base).map((l) => [l.joueur, l.rang]));
  const apres = Object.fromEntries(classer(joueurs, [...base, c]).map((l) => [l.joueur, l]));
  // qui a regardé, sans dire qui : assez pour savoir si on peut en parler dans le groupe
  // au bout de dix jours, ça n'intéresse plus personne
  const equipe = aujourdhui > plusJours(c.releve, 10) ? [] : joueurs.filter((j) => !j.depart && j.pseudo && j.arrivee < c.cloture);
  const spectateurs = equipe.filter((j) => j.id === moi.id || tout.tousVus.some((v) => v.concert === c.id && v.joueur === j.id)).length;
  return {
    spectateurs, equipe: equipe.length,
    concert: fiche(c), vendus: c.vendus, complet: c.complet, duree: c.duree, corrige: !!c.corrige, moiId: moi.id, rumeurs: [],
    joueurs: c.notes.map((n) => ({
      ...carte(joueurs.find((j) => j.id === n.joueur)), pari: n.montant, complet: n.complet, duree: n.duree,
      points: n.points, bonus: n.bonus, gagnant: n.gagnant, plantade: n.plantade, ecart: n.ecart,
      rangAvant: rangs[n.joueur] ?? null, rangApres: apres[n.joueur]?.rang ?? null, moyenne: apres[n.joueur]?.moyenne ?? null,
    })),
  };
}

export function vueClassement(tout, moi, demandee, aujourdhui) {
  const { joueurs } = tout;
  const vus = connus(tout, moi);
  const finis = reveles(tout, aujourdhui);
  const carte = cartes(garderobes(tout, finis, moi, aujourdhui));
  const courante = trimestre(aujourdhui);
  const liste = [...new Set([courante, ...finis.map((c) => c.saison)])].sort().reverse();
  // sans demande : le trimestre en cours, ou le dernier joué tant que celui-ci n'a rien donné
  const vuDans = (s) => finis.some((c) => c.saison === s && vus.has(c.id));
  const saison = liste.includes(demandee) ? demandee : vuDans(courante) ? courante : liste.find(vuDans) ?? courante;
  const concerts = finis.filter((c) => c.saison === saison);
  const visibles = concerts.filter((c) => vus.has(c.id));
  const avant = Object.fromEntries(classer(joueurs, visibles.slice(0, -1)).map((l) => [l.joueur, l.rang]));
  // le meilleur du mois : même calcul, remis à zéro chaque mois, pour que tout reste jouable en fin de trimestre
  const mois = visibles.at(-1)?.releve.slice(0, 7);
  const duMois = classer(joueurs, visibles.filter((c) => c.releve.startsWith(mois))).filter((l) => l.paris >= MIN_PARIS_MOIS);
  const premiers = duMois.filter((l) => l.rang === duMois[0].rang);
  return {
    mois: premiers.length ? { mois, enCours: aujourdhui.startsWith(mois), moyenne: premiers[0].moyenne, joueurs: premiers.map((l) => carte(joueurs.find((j) => j.id === l.joueur))) } : null,
    saison, saisons: liste, concerts: visibles.length, aVoir: concerts.length - visibles.length,
    lignes: classer(joueurs, visibles).map((l) => ({
      ...l,
      joueur: carte(joueurs.find((j) => j.id === l.joueur)),
      avant: avant[l.joueur] ?? null,
      forme: visibles.slice(-5).map((c) => c.notes.find((n) => n.joueur === l.joueur)?.points ?? null),
    })),
  };
}
