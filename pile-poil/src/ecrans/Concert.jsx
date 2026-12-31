import { useEffect, useState } from 'react';
import { Monte } from '../Monte.jsx';
import { Tete, Vedette, Vivant } from '../Tete.jsx';
import { CopierLien, EnGrand, Enveloppe, Erreur, Grimpe, Icone, Lien, Partager, Rebours, Soleil } from '../commun.jsx';
import { aRevoir, deCombien, erreur as proportion, lienEquipe, suite, urgence, vantardise, verdict } from '../jeu.js';
import { NOM_DUREE, api, bientot, enumerer, jour, lieu, nb, ordinal, pari, pluriel, vibrer } from '../outils.js';
import { ouvrirPari, ouvrirRevelation, preparerRevelation } from '../salle/index.js';

export function Concert({ concert: c, donnees, recharger, garderPari }) {
  const [parie, setParie] = useState(!c.monPari || aRevoir(c));

  // les paris ferment pendant qu'on regarde la page
  useEffect(() => {
    const reste = new Date(c.cloture) - Date.now();
    if (c.etat !== 'ouvert' || reste > 864e5) return;
    const t = setTimeout(recharger, Math.max(0, reste) + 1500);
    return () => clearTimeout(t);
  }, [c.cloture, c.etat, recharger]);

  // l'écran de pari reste en place jusqu'à la fin de son animation : c'est lui qui dit quand passer à la suite
  const valider = async (p) => { await api(`concerts/${c.id}/pari`, p); garderPari(c.id, p); };
  const sceller = async () => { await recharger(); setParie(false); };
  const enTrain = c.etat === 'ouvert' && parie;

  return (
    <main className={`concert ${enTrain ? 'en-pari' : ''}`} style={{ viewTransitionName: `concert-${c.id}` }}>
      <header className="tete-concert">
        <Lien vers="/" aria-label="Retour aux concerts"><Icone nom="retour" /></Lien>
        <div><h1>{c.artiste}</h1><p>{lieu(c)}</p></div>
        {c.etat === 'ouvert' && <span className="delai"><small>fin des paris dans</small><Rebours d={c.cloture} /></span>}
      </header>
      {enTrain && (
        <>
          <p className="consigne">
            {c.rouvert && <strong>La mise en vente a été reportée, les paris ont rouvert. </strong>}
            {!c.jaugeChangee && c.preventeChangee && <strong>La prévente a changé, vérifie ton pari. </strong>}
            {c.jaugeChangee && <strong>La jauge est passée à {nb(c.jauge)}, vérifie ton pari. </strong>}
            Combien de billets seront vendus d’ici {jour(c.releve)}&nbsp;?{c.prevente ? ` ${nb(c.prevente)} sont déjà vendus en prévente, compte-les dedans.` : ''}
            {!donnees.concerts.some((x) => x.vu) && <small>Plus tu es proche, plus tu gagnes de points. Ton pari reste secret jusqu’au résultat.</small>}
          </p>
          <Monte key={`${c.jauge}${c.gros}`} ouvrir={ouvrirPari} donnees={{ concert: c, moi: donnees.moi, valeur: c.monPari }} rappels={{ surChange() {}, surValider: valider, surScelle: sceller }} />
        </>
      )}
      {(c.etat === 'ferme' || (c.etat === 'ouvert' && !parie)) && <Pose c={c} donnees={donnees} changer={() => setParie(true)} />}
      {c.etat === 'annule' && <div className="page"><h2>Ce pari est annulé</h2><p>Il ne compte pas dans le classement.</p><Suite c={c} donnees={donnees} /></div>}
      {c.etat === 'revele' && <Revele c={c} donnees={donnees} recharger={recharger} />}
    </main>
  );
}

// Toujours une porte de sortie : le prochain concert qui attend quelque chose, sinon l'accueil.
function Suite({ c, donnees }) {
  const { prochain: autre, memes } = suite(donnees.concerts, c);
  return autre
    ? <div>{memes > 1 && <p className="reste">{c.etat === 'revele' ? `Encore ${memes} résultats à voir` : `Encore ${memes} concerts où parier`}</p>}<Lien className="gros-bouton" vers={`/concert/${autre.id}`}>{urgence(autre) === 0 ? `Voir le résultat : ${autre.artiste}` : `Parier sur ${autre.artiste}`}<Icone nom="suite" /></Lien></div>
    : <Lien className="gros-bouton" vers="/">Retour aux concerts</Lien>;
}

/* ---------- Pari posé ---------- */

