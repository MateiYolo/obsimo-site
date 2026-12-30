import { useState } from 'react';
import { ACCESSOIRES, PLACES, accessoire } from '../../server/accessoires.js';
import { Champ, Erreur, Icone, Lien, useEnvoi } from '../commun.jsx';
import { Tete, Vedette } from '../Tete.jsx';
import { deCombien, erreur as proportion, verdict } from '../jeu.js';
import { api, dire, nb, ordinal, pari, vibrer } from '../outils.js';
import { encres } from '../palettes.js';

const PALETTE = 1;

/* ---------- L'atelier : choisir son monstre et son pseudo ---------- */

const TRAITS = [
  ['type', 'Forme', ['Poilu', 'Cyclope', 'Fantôme', 'Poulpe', 'Trois-yeux', 'Nuage', 'Gueulard', 'Long-cou', 'Crabe', 'Serpentin', 'Oreillard', 'Échasse', 'Pavé', 'Bouée', 'Champignon', 'Étoile']],
  ['couleur', 'Couleurs', ['1', '2', '3', '4', '5', '6']],
  ['yeux', 'Yeux', ['Ronds', 'Endormis', 'Méfiants', 'Étonnés', 'Dilatés']],
  ['bouche', 'Bouche', ['Sourire', 'Blasé', 'Rire', 'Crocs', 'Langue']],
  ['motif', 'Motif', ['Uni', 'Ventre', 'Taches', 'Rayures', 'Damier', 'Étoiles']],
];
const GARDE_ROBE = ['garde-robe', 'Garde-robe'];
const hasard = (n) => Math.floor(Math.random() * n);

export function Atelier({ moi, recharger, fini, ouvert }) {
  const [monstre, setMonstre] = useState(moi.monstre);
  const traits = fini && moi.garderobe ? [GARDE_ROBE, ...TRAITS] : TRAITS; // rien à se mettre avant le premier pari
  const [trait, setTrait] = useState(ouvert || traits === TRAITS ? 0 : 1);
  const [pseudo, setPseudo] = useState(moi.pseudo || '');
  const [humeur, setHumeur] = useState('calme');
  const envoi = useEnvoi(async () => {
    await api('profil', { pseudo, monstre });
    setHumeur('fier');
    await recharger();
    if (fini) { dire('Ton monstre est enregistré'); fini(); }
  });
  const choisir = (neuf) => { vibrer(); setHumeur('content'); setMonstre({ ...monstre, ...neuf }); };
  const [cle, nom, choix] = traits[trait];

  return (
    <main className="atelier">
      <header>
        {fini && <Lien vers="/moi" aria-label="Retour"><Icone nom="retour" /></Lien>}
        <h1>{fini ? 'Change ton monstre' : 'Crée ton monstre'}</h1>
        <button className="de" onClick={() => choisir(Object.fromEntries(TRAITS.map(([k, , c]) => [k, hasard(c.length)])))} aria-label="Un monstre au hasard"><Icone nom="de" /></button>
      </header>
      <Vedette monstre={monstre} palette={PALETTE} humeur={humeur} />
      <form onSubmit={(e) => { e.preventDefault(); envoi.lancer(); }}>
        <div className="traits" role="tablist">
          {traits.map(([k, n], i) => <button key={k} type="button" role="tab" aria-selected={i === trait} onClick={() => { vibrer(4); setTrait(i); }}>{n}</button>)}
        </div>
        {!choix ? <GardeRobe garderobe={moi.garderobe} monstre={monstre} choisir={choisir} /> : <fieldset key={cle} className={`choix ${choix.length > 7 ? 'deux-rangs' : ''}`}>
          <legend className="invisible">{nom}</legend>
          {choix.map((c, i) => (
            <label key={c} style={{ '--i': i }}>
              <input type="radio" name={cle} checked={monstre[cle] === i} onChange={() => choisir({ [cle]: i })} aria-label={`${nom} ${c}`} />
              <Tete monstre={{ ...monstre, [cle]: i }} palette={PALETTE} />
            </label>
          ))}
        </fieldset>}
        {choix && <Champ nom="Ton pseudo" required maxLength={20} autoComplete="nickname" value={pseudo} onChange={(e) => setPseudo(e.target.value)} />}
        <Erreur>{envoi.erreur}</Erreur>
        <button className="gros-bouton" disabled={envoi.envoi}>{fini ? 'Enregistrer' : 'C’est parti'}</button>
      </form>
    </main>
  );
}

