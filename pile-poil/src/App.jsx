import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Bulle, Icone, Lien } from './commun.jsx';
import { Tete, monstresPrets } from './Tete.jsx';
import { Accueil } from './ecrans/Accueil.jsx';
import { Billetterie, Chiffre, Equipe, Pret } from './ecrans/Billetterie.jsx';
import { Classement } from './ecrans/Classement.jsx';
import { Concert } from './ecrans/Concert.jsx';
import { Connexion } from './ecrans/Connexion.jsx';
import { Fiche } from './ecrans/Fiche.jsx';
import { Gain } from './ecrans/Gain.jsx';
import { Atelier, Moi } from './ecrans/Moi.jsx';
import { aFaire } from './jeu.js';
import { DEMO, aller, api, dire, oublierInvitation, useChemin } from './outils.js';
import { PALETTES, encres } from './palettes.js';
import { avancerRideau, leverRideau, rideauLeve } from './rideau.js';

const EssaiSalle = lazy(() => import('./demo/EssaiSalle.jsx').then((m) => ({ default: m.EssaiSalle })));
const PATIENCE = 4000; // au-delà, on montre la page et les derniers monstres arrivent sous les yeux
const PALETTE = { classement: 2, billetterie: 3, moi: 1 };

export function App() {
  const chemin = useChemin();
  const [donnees, setDonnees] = useState(null); // null : pas encore chargé, false : pas connecté
  const [erreur, setErreur] = useState('');
  const [charge, setCharge] = useState(rideauLeve);
  const essai = DEMO && chemin === '/salle';
  const recharger = useCallback(async () => {
    try {
      setDonnees(await api('accueil'));
      oublierInvitation();
      setErreur('');
    } catch (e) {
      if (e.status === 401) { setDonnees(false); setErreur(''); } else setErreur(e.message);
    }
  }, []);

  // Un pari accepté par le serveur s'affiche tout de suite, même si le réseau coupe avant le rechargement.
  const garderPari = useCallback((id, monPari) => setDonnees((d) => d && {
    ...d,
    concerts: d.concerts.map((c) => (c.id !== id ? c : {
      ...c, monPari, jaugeChangee: false, preventeChangee: false,
      parieurs: c.parieurs.some((j) => j.id === d.moi.id) ? c.parieurs : [...c.parieurs, { id: d.moi.id, pseudo: d.moi.pseudo, monstre: d.moi.monstre }],
    })),
  }), []);

  useEffect(() => {
    if (essai) return;
    recharger();
    // au retour sur l'onglet : nouveaux concerts, paris fermés, résultat tombé
    const retour = () => document.visibilityState === 'visible' && recharger();
    document.addEventListener('visibilitychange', retour);
    return () => document.removeEventListener('visibilitychange', retour);
  }, [chemin, essai, recharger]);

  // L'écran de chargement reste jusqu'à ce que les monstres soient là : les dessiner fige la page.
  useEffect(() => {
    if (charge || (donnees === null && !erreur && !essai)) return;
    let actif = true;
    const lever = () => { if (actif) { leverRideau(); setCharge(true); } };
    if (donnees) avancerRideau(0.3);
    const t = setTimeout(lever, PATIENCE);
    monstresPrets().then(lever);
    return () => { actif = false; clearTimeout(t); };
  }, [charge, donnees, erreur, essai]);

  const [, page, a, b] = chemin.split('/');
  const concert = donnees && donnees.concerts.find((c) => c.id === Number(page === 'concert' || a !== 'nouveau' ? a : b));
  const palette = !donnees ? 0 : !donnees.moi.pseudo ? 1 : page === 'concert' ? concert?.palette ?? 0 : PALETTE[page] ?? 0;
  // la barre du navigateur suit theme-color ou, sur Safari, le fond de la page
  useEffect(() => {
    document.querySelector('meta[name=theme-color]').content = PALETTES[palette].bg;
    document.documentElement.style.background = document.body.style.background = PALETTES[palette].bg;
  }, [palette]);

  // un accessoire se découvre entre deux écrans ou juste après une révélation, jamais pendant un pari ou avant un résultat
  const gain = donnees && donnees.moi.pseudo && donnees.moi.garderobe?.nouveaux.length > 0
    && (page === 'concert' ? concert?.etat === 'revele' && concert.vu : ['', 'classement', 'moi'].includes(page) && !a);

  if (essai) return <Suspense><EssaiSalle /></Suspense>;

  const corps = () => {
    if (donnees === null) {
      return erreur
        ? <main className="page"><h1>Ça ne répond pas</h1><p>{erreur}</p><button className="gros-bouton" onClick={recharger}>Réessayer</button></main>
        : <div className="attente" role="status" aria-label="Chargement" />;
    }
    if (donnees === false) return <Connexion entrer={recharger} />;
    const { moi, concerts } = donnees;
    if (!moi.pseudo) return <Atelier key="premier" moi={moi} recharger={recharger} />;
    if (gain) return <Gain moi={moi} palette={palette} recharger={recharger} />;
    const cadre = { donnees, concerts, recharger, c: concert };
    if (page === '') return <Accueil donnees={donnees} />;
    if (page === 'classement') return <Classement moi={moi} />;
    if (page === 'moi') return a === 'monstre' ? <Atelier key={chemin} moi={moi} ouvert={b} recharger={recharger} fini={() => aller('/moi')} /> : <Moi donnees={donnees} recharger={recharger} />;
    if (page === 'concert' && concert) return <Concert key={chemin} concert={concert} donnees={donnees} recharger={recharger} garderPari={garderPari} />;
    if (page === 'billetterie' && moi.admin) {
      if (!a) return <Billetterie donnees={donnees} />;
      if (a === 'equipe') return <Equipe />;
      if (a === 'nouveau') return <Fiche key={chemin} {...cadre} c={undefined} modele={concert} />;
      if (concert && b === 'chiffre') return <Chiffre key={chemin} {...cadre} />;
      if (concert && ['pret', 'corrige'].includes(b)) return <Pret key={chemin} {...cadre} corrige={b === 'corrige'} />;
      if (concert) return <Fiche key={chemin} {...cadre} />;
    }
    return <main className="page"><h1>Cette page n’existe pas</h1><p><Lien className="gros-bouton" vers="/">Voir les concerts</Lien></p></main>;
  };

  const onglets = !gain && donnees && donnees.moi.pseudo && page !== 'concert' && !(page === 'moi' && a);
  return (
    <div className={`app ${onglets ? 'a-onglets' : ''} ${DEMO ? 'demo' : ''} ${charge ? '' : 'cachee'}`} inert={!charge} style={encres(palette)}>
      {DEMO && <Bandeau donnees={donnees} recharger={recharger} />}
      {onglets && <Onglets page={page} donnees={donnees} palette={palette} />}
      {donnees && erreur && <p className="hors-ligne" role="status">{erreur}</p>}
      {corps()}
      <Bulle />
    </div>
  );
}