function Pose({ c, donnees, changer }) {
  const { moi, equipe } = donnees;
  const p = c.monPari;
  const attendus = equipe.filter((j) => j.inscrit && !c.parieurs.some((x) => x.id === j.id));
  const ouvert = c.etat === 'ouvert';
  return (
    <>
      <section className="scene">
        {p ? (
          <Soleil>
            <Enveloppe sceau={moi.monstre} palette={c.palette}>
              {p.complet ? <EnGrand mot="Complet" /> : <EnGrand n={p.montant} />}{p.complet && p.duree && <small>{NOM_DUREE[p.duree]}</small>}
            </Enveloppe>
          </Soleil>
        ) : <Vedette monstre={moi.monstre} palette={c.palette} humeur="depite" />}
        <h2>{!p ? 'Tu n’as pas parié' : ouvert ? 'Ton pari est enregistré' : 'Les paris sont fermés'}</h2>
        <p>{p ? 'Reste appuyé sur l’enveloppe pour revoir ton chiffre.' : 'Tu peux rater un concert sur quatre sans perdre de points.'}</p>
        {ouvert && p && c.rouvert && <p><strong>La mise en vente a été reportée : tu peux encore changer ton pari.</strong></p>}
        <p><strong>Résultat {bientot(c.releve)}.</strong></p>
        <Suite c={c} donnees={donnees} />
      </section>
      <section className="page">
        <h2>{c.parieurs.length ? `${pluriel(c.parieurs.length, 'personne')} ${c.parieurs.length > 1 ? 'ont' : 'a'} parié` : 'Personne n’a parié'}</h2>
        <ul className="presents">
          {c.parieurs.map((j, i) => <li key={j.id} style={{ '--i': i }}><Tete monstre={j.monstre} palette={c.palette} />{j.id === moi.id ? 'Toi' : j.pseudo}</li>)}
          {ouvert && attendus.map((j, i) => <li key={j.id} className="absent" style={{ '--i': c.parieurs.length + i }}><Tete fond="" monstre={j.monstre} palette={c.palette} />{j.pseudo}</li>)}
        </ul>
        {ouvert && attendus.length > 0 && <p>Pas encore de pari de {enumerer(attendus.map((j) => j.pseudo))}.</p>}
        <div className="actions">
          <div className="boutons">
            {ouvert && <CopierLien lien={lienEquipe(`/concert/${c.id}`, donnees.invitation)} />}
            {ouvert && <button className="bouton" onClick={changer}>Changer mon pari</button>}
          </div>
        </div>
      </section>
    </>
  );
}

/* ---------- Résultat ---------- */

function Revele({ c, donnees, recharger }) {
  const [r, setR] = useState(null);
  const [erreur, setErreur] = useState('');
  const [show, setShow] = useState(false);
  useEffect(() => { api(`concerts/${c.id}/revelation`).then(setR, (e) => setErreur(e.message)); }, [c.id]);

  useEffect(() => { if (r && !c.vu) preparerRevelation(r.joueurs.map((j) => j.monstre)); }, [r, c.vu]);

  // le gagnant est à l'écran : on peut fermer là, le résultat est vu. L'app se met à jour en sortant.
  const noterVu = () => { if (!c.vu) api(`concerts/${c.id}/vu`, {}).catch(() => {}); };
  const finir = async () => {
    if (!c.vu) await api(`concerts/${c.id}/vu`, {}).then(recharger).catch((e) => setErreur(e.message));
    setShow(false);
    scrollTo(0, 0);
  };
  // sa place dans la suite des relevés choisit la mise en scène (src/salle/mises.js)
  const tour = donnees.concerts.filter((x) => x.etat !== 'annule' && (x.releve < c.releve || (x.releve === c.releve && x.id < c.id))).length;
  if (show) return <Monte ouvrir={ouvrirRevelation} donnees={{ ...r, tour }} rappels={{ surGagnant: noterVu, surFin: finir }} className="plein" />;
  if (c.vu) return <Resultat c={c} r={r} erreur={erreur} donnees={donnees} revoir={() => setShow(true)} />;
  return (
    <section className="scene rideau">
      <Soleil><span className="mystere">?</span></Soleil>
      <h2>Le résultat est là</h2>
      <p>{c.monPari ? `Tu avais parié ${pari(c.monPari)}.` : c.parieurs.length ? 'Tu n’avais pas parié, mais tu peux voir les paris des autres.' : 'Personne n’avait parié.'}</p>
      <Erreur>{erreur}</Erreur>
      <button className="gros-bouton" disabled={!r} onClick={() => { vibrer([10, 40, 10, 40, 30]); setShow(true); }}>Découvrir le résultat</button>
      <div className="rang-de-tetes" aria-hidden="true">{c.parieurs.map((j, i) => <Tete key={j.id} monstre={j.monstre} palette={c.palette} fond="colle" style={{ '--i': i }} />)}</div>
    </section>
  );
}

