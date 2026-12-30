import { useEffect, useRef, useState } from 'react';
import { accessoire, estGardee } from '../../server/accessoires.js';
import { Erreur, useEnvoi } from '../commun.jsx';
import { Vedette } from '../Tete.jsx';
import { api, nomSaison, ordinal, pluriel, vibrer } from '../outils.js';

const gardee = (id, combien) => ({
  ...accessoire('couronne'),
  annonce: combien > 1 ? `C’est ta ${combien === 2 ? 'deuxième' : ordinal(combien)} couronne` : 'La couronne est à toi pour toujours',
  regle: `Tu as fini 1er du ${nomSaison(id.split(':')[1])}`,
});

// Un accessoire tout juste gagné, en plein écran : il tombe sur le monstre, on le met ou on le range.
export function Gain({ moi, palette, recharger }) {
  const { nouveaux, collegues } = moi.garderobe;
  const [file] = useState(nouveaux); // la liste ne bouge plus pendant qu'on la fait défiler
  const [n, setN] = useState(0);
  const [monstre, setMonstre] = useState(moi.monstre);
  const [pose, setPose] = useState(false);
  const titre = useRef(null);
  const id = file[n];
  const { id: porte, place, nom, annonce, regle, pronom = 'le' } = estGardee(id) ? gardee(id, moi.garderobe.comptes.couronnes) : accessoire(id);
  const autres = collegues[porte], les = pronom === 'les' ? 'les ' : 'l’';

  useEffect(() => {
    titre.current.focus({ preventScroll: true });
    scrollTo(0, 0);
    const t = setTimeout(() => { setPose(true); vibrer([12, 60, 24]); }, 900);
    return () => clearTimeout(t);
  }, [n]);

  const envoi = useEnvoi(async (porter) => {
    await api('accessoires', { id, porter });
    if (n + 1 === file.length) return recharger();
    if (porter) setMonstre({ ...monstre, [place]: porte });
    setPose(false);
    setN(n + 1);
  });

  return (
    <main className="gain">
      <header key={id}>
        {file.length > 1 && <p className="compte">{n + 1} sur {file.length}</p>}
        <p>{regle}</p>
        <h1 ref={titre} tabIndex={-1}>{annonce}</h1>
      </header>
      <Vedette monstre={{ ...monstre, [place]: pose ? porte : null }} palette={palette} humeur={pose ? 'fier' : 'calme'} />
      <footer>
        <p>{autres ? `${pluriel(autres, 'collègue')} ${les}${autres > 1 ? 'ont' : 'a'} déjà.` : `Personne d’autre ne ${les}a dans l’équipe.`}</p>
        <Erreur>{envoi.erreur}</Erreur>
        <button className="gros-bouton" disabled={envoi.envoi} onClick={() => envoi.lancer(true)}>{pronom[0].toUpperCase() + pronom.slice(1)} porter</button>
        <button className="lien" disabled={envoi.envoi} onClick={() => envoi.lancer(false)} aria-label={`${nom} : plus tard`}>Plus tard</button>
      </footer>
    </main>
  );
}
