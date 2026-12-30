import { useEffect, useState } from 'react';
import { Erreur, Grimpe, Lien } from '../commun.jsx';
import { Tete } from '../Tete.jsx';
import { api, nb, ordinal, pluriel } from '../outils.js';

const nomSaison = (s) => `${ordinal(Number(s[6]))} trimestre ${s.slice(0, 4)}`;

export function Classement({ moi }) {
  const [saison, setSaison] = useState('');
  const [r, setR] = useState(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    let actif = true;
    api(`classement?saison=${saison}`).then((x) => actif && setR(x), (e) => actif && setErreur(e.message));
    return () => { actif = false; };
  }, [saison]);
  if (!r) return <main className="page">{erreur ? <Erreur>{erreur}</Erreur> : <div className="attente" />}</main>;

  const mienne = r.lignes.find((l) => l.joueur.id === moi.id);
  const devant = mienne && r.lignes.findLast((l) => l.rang < mienne.rang);
  return (
    <main className="classement">
      <header className="page">
        <h1>Classement</h1>
        {r.saisons.length > 1
          ? <select aria-label="Trimestre" value={r.saison} onChange={(e) => setSaison(e.target.value)}>{r.saisons.map((s) => <option key={s} value={s}>{nomSaison(s)}</option>)}</select>
          : <p>{nomSaison(r.saison)}, {pluriel(r.concerts, 'concert')}</p>}
        {r.aVoir > 0 && <Lien className="note" vers="/">{r.aVoir > 1 ? `Tu as ${r.aVoir} résultats à voir. Leurs points s’ajouteront ici ensuite.` : 'Tu as un résultat à voir. Ses points s’ajouteront ici ensuite.'}</Lien>}
      </header>
      {r.lignes.length ? (
        <>
          <Podium key={r.saison} lignes={r.lignes.slice(0, 3)} moi={moi} />
          <div className="page suite-podium">
            <ol className="rangs">{r.lignes.map((l, i) => <Rang key={l.joueur.id} l={l} i={i} moi={moi} />)}</ol>
            {devant && <p className="objectif">{devant.moyenne > mienne.moyenne ? <>Il te manque <strong>{pluriel(devant.moyenne - mienne.moyenne, 'point')}</strong> de moyenne pour rattraper {devant.joueur.pseudo}.</> : <>Autant de points que {devant.joueur.pseudo}, qui a gagné plus souvent.</>}</p>}
            <Regles />
          </div>
        </>
      ) : <div className="page suite-podium"><p>Le classement s’affichera après le premier résultat.</p><Regles ouvert /></div>}
    </main>
  );
}

const Regles = ({ ouvert }) => (
  <details open={ouvert}>
    <summary>Comment on compte les points ?</summary>
    <ul>
      <li>Chaque pari rapporte de 0 à 1 000 points. Plus tu es proche du vrai chiffre, plus tu en gagnes.</li>
      <li>L’écart se compte en pourcentage : se tromper de 10 billets coûte cher sur 50 vendus, presque rien sur 5 000.</li>
      <li>Le plus proche gagne 100 points de plus. En cas d’égalité, chacun les gagne.</li>
      <li>Le classement suit la moyenne de tes paris du trimestre.</li>
      <li>Tu peux rater un concert sur quatre. Au-delà, chaque concert raté compte 0.</li>
      <li>Il faut au moins 5 paris dans le trimestre pour gagner le trophée.</li>
    </ul>
  </details>
);

function Podium({ lignes, moi }) {
  return (
    <ol className="podium">
      {lignes.map((l, i) => (
        <li key={l.joueur.id} className={`m${i + 1} r${l.rang}`}>
          <Tete monstre={l.joueur.monstre} palette={2} taille={144} fond="colle" />
          <strong>{l.joueur.id === moi.id ? 'Toi' : l.joueur.pseudo}</strong>
          <div><b>{l.rang}</b><span><Grimpe n={l.moyenne} delai={300 + 250 * (2 - i)} /></span></div>
        </li>
      ))}
    </ol>
  );
}

function Rang({ l, i, moi }) {
  const bouge = l.avant === null ? 0 : l.avant - l.rang;
  return (
    <li className={l.joueur.id === moi.id ? 'moi' : ''} style={{ '--i': i }}>
      <span className="place"><b>{l.rang}</b>{bouge !== 0 && <small className={bouge > 0 ? 'monte' : 'descend'}><span aria-hidden="true">{bouge > 0 ? '▲' : '▼'}</span><span className="invisible">{bouge > 0 ? 'gagne' : 'perd'} </span>{Math.abs(bouge)}</small>}</span>
      <Tete monstre={l.joueur.monstre} palette={2} />
      <span className="qui"><strong>{l.joueur.id === moi.id ? 'Toi' : l.joueur.pseudo}</strong><small>{l.paris} {l.paris > 1 ? 'paris' : 'pari'} sur {l.concerts}{l.zeros > 0 && `, ${pluriel(l.zeros, 'oubli')}`}</small></span>
      <span className="forme" role="img" aria-label={`Derniers concerts : ${l.forme.map((p) => (p === null ? 'pas joué' : p)).join(', ')}`}>{l.forme.map((p, k) => <i key={k} className={p === null ? 'rien' : ''} style={{ height: `${p === null ? 8 : 12 + Math.min(1100, p) * 0.08}%` }} />)}</span>
      <b className="moyenne">{nb(l.moyenne)}</b>
    </li>
  );
}