function Resultat({ c, r, erreur, donnees, revoir }) {
  const { complet, duree, vendus } = c.resultat;
  const moi = r?.joueurs.find((j) => j.id === r.moiId);
  const place = moi && 1 + r.joueurs.filter((j) => j.points > moi.points).length;
  const v = moi && verdict(moi, vendus);
  const egaux = moi?.gagnant ? r.joueurs.filter((j) => j.gagnant && j.id !== moi.id) : [];
  const gagne = moi?.rangAvant && moi.rangApres && moi.rangAvant - moi.rangApres;
  return (
    <>
      <section className="scene">
        <Soleil>{complet ? <EnGrand mot="Complet" /> : <EnGrand n={vendus}><Grimpe n={vendus} /></EnGrand>}<small>{complet ? NOM_DUREE[duree] ?? `${nb(c.jauge)} places` : `vendus sur ${nb(c.jauge)}`}</small></Soleil>
        {c.corrige && <p>La billetterie a corrigé ce chiffre après la publication.</p>}
      </section>
      {moi && (
        <section className="mon-score">
          <Vivant monstre={donnees.moi.monstre} palette={c.palette} humeur={v.humeur} />
          <div>
            <h2>{egaux.length && v.mot === 'Le plus proche !' ? 'À égalité !' : v.mot}</h2>
            <p className="points"><Grimpe n={moi.points} delai={500} /><small>points</small></p>
            {moi.bonus > 0 && <p>{nb(moi.points - moi.bonus)} + {moi.bonus} {!complet || !moi.complet ? 'pour le plus proche' : moi.duree === duree ? 'pour la bonne durée' : 'pour avoir dit complet'}</p>}
            <p>Tu avais parié {pari(moi)}{moi.complet ? '' : `, ${deCombien(moi.ecart)}`}.{egaux.length > 0 && ` Ex æquo avec ${enumerer(egaux.map((j) => j.pseudo), 2)}.`}</p>
            {moi.rangApres && <p>{moi.rangAvant && gagne > 0 ? `Tu gagnes ${pluriel(gagne, 'place')} : tu es maintenant ${ordinal(moi.rangApres)} au classement.` : gagne < 0 ? `Tu perds ${pluriel(-gagne, 'place')} : tu es maintenant ${ordinal(moi.rangApres)} au classement.` : `Tu es ${ordinal(moi.rangApres)} au classement.`}</p>}
          </div>
        </section>
      )}
      <section className="page">
        <Erreur>{erreur}</Erreur>
        {r && (r.joueurs.length ? <Ecarts r={r} palette={c.palette} /> : <p>Personne n’avait parié sur ce concert.</p>)}
        {r?.equipe > 1 && <p className="spectateurs">{r.spectateurs === r.equipe ? 'Toute l’équipe a vu le résultat : vous pouvez en parler.' : `${r.spectateurs} sur ${r.equipe} ont vu le résultat. Attends un peu avant d’en parler.`}</p>}
        <div className="actions">
          <Suite c={c} donnees={donnees} />
          <div className="boutons">
            {moi && <Partager texte={vantardise(c, moi, place, r.joueurs.length)}>Partager mon score</Partager>}
            <button className="bouton" disabled={!r} onClick={revoir}>Revoir l’animation</button>
            <Lien className="bouton" vers="/classement">Classement</Lien>
          </div>
        </div>
      </section>
    </>
  );
}

// Le vrai chiffre au milieu, chacun s'en écarte à gauche (trop bas) ou à droite (trop haut).
function Ecarts({ r, palette }) {
  const ecart = (j) => Math.log(1 + proportion(j.pari, r.vendus));
  const egalite = r.joueurs.filter((j) => j.gagnant).length > 1;
  const max = Math.max(0.2, ...r.joueurs.map((j) => Math.abs(ecart(j))));
  return (
    <>
      <h2>Les paris de l’équipe</h2>
      {r.joueurs.length > 1 && !r.complet && <p>L’écart se compte en proportion : parier la moitié du vrai chiffre, c’est aussi loin que parier le double.</p>}
      <p className="axe" aria-hidden="true"><span>Trop bas</span><b>{r.complet ? 'Complet' : nb(r.vendus)}</b><span>Trop haut</span></p>
      <ol className="ecarts">
        {r.joueurs.map((j, i) => {
          const x = r.complet && j.complet ? 0 : ecart(j) / max;
          return (
            <li key={j.id} className={`${j.id === r.moiId ? 'moi' : ''} ${j.gagnant ? 'gagnant' : ''}`} style={{ '--i': i }}>
              <Tete monstre={j.monstre} palette={palette} />
              <div>
                <p><strong>{j.pseudo}</strong> {pari(j)}{j.gagnant && <em>{egalite && !j.complet ? 'À égalité' : !r.complet || !j.complet ? 'Le plus proche' : j.duree === r.duree ? 'La bonne durée' : 'Complet, bien vu'}, +{j.bonus}</em>}{j.plantade && <em className="plantade">{j.points > 500 ? 'Le plus loin' : 'La plantade'}</em>}</p>
                <span className="piste"><i style={{ width: `${Math.max(1.5, Math.abs(x) * 50)}%`, [x < 0 ? 'right' : 'left']: '50%', '--sens': x < 0 ? '100%' : '0%' }} /></span>
              </div>
              <b>{nb(j.points)}</b>
            </li>
          );
        })}
      </ol>
    </>
  );
}
