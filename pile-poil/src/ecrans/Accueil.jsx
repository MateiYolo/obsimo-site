import { EnGrand, Enveloppe, Foule, Grimpe, Icone, Lien, Partager, Rebours, Soleil, Titre } from '../commun.jsx';
import { Vedette } from '../Tete.jsx';
import { aRevoir, palmares, parUrgence, urgence } from '../jeu.js';
import { Podium } from './Classement.jsx';
import { bientot, jourCourt, lieu, nb, nomSaison, ordinal, pluriel } from '../outils.js';
import { encres } from '../palettes.js';

export function Accueil({ donnees }) {
  const { concerts, moi, classement } = donnees;
  const tri = concerts.filter((c) => c.etat !== 'annule').sort(parUrgence);
  const joues = tri.filter((c) => urgence(c) === 4);
  const enJeu = tri.filter((c) => urgence(c) < 4);
  const aJouer = enJeu.filter((c) => urgence(c) < 2), poses = enJeu.filter((c) => urgence(c) > 1);
  const tranquille = enJeu.length > 0 && urgence(enJeu[0]) > 1;

  return (
    <main className="accueil">
      <h1 className="invisible">Les concerts</h1>
      {(classement || moi.serie > 1) && <MaPlace classement={classement} serie={moi.serie} />}
      {donnees.bilan && <Bilan bilan={donnees.bilan} moi={moi} />}
      {!enJeu.length && <Vide moi={moi} />}
      {tranquille && <AJour moi={moi} suite={enJeu} />}
      {aJouer.length > 0 && (
        <div className="affiches">
          {aJouer.map((c, i) => <Lien key={c.id} vers={`/concert/${c.id}`} className="lien-affiche" style={{ '--i': i }}><Affiche c={c} grande={i === 0} /></Lien>)}
        </div>
      )}
      {poses.length > 0 && (
        <section className="poses">
          <h2>{poses.some((c) => c.monPari) ? 'Paris enregistrés' : 'En attente du résultat'}</h2>
          <ul>{poses.map((c, i) => <li key={c.id} style={{ '--i': i }}><Bandelette c={c} /></li>)}</ul>
        </section>
      )}
      {joues.length > 0 && (
        <section className="joues">
          <h2>Déjà joués</h2>
          <div className="mur">{joues.map((c, i) => <Souvenir key={c.id} c={c} i={i} />)}</div>
        </section>
      )}
    </main>
  );
}

const MaPlace = ({ classement: k, serie }) => (
  <Lien className="ma-place" vers="/classement">
    {k && <strong>{ordinal(k.rang)}<small> sur {k.sur}</small></strong>}
    <span>{!k ? 'Paris d’affilée' : k.devant ? k.devant.ecart ? `${pluriel(k.devant.ecart, 'point')} derrière ${k.devant.pseudo}` : `Autant de points que ${k.devant.pseudo}, qui a gagné plus souvent` : k.sur > 1 ? 'Tu es en tête' : 'Seul au classement'}</span>
    {serie > 1 && <b className="serie"><Icone nom="feu" />{serie}<span className="invisible"> paris d’affilée</span></b>}
  </Lien>
);

// La fin du trimestre, pour tout le monde : qui gagne, et de quoi le dire dans le groupe.
function Bilan({ bilan, moi }) {
  const premiers = bilan.lignes.filter((l) => l.rang === 1);
  const noms = premiers.map((l) => (l.joueur.id === moi.id ? 'toi' : l.joueur.pseudo));
  return (
    <section className="bilan" style={encres(2)}>
      <h2>{nomSaison(bilan.saison)} terminé</h2>
      <p>{noms[0] === 'toi' && noms.length === 1 ? 'Tu gagnes le trimestre, la couronne est à toi !' : `${noms.join(' et ').replace(/^toi/, 'Toi')} ${noms.length > 1 ? (noms.includes('toi') ? 'gagnez' : 'gagnent') : 'gagne'} la couronne.`}</p>
      <Podium lignes={bilan.lignes} moi={moi} />
      <Partager texte={palmares(bilan)}>Partager le podium</Partager>
    </section>
  );
}

function AJour({ moi, suite }) {
  const chiffre = suite.filter((c) => c.etat === 'ferme').sort((a, b) => a.releve.localeCompare(b.releve))[0];
  return (
    <section className="a-jour">
      <Vedette monstre={moi.monstre} humeur="content" />
      <div><h2>T’es à jour</h2><p>{chiffre ? `Prochain résultat ${bientot(chiffre.releve)} : ${chiffre.artiste}.` : 'Tu as parié sur tous les concerts ouverts.'}</p></div>
    </section>
  );
}

