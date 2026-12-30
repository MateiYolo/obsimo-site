// Les accessoires des monstres et comment on les gagne. Partagé par le serveur, la démo et l'interface.
// Comme les points, tout se recalcule à partir des paris : seuls les accessoires déjà fêtés sont notés en base
// (pilepoil.gains), pour que personne n'en perde un si un chiffre est corrigé.
import { classer, dernierJourCorrection, erreur, MIN_PARIS, trimestre } from './regles.js';

// Ce qui tombe sur la tête du pari le plus loin : ça tourne d'un concert à l'autre, et toute l'équipe voit le même.
export const GAGES = ['cone', 'seau', 'casserole', 'ventouse'];
export const gage = (concert) => GAGES[concert % GAGES.length];
const LOIN = 'Être le plus loin, selon le concert';

// place : ce qu'il occupe sur le monstre (une chose par place). but : un compte à atteindre, montré dans la garde-robe.
// pronom : « le porter », sauf mention contraire.
export const ACCESSOIRES = [
  { id: 'lunettes', nom: 'Lunettes', place: 'visage', annonce: 'À toi les lunettes', regle: '3 paris', but: 3, pronom: 'les' },
  { id: 'bob', nom: 'Bob', place: 'tete', annonce: 'À toi le bob', regle: '10 paris', but: 10 },
  { id: 'casque', nom: 'Casque', place: 'tete', annonce: 'À toi le casque', regle: '12 paris d’affilée', but: 12 },
  { id: 'helice', nom: 'Hélice', place: 'tete', annonce: 'À toi la casquette à hélice', regle: '30 paris', but: 30, pronom: 'la' },
  { id: 'hautdeforme', nom: 'Haut-de-forme', place: 'tete', annonce: 'À toi le haut-de-forme', regle: 'Être le plus proche sur un concert' },
  { id: 'etoiles', nom: 'Lunettes étoiles', place: 'visage', annonce: 'À toi les lunettes étoiles', regle: 'Être 5 fois le plus proche', but: 5, pronom: 'les' },
  { id: 'aureole', nom: 'Auréole', place: 'tete', annonce: 'À toi l’auréole', regle: 'Être à 1 % près du vrai chiffre', pronom: 'la' },
  { id: 'fete', nom: 'Chapeau de fête', place: 'tete', annonce: 'À toi le chapeau de fête', regle: 'Parier « complet » avec la bonne durée' },
  { id: 'micro', nom: 'Micro', place: 'main', annonce: 'À toi le micro', regle: 'Gagner 4 places d’un coup au classement, après 5 paris dans le trimestre' },
  { id: 'couronne', nom: 'Couronne', place: 'tete', annonce: 'À toi la couronne', regle: 'Être 1er du trimestre', pronom: 'la' },
  { id: 'cone', nom: 'Cône', place: 'tete', annonce: 'À toi le cône', regle: LOIN },
  { id: 'seau', nom: 'Seau', place: 'tete', annonce: 'À toi le seau', regle: LOIN },
  { id: 'casserole', nom: 'Casserole', place: 'tete', annonce: 'À toi la casserole', regle: LOIN, pronom: 'la' },
  { id: 'ventouse', nom: 'Ventouse', place: 'tete', annonce: 'À toi la ventouse', regle: LOIN, pronom: 'la' },
  { id: 'nuage', nom: 'Nuage', place: 'tete', annonce: 'À toi le nuage de pluie', regle: 'Être 5 fois le plus loin', but: 5 },
  { id: 'canard', nom: 'Canard', place: 'tete', annonce: 'À toi le canard', regle: 'Dernier du trimestre' },
  { id: 'oeuf', nom: 'Œuf au plat', place: 'tete', annonce: 'À toi l’œuf au plat', regle: 'Parier plus haut que tout le monde, et plus du double du vrai chiffre', secret: true },
  { id: 'mage', nom: 'Chapeau de mage', place: 'tete', annonce: 'À toi le chapeau de mage', regle: 'Gagner avec un pari à plus de 15 % de tous les autres', secret: true },
  { id: 'moustache', nom: 'Moustache', place: 'visage', annonce: 'À toi la moustache', regle: 'Même chiffre que 3 collègues', secret: true, pronom: 'la' },
  { id: 'clown', nom: 'Nez de clown', place: 'visage', annonce: 'À toi le nez de clown', regle: '4 paris d’affilée trop hauts, et au-dessus de la moyenne de l’équipe', secret: true },
];
export const PLACES = ['tete', 'visage', 'main'];
export const accessoire = (id) => ACCESSOIRES.find((a) => a.id === id);

