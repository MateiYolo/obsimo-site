import { useEffect, useState } from 'react';
import { Erreur, Lien } from '../commun.jsx';
import { api, nb, pluriel } from '../outils.js';

const nomSaison = (s) => `${['1er', '2e', '3e', '4e'][s[6] - 1]} trimestre ${s.slice(0, 4)}`;

export function Classement({ moi }) {
  const [saison, setSaison] = useState('');
  const [r, setR] = useState(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    let actif = true;
    api(`classement?saison=${saison}`).then((x) => actif && setR(x), (e) => actif && setErreur(e.message));
    return () => { actif = false; };
  }, [saison]);
  if (!r) return <main className="page"><Erreur>{erreur}</Erreur></main>;
  return (
    <main className="page">
      <h1>Le classement</h1>
      {r.saisons.length > 1
        ? <select aria-label="Trimestre" value={r.saison} onChange={(e) => setSaison(e.target.value)}>{r.saisons.map((s) => <option key={s} value={s}>{nomSaison(s)}</option>)}</select>
        : <p>{nomSaison(r.saison)}</p>}
      {r.aVoir > 0 && <p><Lien className="lien" vers="/">{r.aVoir > 1 ? `${r.aVoir} révélations t’attendent` : 'Une révélation t’attend'}</Lien> : elle{r.aVoir > 1 ? 's' : ''} ne compte{r.aVoir > 1 ? 'nt' : ''} pas encore ici, pour ne rien te gâcher.</p>}
      {r.lignes.length ? (
        <ol className="tableau rangs">
          {r.lignes.map((l) => (
            <li key={l.joueur.id} className={l.joueur.id === moi.id ? 'moi' : ''}>
              <i>{l.rang}</i>
              <span><strong>{l.joueur.pseudo}</strong><small>{pluriel(l.paris, 'pari')} sur {l.concerts}{l.zeros > 0 && `, ${pluriel(l.zeros, 'oubli')} à 0`}</small></span>
              <b>{nb(l.moyenne)}</b>
            </li>
          ))}
        </ol>
      ) : <p>Personne au classement pour l’instant. Il démarre à la première révélation.</p>}
      <p><small>C’est la moyenne de tes paris. Tu peux rater un concert sur quatre sans que ça compte, ensuite chaque oubli vaut 0. Il faut 5 paris pour prétendre au trophée.</small></p>
    </main>
  );
}
