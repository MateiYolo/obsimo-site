// Ce que chaque joueur a le droit de voir. Fonctions pures, partagées par le serveur et la démo (src/demo/serveur.js).
// Deux secrets à tenir : le pari des autres avant le résultat, et le résultat avant d'avoir regardé la révélation.
import { PLACES, garderobes } from './accessoires.js';
import { classer, noter, saisons, trimestre } from './regles.js';

const fiche = (c) => ({
  id: c.id, artiste: c.artiste, salle: c.salle, ville: c.ville, date: c.date, jauge: c.jauge, gros: c.gros,
  prevente: c.prevente, palette: (c.id - 1) % 4, cloture: c.cloture, releve: c.releve,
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

// Concerts révélés, notés, dans l'ordre des relevés, avec la saison de chacun.
export function reveles({ concerts, paris }, aujourdhui) {
  const finis = concerts.filter((c) => c.etat === 'revele').sort((a, b) => a.releve.localeCompare(b.releve) || a.id - b.id);
  const saison = saisons(finis.map((c) => c.releve), aujourdhui);
  return finis.map((c) => ({ ...c, saison: saison(trimestre(c.releve)), notes: noter(paris.filter((p) => p.concert === c.id), c) }));
}

export function vueAccueil(tout, moi, aujourdhui) {
  const { concerts, paris, vus, joueurs } = tout;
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
    equipe: actifs.map((j) => ({ ...carte(j), inscrit: !!j.pseudo })),
    classement: rang < 0 ? null : {
      rang: lignes[rang].rang, sur: lignes.length, moyenne: lignes[rang].moyenne,
      devant: devant ? { pseudo: devant.joueur.pseudo, ecart: devant.moyenne - lignes[rang].moyenne } : null,
    },
    concerts: concerts.map((c) => {
      const les = paris.filter((p) => p.concert === c.id);
      const mien = les.find((p) => p.joueur === moi.id);
      const vu = c.etat === 'revele' && vus.includes(c.id);
      const note = vu ? notes.get(c.id).find((n) => n.joueur === moi.id) : null;
      return {
        ...fiche(c), etat: c.etat, vu, corrige: vu && !!c.corrige,
        resultat: vu ? { vendus: c.vendus, complet: c.complet, duree: c.duree } : null,
        maNote: note ? { points: note.points, ecart: note.ecart, gagnant: note.gagnant, plantade: note.plantade } : null,
        parieurs: les.map((p) => carte(joueurs.find((j) => j.id === p.joueur))),
        monPari: mien ? { montant: mien.montant, complet: mien.complet, duree: mien.duree } : null,
        jaugeChangee: !!mien && c.etat === 'ouvert' && mien.jauge !== c.jauge,
      };
    }),
  };
}

export function vueRevelation(tout, moi, id, aujourdhui) {
  const { joueurs, vus } = tout;
  const finis = reveles(tout, aujourdhui);
  const c = finis.find((x) => x.id === id);
  if (!c) return null;
  const carte = cartes(garderobes(tout, finis, moi, aujourdhui));
  // avant / après : seulement avec ce que ce joueur a déjà vu, pour ne pas dévoiler un autre concert
  const base = finis.filter((x) => x.saison === c.saison && x.id !== c.id && vus.includes(x.id));
  const rangs = Object.fromEntries(classer(joueurs, base).map((l) => [l.joueur, l.rang]));
  const apres = Object.fromEntries(classer(joueurs, [...base, c]).map((l) => [l.joueur, l]));
  return {
    concert: fiche(c), vendus: c.vendus, complet: c.complet, duree: c.duree, corrige: !!c.corrige, moiId: moi.id, rumeurs: [],
    joueurs: c.notes.map((n) => ({
      ...carte(joueurs.find((j) => j.id === n.joueur)), pari: n.montant, complet: n.complet, duree: n.duree,
      points: n.points, bonus: n.bonus, gagnant: n.gagnant, plantade: n.plantade, ecart: n.ecart,
      rangAvant: rangs[n.joueur] ?? null, rangApres: apres[n.joueur]?.rang ?? null, moyenne: apres[n.joueur]?.moyenne ?? null,
    })),
  };
}

export function vueClassement(tout, moi, demandee, aujourdhui) {
  const { joueurs, vus } = tout;
  const finis = reveles(tout, aujourdhui);
  const carte = cartes(garderobes(tout, finis, moi, aujourdhui));
  const courante = trimestre(aujourdhui);
  const liste = [...new Set([courante, ...finis.map((c) => c.saison)])].sort().reverse();
  // sans demande : le trimestre en cours, ou le dernier joué tant que celui-ci n'a rien donné
  const vuDans = (s) => finis.some((c) => c.saison === s && vus.includes(c.id));
  const saison = liste.includes(demandee) ? demandee : vuDans(courante) ? courante : liste.find(vuDans) ?? courante;
  const concerts = finis.filter((c) => c.saison === saison);
  const visibles = concerts.filter((c) => vus.includes(c.id));
  const avant = Object.fromEntries(classer(joueurs, visibles.slice(0, -1)).map((l) => [l.joueur, l.rang]));
  return {
    saison, saisons: liste, concerts: visibles.length, aVoir: concerts.length - visibles.length,
    lignes: classer(joueurs, visibles).map((l) => ({
      ...l,
      joueur: carte(joueurs.find((j) => j.id === l.joueur)),
      avant: avant[l.joueur] ?? null,
      forme: visibles.slice(-5).map((c) => c.notes.find((n) => n.joueur === l.joueur)?.points ?? null),
    })),
  };
}
