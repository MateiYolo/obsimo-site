// Données inventées pour travailler sur la salle sans serveur (page /pile-poil/demo).
import { classer, noter } from '../../server/regles.js';

const pseudos = ['Momo', 'La Baronne', 'Kiki', 'Turbo', 'Sucre', 'Jojo', 'Prune', 'Zaz', 'Biscotte', 'Rémi', 'Nono', 'Lulu', 'Fifi', 'Gaston', 'Olive'];
const TETES = ['hautdeforme', , 'couronne', 'canard', , 'nuage', 'helice', , 'aureole', 'bob', , 'fete', 'oeuf', 'casque', 'mage'];
const VISAGES = { 1: 'lunettes', 3: 'moustache', 7: 'clown', 10: 'etoiles' };
export const joueurs = pseudos.map((pseudo, i) => ({ id: `j${i + 1}`, pseudo, monstre: { type: (i * 7) % 16, couleur: i % 6, motif: i % 4, yeux: i % 5, bouche: (i * 2) % 5, pose: (i * 3) % 5, tete: TETES[i] ?? null, visage: VISAGES[i] ?? null, main: i === 4 ? 'micro' : null } }));
const montants = [380, 455, 300, 610, 415, 520, 250, 440, 700, 90, 405, 480, 340, 560, 430];

export function demo({ palette = 0, jauge = 900, vendus = 420, gros = false, complet = false, nb = 15 } = {}) {
  const concert = {
    id: palette + 1, artiste: 'Les Faux Départs', salle: 'La Grande Halle', ville: 'Lyon', date: '2027-04-17',
    jauge, gros, prevente: null, palette, cloture: new Date(Date.now() + 864e5).toISOString(), releve: '2027-01-11',
  };
  const resultat = { vendus: complet ? jauge : vendus, complet, duree: complet ? '3h' : null };
  const paris = montants.slice(0, nb).map((m, i) => {
    const plein = gros && i % 4 === 1;
    return { joueur: joueurs[i].id, montant: plein ? jauge : Math.round((m / 900) * jauge), complet: plein, duree: plein ? ['1h', '3h', 'jour'][i % 3] : null };
  });
  const notes = noter(paris, resultat);
  const qui = (id) => joueurs.find((j) => j.id === id);
  const membres = joueurs.map((j) => ({ id: j.id, arrivee: 0 }));
  const avant = [{ cloture: 1, notes: noter(montants.map((m, i) => ({ joueur: joueurs[(i * 7) % 15].id, montant: m, complet: false })), { vendus: 350 }) }];
  const rangs = Object.fromEntries(classer(membres, avant).map((l) => [l.joueur, l.rang]));
  const apres = Object.fromEntries(classer(membres, [...avant, { cloture: 2, notes }]).map((l) => [l.joueur, l]));
  return {
    concert,
    revelation: {
      concert: { ...concert, cloture: new Date(Date.now() - 7 * 864e5).toISOString() },
      ...resultat,
      moiId: 'j1',
      rumeurs: [{ joueurId: 'j10', texte: 'Le pari le plus bas est à 90. L’artiste n’est pas au courant, merci de garder ça pour vous.' }],
      joueurs: notes.map(({ joueur, montant, complet: c, duree, points, bonus, gagnant, plantade }) => ({
        ...joueurs.find((j) => j.id === joueur), pari: montant, complet: c, duree, points, bonus, gagnant, plantade,
        rangAvant: rangs[joueur] ?? null, rangApres: apres[joueur].rang, moyenne: apres[joueur].moyenne,
      })),
    },
  };
}