const Vide = ({ moi }) => (
  <section className="vide">
    <Vedette monstre={moi.monstre} humeur="impatient" />
    <h2>Aucun pari ouvert pour l’instant</h2>
    <p>{moi.admin ? 'Ajoute un concert, puis envoie le lien à l’équipe.' : 'Le prochain concert s’affichera ici dès que les paris ouvriront.'}</p>
    {moi.admin && <Lien className="gros-bouton" vers="/billetterie/nouveau">Ajouter un concert</Lien>}
  </section>
);

/* ---------- Une affiche ---------- */

function soleil(c) {
  switch (urgence(c)) {
    case 0: return <span className="mystere">?</span>;
    case 1: return <><small>fin des paris dans</small><strong><Rebours d={c.cloture} /></strong></>;
    default: return c.monPari ? <Enveloppe petite /> : <><small>résultat</small><strong>{bientot(c.releve, jourCourt)}</strong></>;
  }
}
function appel(c) {
  switch (urgence(c)) {
    case 0: return ['Le résultat est là', 'Voir le résultat'];
    case 1: return aRevoir(c) ? [c.jaugeChangee ? 'La jauge a changé' : 'La prévente a changé', 'Revoir mon pari'] : c.rouvert ? ['Vente reportée, paris rouverts', 'Parier'] : [c.parieurs.length ? `${pluriel(c.parieurs.length, 'personne')} ${c.parieurs.length > 1 ? 'ont' : 'a'} parié` : 'Personne n’a encore parié', 'Parier'];
    case 2: return ['Ton pari est enregistré', <>Fin des paris dans <Rebours d={c.cloture} /></>];
    default: return [c.monPari ? 'Les paris sont fermés' : 'Tu n’as pas parié', `Résultat ${bientot(c.releve, jourCourt)}`];
  }
}

export function Affiche({ c, grande, seule }) {
  const u = urgence(c);
  const [info, action] = appel(c);
  return (
    <article className={`affiche u${u} ${grande ? 'grande' : ''}`} style={{ ...encres(c.palette), viewTransitionName: seule ? undefined : `concert-${c.id}` }}>
      <header>
        <p>{lieu(c)}{c.jauge > 0 && <span>{nb(c.jauge)} places</span>}</p>
        <Titre>{c.artiste}</Titre>
      </header>
      <Soleil>{soleil(c)}</Soleil>
      <Foule joueurs={c.parieurs} palette={c.palette} max={grande ? 9 : 7} />
      <footer><span>{info}</span><strong className={u < 2 ? 'appel' : ''}>{action}{u < 2 && <Icone nom="suite" />}</strong></footer>
    </article>
  );
}

// Un pari posé n'attend plus rien de toi : une ligne suffit.
const Bandelette = ({ c }) => (
  <Lien vers={`/concert/${c.id}`} className="bandelette" style={{ ...encres(c.palette), viewTransitionName: `concert-${c.id}` }}>
    <Soleil>{c.monPari ? <Enveloppe petite /> : <span aria-hidden="true">–</span>}</Soleil>
    <span><strong>{c.artiste}</strong><small>{c.monPari ? lieu(c) : 'Tu n’as pas parié'}</small></span>
    <span className="quand">{c.etat === 'ouvert' ? <><small>fin des paris dans</small><Rebours d={c.cloture} /></> : <><small>résultat</small>{bientot(c.releve, jourCourt)}</>}</span>
  </Lien>
);

const Souvenir = ({ c, i }) => (
  <Lien vers={`/concert/${c.id}`} className="souvenir" style={{ ...encres(c.palette), '--i': i, viewTransitionName: `concert-${c.id}` }}>
    <Titre balise="h3">{c.artiste}</Titre>
    <Soleil>{c.resultat.complet ? <EnGrand mot="Complet" /> : <EnGrand n={c.resultat.vendus}><Grimpe n={c.resultat.vendus} /></EnGrand>}</Soleil>
    <p>{c.maNote ? <><b className={c.maNote.gagnant ? 'gagne' : ''}>{nb(c.maNote.points)}</b> points</> : 'Tu n’as pas parié'}</p>
  </Lien>
);