// Garder la couronne après la fin du trimestre se fête aussi, sous ce nom.
export const COURONNE_GARDEE = 'couronne-gardee';
// une par trimestre gagné : « couronne-gardee:2027-T1 »
export const estGardee = (id) => id.startsWith(COURONNE_GARDEE);

// finis : les concerts révélés de vues.js (saison, notes), dans l'ordre des relevés.
// → Map joueur → { gains : ceux tombés sur un concert ; fins : { accessoire: dernier concert d'un trimestre figé } ;
//   trone : premier du trimestre en cours ; comptes : { accessoire: où il en est } }
export function palmares(joueurs, finis, aujourdhui) {
  const tous = new Map(joueurs.map((j) => [j.id, { gains: new Set(), fins: {}, trone: false, paris: 0, serie: 0, gagnes: 0, plantades: 0, hauts: 0, couronnes: 0 }]));
  const saisons = new Map(); // saison → { concerts, lignes } au fil des révélations

  for (const c of finis) {
    const s = saisons.get(c.saison) ?? { concerts: [], lignes: [] };
    const avant = new Map(s.lignes.map((l) => [l.joueur, l.rang]));
    // en début de trimestre, tout le monde saute de place en place : ça ne compte pas encore
    const lances = new Set(s.lignes.filter((l) => l.paris >= MIN_PARIS).map((l) => l.joueur));
    s.concerts.push(c);
    s.lignes = classer(joueurs, s.concerts);
    s.dernier = c.id;
    saisons.set(c.saison, s);
    const rangs = new Map(s.lignes.map((l) => [l.joueur, l.rang]));
    const moyenne = c.notes.reduce((t, n) => t + n.montant, 0) / c.notes.length;

    for (const j of joueurs) {
      const p = tous.get(j.id);
      const n = c.notes.find((x) => x.joueur === j.id);
      if (!n) {
        if (c.cloture > j.arrivee) p.serie = 0;
        continue;
      }
      const gagner = (id, oui = true) => { if (oui) p.gains.add(id); };
      const bienVu = c.complet && n.complet; // complet annoncé et arrivé : pas d'écart à mesurer
      const e = bienVu ? 0 : erreur(n.montant, c.vendus);
      const autres = c.notes.filter((x) => x !== n);
      p.paris++;
      p.serie++;
      // Quand un concert vend peu, toute l'équipe vise trop haut : les accessoires des paris ratés se jugent aussi face aux autres.
      p.hauts = e > 0.2 && n.montant > moyenne ? p.hauts + 1 : 0;
      if (n.gagnant) p.gagnes++;
      if (n.plantade) p.plantades++;

      gagner('lunettes', p.paris >= 3);
      gagner('bob', p.paris >= 10);
      gagner('casque', p.serie >= 12);
      gagner('helice', p.paris >= 30);
      gagner('hautdeforme', n.gagnant);
      gagner('etoiles', p.gagnes >= 5);
      gagner('aureole', !bienVu && Math.abs(e) <= 0.01);
      gagner('fete', bienVu && n.duree === c.duree);
      gagner('micro', lances.has(j.id) && avant.get(j.id) - rangs.get(j.id) >= 4);
      gagner(gage(c.id), n.plantade);
      gagner('nuage', p.plantades >= 5);
      gagner('oeuf', e > 1 && autres.every((x) => x.montant < n.montant));
      gagner('mage', n.gagnant && !bienVu && autres.length > 1 && autres.every((x) => Math.abs(erreur(x.montant, n.montant)) > 0.15));
      gagner('moustache', !n.complet && autres.filter((x) => !x.complet && x.montant === n.montant).length >= 3);
      gagner('clown', p.hauts >= 4);
    }
  }

  const courante = trimestre(aujourdhui);
  for (const [saison, { lignes, dernier }] of saisons) {
    // les places se comptent entre ceux qui ont assez parié : un premier avec 2 paris ne prive pas le suivant de couronne
    const enLice = lignes.filter((l) => l.trophee);
    const premier = Math.min(...enLice.map((l) => l.rang));
    const pire = Math.max(...enLice.map((l) => l.rang));
    for (const l of enLice) {
      const p = tous.get(l.joueur);
      const fige = saison !== courante && aujourdhui > dernierJourCorrection(saison);
      // la couronne suit le premier, qui la perd s'il est dépassé ; il la garde la semaine où le trimestre se corrige encore
      if (!fige) p.trone ||= l.rang === premier;
      else {
        if (l.rang === premier) { p.fins[`${COURONNE_GARDEE}:${saison}`] = p.fins.couronne = dernier; p.couronnes++; }
        else if (l.rang === pire && enLice.length > 2) p.fins.canard = dernier;
      }
    }
  }
  for (const p of tous.values()) p.comptes = { lunettes: p.paris, bob: p.paris, casque: p.serie, helice: p.paris, etoiles: p.gagnes, nuage: p.plantades, couronnes: p.couronnes };
  return tous;
}