function Onglets({ page, donnees: { moi, concerts }, palette }) {
  const attendus = moi.admin && concerts.filter((c) => c.etat === 'ferme' && new Date(`${c.releve}T00:00`) <= new Date()).length;
  const onglet = (vers, nom, icone, pastille) => (
    <Lien vers={vers} aria-current={`/${page}` === vers ? 'page' : undefined}>
      <span className="picto">{icone}{pastille > 0 && <b className="pastille"><span className="invisible">À faire : </span>{pastille}</b>}</span>{nom}
    </Lien>
  );
  return (
    <nav className="onglets">
      <Lien className="logo" vers="/">Pile Poil</Lien>
      {onglet('/', 'Concerts', <Icone nom="concerts" />, aFaire(concerts).length)}
      {onglet('/classement', 'Classement', <Icone nom="classement" />)}
      {moi.admin && onglet('/billetterie', 'Billetterie', <Icone nom="billetterie" />, attendus)}
      {onglet('/moi', 'Moi', <Tete monstre={moi.monstre} palette={palette} />)}
    </nav>
  );
}

function Bandeau({ donnees, recharger }) {
  const avancer = async () => {
    (await import('./demo/serveur.js')).avancer();
    await recharger();
    dire('Une semaine a passé : les résultats sont arrivés');
    aller('/');
  };
  return (
    <aside className="bandeau">
      <span>Démo, équipe inventée</span>
      {donnees && donnees.moi.pseudo && <button onClick={avancer}>Avancer d’une semaine</button>}
    </aside>
  );
}
