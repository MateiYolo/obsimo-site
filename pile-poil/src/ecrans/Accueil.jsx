import { Lien } from '../commun.jsx';
import { dans, jour, montant, nb, participation } from '../outils.js';
import { encres } from '../palettes.js';

// Ce qui demande quelque chose au joueur passe devant.
const urgence = (c) => (c.etat === 'revele' && !c.vu ? 0 : c.etat === 'ouvert' ? (c.monPari ? 2 : 1) : c.etat === 'ferme' ? 3 : 4);

function statut(c) {
  if (c.etat === 'revele') {
    if (!c.vu) return ['Le résultat est tombé', 'Voir la révélation'];
    return [c.resultat.complet ? 'Complet' : `${nb(c.resultat.vendus)} vendus`, c.monPari ? `Tu avais dit ${montant(c.monPari).toLowerCase()}` : 'Tu n’avais pas parié'];
  }
  if (c.etat === 'ferme') return [c.monPari ? montant(c.monPari) : 'Tu n’as pas parié', `Résultat ${jour(c.releve)}`];
  if (c.jaugeChangee) return ['La jauge a changé', 'Vérifie ton pari'];
  return c.monPari ? [montant(c.monPari), `Tu peux changer d’avis encore ${dans(c.cloture)}`] : ['À toi de parier', `Ça ferme dans ${dans(c.cloture)}`];
}

export function Accueil({ donnees }) {
  const { concerts, moi } = donnees;
  const visibles = concerts.filter((c) => c.etat !== 'annule');
  const tri = visibles.toSorted((a, b) => urgence(a) - urgence(b) || (urgence(a) === 4 ? -1 : 1) * (new Date(a.cloture) - new Date(b.cloture)));

  if (!tri.length) {
    return (
      <main className="page">
        <h1>Rien à parier pour l’instant</h1>
        {moi.admin
          ? <p>Crée le premier concert, et envoie le lien à l’équipe.</p>
          : <p>Dès qu’une mise en vente arrive, elle s’affiche ici.</p>}
        {moi.admin && <Lien className="gros-bouton" vers="/billetterie/nouveau">Ajouter un concert</Lien>}
      </main>
    );
  }
  return (
    <main className="affiches">
      {tri.map((c) => {
        const [gros, petit] = statut(c);
        return (
          <Lien key={c.id} vers={`/concert/${c.id}`} className={`affiche u${urgence(c)}`} style={encres(c.palette)}>
            <h2>{c.artiste}</h2>
            <p>{[c.salle, c.ville].filter(Boolean).join(', ')} · {nb(c.jauge)} places</p>
            <p className="statut"><strong>{gros}</strong><span>{petit}</span></p>
            {c.etat === 'ouvert' && <p>{c.parieurs.length ? participation(c.parieurs.length, donnees.equipe) : 'Personne n’a encore osé'}</p>}
          </Lien>
        );
      })}
    </main>
  );
}