// Ce que `moi` possède et ce qu'il sait des autres, d'après les seules révélations qu'il a regardées : sinon une auréole
// toute neuve dévoilerait un résultat. `gains` : les accessoires déjà fêtés, [{ joueur, accessoire }].
export function garderobes({ joueurs, vus, gains }, finis, moi, aujourdhui) {
  // ce qui s'est joué avant son arrivée n'est plus un secret pour lui
  const vu = new Set([...vus, ...finis.filter((c) => c.cloture <= moi.arrivee).map((c) => c.id)]);
  const vrai = palmares(joueurs, finis, aujourdhui);
  const su = palmares(joueurs, finis.filter((c) => vu.has(c.id)), aujourdhui);
  const possede = new Map(joueurs.map((j) => {
    const { fins, gains: tombes } = vrai.get(j.id);
    const fetes = gains.filter((g) => g.joueur === j.id && g.accessoire !== 'couronne').map((g) => g.accessoire);
    return [j.id, new Set([
      ...su.get(j.id).gains,
      ...(su.get(j.id).trone ? ['couronne'] : []),
      ...Object.keys(fins).filter((id) => vu.has(fins[id])),
      // déjà fêté : gardé même si une correction l'a effacé (chez les autres, seulement dans ce cas, pour ne rien dévoiler)
      ...fetes.filter((id) => j.id === moi.id || !(tombes.has(id) || id in fins)),
    ])];
  }));
  const miens = possede.get(moi.id);
  const fetes = new Set(gains.filter((g) => g.joueur === moi.id).map((g) => g.accessoire));
  return {
    possede: (joueur, id) => possede.get(joueur)?.has(id) ?? false,
    miens: ACCESSOIRES.filter((a) => miens.has(a.id)).map((a) => a.id),
    // garder la couronne se fête à la place de la porter
    nouveaux: [...miens].filter((id) => !fetes.has(id) && !(id === 'couronne' && [...miens].some(estGardee))),
    comptes: su.get(moi.id).comptes,
    collegues: Object.fromEntries(ACCESSOIRES.map(({ id }) => [id, joueurs.filter((j) => j.id !== moi.id && !j.depart && possede.get(j.id).has(id)).length])),
  };
}
