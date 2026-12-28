import { useCallback, useEffect, useState } from 'react';
import { Demo } from './Demo.jsx';
import { Lien } from './commun.jsx';
import { Accueil } from './ecrans/Accueil.jsx';
import { Billetterie, Chiffre, Fiche, Pret } from './ecrans/Billetterie.jsx';
import { Classement } from './ecrans/Classement.jsx';
import { Concert } from './ecrans/Concert.jsx';
import { Connexion, Profil } from './ecrans/Connexion.jsx';
import { aller, api, useChemin } from './outils.js';
import { encres } from './palettes.js';

export function App() {
  const chemin = useChemin();
  const [donnees, setDonnees] = useState(null); // null : pas encore chargé, false : pas connecté
  const [erreur, setErreur] = useState('');
  const recharger = useCallback(async () => {
    try {
      setDonnees(await api('accueil'));
      setErreur('');
    } catch (e) {
      if (e.status === 401) { setDonnees(false); setErreur(''); } else setErreur(e.message);
    }
  }, []);

  useEffect(() => {
    if (chemin === '/demo') return;
    recharger();
    // au retour sur l'onglet : nouveaux concerts, paris fermés, résultat tombé
    const retour = () => document.visibilityState === 'visible' && recharger();
    document.addEventListener('visibilitychange', retour);
    return () => document.removeEventListener('visibilitychange', retour);
  }, [chemin, recharger]);

  if (chemin === '/demo') return <Demo />;
  if (donnees === null) return <div>{erreur && <main className="page"><h1>Ça ne répond pas</h1><p>{erreur}</p><button className="gros-bouton" onClick={recharger}>Réessayer</button></main>}</div>;
  if (donnees === false) return <div><Connexion entrer={recharger} /></div>;
  if (!donnees.moi.pseudo) return <div><Profil moi={donnees.moi} recharger={recharger} /></div>;

  const { moi, concerts } = donnees;
  const [, page, a, b] = chemin.split('/');
  const concert = concerts.find((c) => c.id === Number(page === 'concert' || a !== 'nouveau' ? a : b));
  const cadre = { donnees, recharger, concerts, c: concert };

  const ecran = () => {
    if (page === '') return <Accueil donnees={donnees} />;
    if (page === 'classement') return <Classement moi={moi} />;
    if (page === 'profil') return <Profil moi={moi} recharger={recharger} fini={() => aller('/')} />;
    if (page === 'concert' && concert) return <Concert key={chemin} concert={concert} donnees={donnees} recharger={recharger} />;
    if (page === 'billetterie' && moi.admin) {
      if (!a) return <Billetterie donnees={donnees} recharger={recharger} />;
      if (a === 'nouveau') return <Fiche key={chemin} {...cadre} c={undefined} modele={concert} />;
      if (concert && b === 'chiffre') return <Chiffre key={chemin} {...cadre} />;
      if (concert && b === 'pret') return <Pret c={concert} />;
      if (concert) return <Fiche key={chemin} {...cadre} />;
    }
    return <main className="page"><h1>Il n’y a rien ici</h1><p><Lien className="lien" vers="/">Retour aux concerts</Lien></p></main>;
  };

  const lien = (vers, nom) => <Lien vers={vers} aria-current={chemin === vers ? 'page' : undefined}>{nom}</Lien>;
  return (
    <div style={encres(page === 'concert' ? concert?.palette : 0)}>
      <nav className="barre">
        <Lien className="logo" vers="/">Pile Poil</Lien>
        {lien('/classement', 'Classement')}
        {moi.admin && lien('/billetterie', 'Billetterie')}
        {lien('/profil', moi.pseudo)}
      </nav>
      {erreur && <p className="hors-ligne" role="status">{erreur}</p>}
      {ecran()}
    </div>
  );
}
