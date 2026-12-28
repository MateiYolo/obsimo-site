import { useState } from 'react';
import { Champ, Erreur, Icone, Lien, Soleil, useEnvoi } from '../commun.jsx';
import { Tete, Vivant } from '../Tete.jsx';
import { deCombien, erreur as proportion, verdict } from '../jeu.js';
import { api, dire, nb, ordinal, pari, vibrer } from '../outils.js';
import { encres } from '../palettes.js';

const PALETTE = 1;
// un monstre de la même encre que le soleil s'y fondrait
const fond = (monstre) => (monstre.couleur === 0 ? 'clair' : '');

/* ---------- L'atelier : choisir son monstre et son pseudo ---------- */

const TRAITS = [
  ['type', 'Forme', ['Poilu', 'Cyclope', 'Fantôme', 'Poulpe', 'Trois-yeux', 'Nuage', 'Gueulard']],
  ['couleur', 'Encre', ['1', '2', '3', '4', '5', '6']],
  ['yeux', 'Yeux', ['Ronds', 'Endormis', 'Méfiants', 'Étonnés', 'Dilatés']],
  ['bouche', 'Bouche', ['Sourire', 'Blasé', 'Rire', 'Crocs', 'Langue']],
  ['motif', 'Motif', ['Uni', 'Ventre', 'Taches', 'Rayures']],
];
const hasard = (n) => Math.floor(Math.random() * n);

export function Atelier({ moi, recharger, fini }) {
  const [monstre, setMonstre] = useState(moi.monstre);
  const [trait, setTrait] = useState(0);
  const [pseudo, setPseudo] = useState(moi.pseudo || '');
  const [humeur, setHumeur] = useState('calme');
  const envoi = useEnvoi(async () => {
    await api('profil', { pseudo, monstre });
    setHumeur('fier');
    await recharger();
    if (fini) { dire('Nouvelle tête enregistrée'); fini(); }
  });
  const choisir = (neuf) => { vibrer(); setHumeur('content'); setMonstre({ ...monstre, ...neuf }); };
  const [cle, nom, choix] = TRAITS[trait];

  return (
    <main className="atelier">
      <header>
        {fini && <Lien vers="/moi" aria-label="Retour"><Icone nom="retour" /></Lien>}
        <h1>{fini ? 'Change de tête' : 'Fais-toi une tête'}</h1>
        <button className="de" onClick={() => choisir(Object.fromEntries(TRAITS.map(([k, , c]) => [k, hasard(c.length)])))} aria-label="Un monstre au hasard"><Icone nom="de" /></button>
      </header>
      <Soleil className={fond(monstre)}><Vivant monstre={monstre} palette={PALETTE} humeur={humeur} /></Soleil>
      <form onSubmit={(e) => { e.preventDefault(); envoi.lancer(); }}>
        <div className="traits" role="tablist">
          {TRAITS.map(([k, n], i) => <button key={k} type="button" role="tab" aria-selected={i === trait} onClick={() => { vibrer(4); setTrait(i); }}>{n}</button>)}
        </div>
        <fieldset key={cle} className="choix">
          <legend className="invisible">{nom}</legend>
          {choix.map((c, i) => (
            <label key={c} style={{ '--i': i }}>
              <input type="radio" name={cle} checked={monstre[cle] === i} onChange={() => choisir({ [cle]: i })} aria-label={`${nom} ${c}`} />
              <Tete monstre={{ ...monstre, [cle]: i }} palette={PALETTE} />
            </label>
          ))}
        </fieldset>
        <Champ nom="On t’appelle comment ?" required maxLength={20} autoComplete="nickname" value={pseudo} onChange={(e) => setPseudo(e.target.value)} />
        <Erreur>{envoi.erreur}</Erreur>
        <button className="gros-bouton" disabled={envoi.envoi}>{fini ? 'Garder cette tête' : 'C’est moi !'}</button>
      </form>
    </main>
  );
}

/* ---------- Ma page ---------- */

// La médiane des erreurs : un seul gros raté ne change pas le portrait.
function tendance(joues) {
  if (joues.length < 3) return null;
  const e = joues.map((c) => proportion(c.resultat.vendus + c.maNote.ecart, c.resultat.vendus)).sort((a, b) => a - b);
  const pct = Math.round(100 * (e[Math.floor((e.length - 1) / 2)] + e[Math.ceil((e.length - 1) / 2)]) / 2);
  if (Math.abs(pct) <= 5) return { pct, mot: 'Tu vises juste', aide: 'Autant de paris trop hauts que trop bas.' };
  return pct > 0 ? { pct, mot: 'Tu es optimiste', aide: `En général, tu vises ${pct} % trop haut.` } : { pct, mot: 'Tu es pessimiste', aide: `En général, tu vises ${-pct} % trop bas.` };
}

export function Moi({ donnees, recharger }) {
  const { moi, classement, concerts } = donnees;
  const sortie = useEnvoi(async () => { await api('sortie', {}); await recharger(); });
  const joues = concerts.filter((c) => c.maNote).toReversed();
  const t = tendance(joues);
  const record = joues.toSorted((a, b) => b.maNote.points - a.maNote.points)[0];
  return (
    <main className="ma-page">
      <section className="scene">
        <Soleil className={fond(moi.monstre)}><Vivant monstre={moi.monstre} palette={PALETTE} humeur={classement?.rang === 1 ? 'fier' : 'calme'} /></Soleil>
        <h1>{moi.pseudo}</h1>
        <Lien className="bouton" vers="/moi/monstre">Changer de tête</Lien>
      </section>
      <section className="page">
        {classement ? (
          <dl className="chiffres">
            <div><dd>{ordinal(classement.rang)}</dd><dt>sur {classement.sur}</dt></div>
            <div><dd>{nb(classement.moyenne)}</dd><dt>points en moyenne</dt></div>
            <div><dd>{moi.serie}</dd><dt>{moi.serie > 1 ? 'paris d’affilée' : 'pari d’affilée'}</dt></div>
          </dl>
        ) : <p>Tes chiffres arrivent après ta première révélation.</p>}
        {t && (
          <div className="tendance">
            <h2>{t.mot}</h2>
            <span className="jauge" aria-hidden="true"><i style={{ left: `${50 + Math.max(-46, Math.min(46, t.pct * 0.6))}%` }} /></span>
            <p>{t.aide}</p>
          </div>
        )}
        {joues.length > 0 && <h2>Mes paris</h2>}
        <ul className="mes-paris">
          {joues.map((c) => (
            <li key={c.id}>
              <Lien vers={`/concert/${c.id}`} style={encres(c.palette)}>
                <span><strong>{c.artiste}</strong><small>{pari(c.monPari)}, {c.monPari.complet && c.resultat.complet ? 'bien vu' : deCombien(c.maNote.ecart)}</small></span>
                <span className="note"><b>{nb(c.maNote.points)}</b><small>{c === record && joues.length > 1 ? 'Ton record' : verdict(c.maNote, c.resultat.vendus).mot}</small></span>
              </Lien>
            </li>
          ))}
        </ul>
        <Erreur>{sortie.erreur}</Erreur>
        <button className="lien" onClick={sortie.lancer}>Me déconnecter</button>
      </section>
    </main>
  );
}