// Un seul accessoire à la fois, pour bien le voir.
const avec = (monstre, a) => ({ ...monstre, ...Object.fromEntries(PLACES.map((p) => [p, p === a.place ? a.id : null])) });
const avancee = (a, comptes) => (a.but > 1 ? `${Math.min(comptes[a.id], a.but)} sur ${a.but}` : a.regle);

function GardeRobe({ garderobe: { miens, comptes }, monstre, choisir }) {
  const ordre = (a) => (miens.includes(a.id) ? 0 : a.secret ? 2 : 1);
  return (
    <ul className="garde-robe" aria-label="Garde-robe">
      {ACCESSOIRES.toSorted((a, b) => ordre(a) - ordre(b)).map((a, i) => {
        const rang = ordre(a), porte = monstre[a.place] === a.id;
        const [clic, nom, legende] = [
          [() => choisir({ [a.place]: porte ? null : a.id }), a.nom, a.nom],
          [() => dire(`${a.nom} : ${a.regle.toLowerCase()}`), `${a.nom}, pas encore gagné : ${a.regle}`, avancee(a, comptes)],
          [() => dire('Accessoire secret : tu sauras comment le gagner en le gagnant'), 'Accessoire secret, pas encore gagné', 'Secret'],
        ][rang];
        return (
          <li key={a.id} style={{ '--i': i }}>
            <button type="button" className={['', 'a-gagner', 'secret'][rang]} aria-pressed={rang ? undefined : porte} aria-label={nom} onClick={clic}>
              {rang === 2 ? <span className="tete rond">?</span> : <Tete monstre={avec(monstre, a)} palette={PALETTE} className={a.place} />}
              <small>{legende}</small>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// La carte de la page Moi : où en est la collection, et l'accessoire le plus près de tomber.
function Collection({ garderobe: { miens, comptes }, monstre }) {
  const [but] = ACCESSOIRES.filter((a) => a.but > 1 && !miens.includes(a.id)).toSorted((a, b) => comptes[b.id] / b.but - comptes[a.id] / a.but);
  const montre = but ?? accessoire(miens.at(-1));
  return (
    <Lien className="collection" vers="/moi/monstre/garde-robe">
      <Tete monstre={avec(monstre, montre)} palette={PALETTE} className={`${but ? 'a-gagner' : ''} ${montre.place}`} />
      <span><strong>Ma garde-robe</strong><small>{miens.length} sur {ACCESSOIRES.length} accessoires</small>{but && <small>{but.nom} : {avancee(but, comptes)}</small>}</span>
      <Icone nom="suite" />
    </Lien>
  );
}

/* ---------- Ma page ---------- */

// La médiane des erreurs : un seul gros raté ne change pas le portrait.
function tendance(joues) {
  if (joues.length < 3) return null;
  const e = joues.map((c) => proportion(c.resultat.vendus + c.maNote.ecart, c.resultat.vendus)).sort((a, b) => a - b);
  const pct = Math.round(100 * (e[Math.floor((e.length - 1) / 2)] + e[Math.ceil((e.length - 1) / 2)]) / 2);
  if (Math.abs(pct) <= 5) {
    // des erreurs qui se compensent ne font pas un bon viseur
    const typique = e.map(Math.abs).sort((a, b) => a - b)[Math.floor(e.length / 2)];
    return { pct, mot: typique <= 0.15 ? 'Tu vises juste' : 'Ni trop haut, ni trop bas', aide: 'Tu te trompes autant dans un sens que dans l’autre.' };
  }
  return pct > 0 ? { pct, mot: 'Tu es optimiste', aide: `En général, tu paries ${pct} % trop haut.` } : { pct, mot: 'Tu es pessimiste', aide: `En général, tu paries ${-pct} % trop bas.` };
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
        <Vedette monstre={moi.monstre} palette={PALETTE} humeur={classement?.rang === 1 ? 'fier' : 'calme'} />
        <h1>{moi.pseudo}</h1>
        <Lien className="bouton" vers="/moi/monstre">Changer mon monstre</Lien>
      </section>
      <section className="page">
        {classement ? (
          <dl className="chiffres">
            <div><dd>{ordinal(classement.rang)}</dd><dt>sur {classement.sur}</dt></div>
            <div><dd>{nb(classement.moyenne)}</dd><dt>points en moyenne</dt></div>
            <div><dd>{moi.serie}</dd><dt>{moi.serie > 1 ? 'paris d’affilée' : 'pari d’affilée'}</dt></div>
          </dl>
        ) : <p>Tes statistiques s’afficheront après ton premier résultat.</p>}
        {moi.garderobe && <Collection garderobe={moi.garderobe} monstre={moi.monstre} />}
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
