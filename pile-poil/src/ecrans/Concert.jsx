import { useEffect, useState } from 'react';
import { Monte } from '../Monte.jsx';
import { Erreur, Lien, Partager } from '../commun.jsx';
import { NOM_DUREE, api, dans, jour, jourAn, lienVers, moment, montant, nb, participation, pluriel } from '../outils.js';
import { ouvrirPari, ouvrirRevelation } from '../salle/index.js';

export const invitation = (c) => `🎟️ ${c.artiste}, ${c.salle} : combien de billets vendus ${c.gros ? 'dès le lendemain' : 'en une semaine'} ? Tu as jusqu’à ${moment(c.cloture)} pour parier.\n${lienVers(`/concert/${c.id}`)}`;
export const annonce = (c) => `🥁 ${c.artiste}, ${c.salle} : le chiffre est tombé. La révélation est prête.\n${lienVers(`/concert/${c.id}`)}`;

export function Concert({ concert: c, donnees, recharger }) {
  const [parie, setParie] = useState(!c.monPari || c.jaugeChangee);
  const { moi } = donnees;

  // les paris ferment pendant qu'on regarde la page
  useEffect(() => {
    const reste = new Date(c.cloture) - Date.now();
    if (c.etat !== 'ouvert' || reste > 864e5) return;
    const t = setTimeout(recharger, Math.max(0, reste) + 1500);
    return () => clearTimeout(t);
  }, [c.cloture, c.etat, recharger]);

  if (c.etat === 'revele') return <Resultat concert={c} recharger={recharger} />;
  // l'écran de pari reste en place jusqu'à la fin de son animation : c'est lui qui dit quand passer à la suite
  const valider = (pari) => api(`concerts/${c.id}/pari`, pari);
  const sceller = async () => { await recharger(); setParie(false); };

  return (
    <main>
      <header className="entete">
        <h1>{c.artiste}</h1>
        <p>{[c.salle, c.ville, c.date && jourAn(c.date)].filter(Boolean).join(', ')}</p>
      </header>
      {c.etat === 'annule' && <p className="page">Ce pari est annulé. Il ne rapporte et ne coûte rien à personne.</p>}
      {c.etat === 'ouvert' && (
        <p className="consigne">
          {c.jaugeChangee && <strong>La jauge est passée à {nb(c.jauge)}, revois ton pari. </strong>}
          Combien de billets vendus d’ici {jour(c.releve)}&nbsp;?{c.prevente ? ` ${pluriel(c.prevente, 'billet')} déjà en prévente.` : ''} Ça ferme dans {dans(c.cloture)}.
        </p>
      )}
      {c.etat === 'ouvert' && parie && (
        <Monte key={`${c.jauge}${c.gros}`} ouvrir={ouvrirPari} donnees={{ concert: c, moi, valeur: c.monPari }} rappels={{ surChange() {}, surValider: valider, surScelle: sceller }} />
      )}
      {(c.etat === 'ferme' || (c.etat === 'ouvert' && !parie)) && (
        <section className="page">
          {c.monPari ? <><p>Ton pari</p><p className="enorme">{c.monPari.complet ? 'Complet' : nb(c.monPari.montant)}</p>{c.monPari.complet && <p>{NOM_DUREE[c.monPari.duree]}</p>}</> : <p className="enorme">Raté</p>}
          <p>{c.etat === 'ferme' ? `${c.monPari ? 'Les paris sont fermés.' : 'Les paris ont fermé sans toi.'} Le chiffre tombe ${jour(c.releve)}.` : 'Il reste secret jusqu’au résultat.'}</p>
          {c.etat === 'ouvert' && <button className="gros-bouton" onClick={() => setParie(true)}>Changer mon pari</button>}
        </section>
      )}
      {c.etat !== 'annule' && (
        <section className="page">
          <h2>{c.parieurs.length ? participation(c.parieurs.length, donnees.equipe) : 'Aucun pari pour l’instant'}</h2>
          <p>{c.parieurs.map((p) => p.pseudo).join(', ')}</p>
          {c.etat === 'ouvert' && <Partager texte={invitation(c)}>Envoyer le lien à l’équipe</Partager>}
        </section>
      )}
    </main>
  );
}

function Resultat({ concert: c, recharger }) {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState('');
  const [show, setShow] = useState(false);
  useEffect(() => { api(`concerts/${c.id}/revelation`).then(setDonnees, (e) => setErreur(e.message)); }, [c.id]);

  const finir = async () => {
    setShow(false);
    if (!c.vu) await api(`concerts/${c.id}/vu`, {}).then(recharger).catch((e) => setErreur(e.message));
  };
  if (show) return <Monte ouvrir={ouvrirRevelation} donnees={donnees} rappels={{ surFin: finir }} className="plein" />;

  if (!c.vu) {
    return (
      <main className="page lever">
        <p>{c.artiste}, {c.salle}</p>
        <h1>Le chiffre est tombé</h1>
        <p>{c.monPari ? `Tu avais dit ${montant(c.monPari).toLowerCase()}.` : 'Tu n’avais pas parié, mais tu peux juger les autres.'}</p>
        <Erreur>{erreur}</Erreur>
        <button className="gros-bouton" disabled={!donnees} onClick={() => setShow(true)}>Lancer la révélation</button>
      </main>
    );
  }
  return (
    <main className="page">
      <h1>{c.artiste}</h1>
      <p>{[c.salle, c.ville].filter(Boolean).join(', ')}</p>
      <p className="enorme">{c.resultat.complet ? 'Complet' : nb(c.resultat.vendus)}</p>
      <p>{c.resultat.complet ? (c.resultat.duree ? NOM_DUREE[c.resultat.duree] : `Les ${nb(c.jauge)} places sont parties.`) : `billets vendus sur ${nb(c.jauge)}`}{c.corrige && ' (chiffre corrigé après coup)'}</p>
      <Erreur>{erreur}</Erreur>
      {donnees && (donnees.joueurs.length ? (
        <ol className="tableau">
          {donnees.joueurs.map((j) => (
            <li key={j.id} className={j.id === donnees.moiId ? 'moi' : ''}>
              <span><strong>{j.pseudo}</strong><small>{montant(j)}{j.gagnant && ', le plus proche'}{j.plantade && ', la plantade'}</small></span>
              <b>{nb(j.points)}</b>
            </li>
          ))}
        </ol>
      ) : <p>Personne n’avait parié sur celui-là.</p>)}
      <button className="bouton" disabled={!donnees} onClick={() => setShow(true)}>Revoir la révélation</button>{' '}
      <Lien className="bouton" vers="/classement">Le classement</Lien>
    </main>
  );
}
