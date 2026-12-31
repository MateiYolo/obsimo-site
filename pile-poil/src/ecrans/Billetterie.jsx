// L'espace de Jeanne : rentrer le chiffre, relancer, tenir la liste de l'équipe. Créer un concert : Fiche.jsx.
import { useEffect, useState } from 'react';
import { jourParis } from '../../server/regles.js';
import { EnGrand, Erreur, Grimpe, Icone, Lien, Partager, Soleil, useEnvoi } from '../commun.jsx';
import { Tete } from '../Tete.jsx';
import { annonce, annonces, correction, inscription, invitation, invitations } from '../jeu.js';
import { DUREES, NOM_DUREE, aller, api, bientot, dire, enumerer, finParis, jourCourt, lieu, nb, pluriel, vibrer } from '../outils.js';
import { encres } from '../palettes.js';
import { Affiche } from './Accueil.jsx';
import { Annuler } from './Fiche.jsx';

export function Billetterie({ donnees }) {
  const { concerts, equipe, invitation: cle } = donnees;
  const groupe = (etat) => concerts.filter((c) => c.etat === etat);
  const pret = (c) => jourParis() >= c.releve;
  const absents = (c) => equipe.filter((j) => j.inscrit && !c.parieurs.some((p) => p.id === j.id)).map((j) => j.pseudo);
  const jamais = equipe.filter((j) => !j.inscrit).length;
  const fermes = groupe('ferme').sort((a, b) => a.releve.localeCompare(b.releve));
  const aRentrer = fermes.filter(pret), enAttente = fermes.filter((c) => !pret(c)), ouverts = groupe('ouvert'), finis = groupe('revele').toReversed();
  return (
    <main className="page billetterie">
      <h1>{aRentrer.length ? pluriel(aRentrer.length, 'chiffre') + ' à rentrer' : 'Billetterie'}</h1>
      {aRentrer.map((c) => (
        <Lien key={c.id} className="tache" vers={`/billetterie/${c.id}/chiffre`} style={encres(c.palette)}>
          <Soleil><span className="mystere">?</span></Soleil>
          <span><strong>{c.artiste}</strong><small>{lieu(c)}</small></span>
          <span className="appel">Rentrer<Icone nom="suite" /></span>
        </Lien>
      ))}
      {!aRentrer.length && <p>{enAttente.length ? `Rien à faire. Prochain chiffre à rentrer ${bientot(enAttente[0].releve)} : ${enAttente[0].artiste}.` : 'Rien à faire pour l’instant.'}</p>}
      <Lien className="gros-bouton" vers="/billetterie/nouveau"><Icone nom="plus" />Ajouter un concert</Lien>

      <Groupe nom="Paris ouverts" liste={ouverts} tous={ouverts.length > 1 && <Partager texte={invitations(ouverts, cle)}>Relancer pour les {ouverts.length}</Partager>} info={(c) => <>Fin des paris {finParis(c.cloture)}. {c.parieurs.length} sur {equipe.length} ont parié{absents(c).length > 0 && `. Pas encore : ${enumerer(absents(c), 4)}`}</>}>
        {(c) => <><Partager texte={invitation(c, cle)}>Relancer</Partager><Lien className="bouton" vers={`/billetterie/${c.id}`}>Modifier</Lien></>}
      </Groupe>
      <Groupe nom="En attente du résultat" liste={enAttente} info={(c) => `Chiffre à rentrer ${bientot(c.releve)}`}>
        {(c) => <><Lien className="bouton" vers={`/billetterie/${c.id}/chiffre`}>Déjà complet ?</Lien><Lien className="bouton" vers={`/billetterie/${c.id}`}>Modifier</Lien></>}
      </Groupe>
      <Groupe nom="Terminés" replie liste={finis} info={(c) => `Résultat du ${jourCourt(c.releve)}`}>
        {(c) => <><Partager texte={annonce(c)}>Annoncer</Partager><Lien className="bouton" vers={`/billetterie/nouveau/${c.id}`}>Dupliquer</Lien><Lien className="bouton" vers={`/billetterie/${c.id}/chiffre`}>Corriger</Lien></>}
      </Groupe>

      <Lien className="vers-equipe" vers="/billetterie/equipe">
        <span><strong>L’équipe</strong><small>{pluriel(equipe.length, 'personne')}{jamais > 0 && `, dont ${jamais} jamais ${jamais > 1 ? 'venues' : 'venue'}`}</small></span>
        <span className="tas" aria-hidden="true">{equipe.slice(0, 5).map((j) => <Tete key={j.id} monstre={j.monstre} palette={3} />)}</span>
        <Icone nom="suite" />
      </Lien>
    </main>
  );
}

const Groupe = ({ nom, liste, info, tous, replie, children }) => liste.length > 0 && (
  <section>
    <h2>{nom}</h2>
    {tous}
    {liste.map((c) => (
      <article key={c.id} className="fiche">
        <i className="puce" style={encres(c.palette)} />
        {replie ? (
          <details><summary><span><strong>{c.artiste}</strong><small>{lieu(c)}</small><small>{info(c)}</small></span></summary><div className="boutons">{children(c)}</div></details>
        ) : (
          <><Lien vers={`/concert/${c.id}`}><strong>{c.artiste}</strong></Lien><small>{lieu(c)}</small><p>{info(c)}</p><div className="boutons">{children(c)}</div></>
        )}
      </article>
    ))}
  </section>
);

export const Haut = ({ titre, sous, retour }) => (
  <header className="haut">
    {retour ? <button type="button" aria-label="Retour" onClick={retour}><Icone nom="retour" /></button> : <Lien vers="/billetterie" aria-label="Retour"><Icone nom="retour" /></Lien>}
    <div><h1>{titre}</h1>{sous && <p>{sous}</p>}</div>
  </header>
);

/* ---------- Le chiffre ---------- */

export function Chiffre({ c, recharger }) {
  const tot = c.etat !== 'revele' && jourParis() < c.releve;
  const [vendus, setVendus] = useState('');
  const [complet, setComplet] = useState(tot);
  const [duree, setDuree] = useState('');
  const [recap, setRecap] = useState(false);
  const n = Number(vendus);
  const ok = complet ? !c.gros || duree : vendus !== '';
  const envoi = useEnvoi(async () => {
    await api(`concerts/${c.id}/resultat`, { vendus: complet ? undefined : n, complet, duree: duree || undefined });
    await recharger();
    vibrer([10, 40, 30]);
    aller(`/billetterie/${c.id}/${c.etat === 'revele' ? 'corrige' : 'pret'}`, { remplacer: true });
  });
  const cadre = (corps) => <main className="chiffre" style={encres(c.palette)}><Haut titre={c.artiste} sous={`${c.salle}, billets vendus au ${jourCourt(c.releve)}`} />{corps}</main>;

  if (c.etat === 'ouvert' || c.etat === 'annule') return cadre(<p className="page">{c.etat === 'ouvert' ? 'Les paris sont encore ouverts.' : 'Ce pari est annulé.'}</p>);
  const part = Math.round((100 * n) / c.jauge);
  const doute = complet ? '' : n > c.jauge ? 'Attention, c’est plus que la jauge.'
    : n < c.prevente ? `Attention, c’est moins que les ${nb(c.prevente)} billets déjà vendus en prévente.`
    : n < c.jauge * 0.02 ? `Attention, ça ne fait que ${part < 1 ? 'moins de 1' : part} % de la salle. Il ne manque pas un zéro ?` : '';
  if (recap) {
    return cadre(
      <section className="scene">
        <Soleil>{complet ? <EnGrand mot="Complet" /> : <EnGrand n={n}><Grimpe n={n} duree={500} /></EnGrand>}<small>{complet ? NOM_DUREE[duree] ?? `${nb(c.jauge)} places` : `vendus sur ${nb(c.jauge)}, ${part} %`}</small></Soleil>
        <h2>C’est le bon chiffre ?</h2>
        {doute && <p className="doute"><strong>{doute}</strong></p>}
        <p>{c.etat === 'revele' ? 'Les points et le classement seront recalculés, et tout le monde verra que le chiffre a été corrigé.' : 'Dès que tu publies, toute l’équipe peut voir le résultat.'}</p>
        <Erreur>{envoi.erreur}</Erreur>
        <button className="gros-bouton" disabled={envoi.envoi} onClick={envoi.lancer}>{c.etat === 'revele' ? 'Corriger le chiffre' : 'Publier'}</button>
        <button className="lien" onClick={() => setRecap(false)}>Revenir</button>
      </section>,
    );
  }
  return cadre(
    <form className="scene" onSubmit={(e) => { e.preventDefault(); setRecap(true); }}>
      <Soleil>
        {complet ? <EnGrand mot="Complet" /> : (
          <label><span className="invisible">Billets vendus</span>
            <input inputMode="numeric" autoFocus placeholder="0" value={vendus} style={{ '--n': Math.max(3, vendus.length) }} onChange={(e) => setVendus(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          </label>
        )}
        <small>{complet ? `${nb(c.jauge)} places` : vendus ? `${Math.round((100 * n) / c.jauge)} % de la jauge` : 'billets vendus'}</small>
      </Soleil>
      <p>{tot ? `Tu pourras rentrer le chiffre ${bientot(c.releve)}. En attendant, tu peux seulement indiquer que c’est complet.` : 'Compte les préventes, mais pas les invitations.'}</p>
      {!tot && <button type="button" className="bouton" aria-pressed={complet} onClick={() => { vibrer(); setComplet(!complet); }}>{complet ? 'Finalement, pas complet' : 'C’est complet'}</button>}
      {complet && c.gros && <Puces nom="Complet en combien de temps ?" choix={DUREES.map((d) => [d, NOM_DUREE[d]])} valeur={duree} choisir={setDuree} />}
      <button className="gros-bouton" disabled={!ok}>Vérifier</button>
      {c.etat === 'revele'
        ? <Annuler c={c} recharger={recharger} quitter={(vers) => aller(vers, { remplacer: true })} mot="Retirer ce concert du jeu" />
        : <Lien className="lien" vers={`/billetterie/${c.id}`}>Vente reportée ou annulée ?</Lien>}
    </form>,
  );
}

// Après chaque publication, une seule chose à faire : prévenir l'équipe. L'affiche mène au concert, les onglets au reste.
export function Pret({ c, concerts, donnees, corrige }) {
  const ouvert = c.etat === 'ouvert';
  const suivant = !ouvert && concerts.filter((x) => x.etat === 'ferme' && x.releve <= jourParis()).sort((a, b) => a.releve.localeCompare(b.releve))[0];
  // les chiffres publiés le même jour partent dans le même message
  const lot = corrige ? [c] : concerts.filter((x) => x.etat === 'revele' && x.releve === c.releve);
  const message = corrige ? correction(c) : ouvert ? invitation(c, donnees.invitation) : lot.length > 1 ? annonces(lot) : annonce(c);
  const prevenir = ouvert ? 'Envoyer le lien à l’équipe' : lot.length > 1 ? `Prévenir pour les ${lot.length} résultats` : 'Prévenir l’équipe';
  return (
    <main className="page pret">
      <h1>{ouvert ? 'Les paris sont ouverts' : corrige ? 'Le chiffre est corrigé' : 'Le résultat est publié'}</h1>
      <Lien className="lien-affiche" vers={`/concert/${c.id}`}><Affiche c={{ ...c, vu: false, monPari: null }} /></Lien>
      {ouvert && <p>L’équipe peut parier jusqu’au <strong>{finParis(c.cloture)}</strong>.</p>}
      {suivant && <Lien className="gros-bouton" vers={`/billetterie/${suivant.id}/chiffre`}>Chiffre suivant : {suivant.artiste}<Icone nom="suite" /></Lien>}
      <Partager className={suivant ? 'bouton' : 'gros-bouton'} texte={message}>{prevenir}</Partager>
      {ouvert && (
        <section>
          <h2>Un autre concert à ajouter ?</h2>
          <div className="duo"><Lien className="bouton" vers={`/billetterie/nouveau/${c.id}`}>Même artiste</Lien><Lien className="bouton" vers="/billetterie/nouveau">Autre artiste</Lien></div>
        </section>
      )}
    </main>
  );
}

export const Puces = ({ nom, choix, valeur, choisir }) => (
  <fieldset className="puces">
    <legend>{nom}</legend>
    {choix.map(([v, texte]) => <button key={texte} type="button" aria-pressed={valeur === v} onClick={() => { vibrer(); choisir(v); }}>{texte}</button>)}
  </fieldset>
);

/* ---------- L'équipe ---------- */

export function Equipe() {
  const [r, setR] = useState(null);
  const [emails, setEmails] = useState('');
  const [codes, setCodes] = useState({});
  const [retrait, setRetrait] = useState(null);
  const [change, setChange] = useState(false);
  const charger = () => api('equipe').then(setR);
  const action = useEnvoi(async (f) => { await f(); await charger(); });
  useEffect(() => { action.lancer(async () => {}); /* premier chargement */ }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const presents = r?.joueurs.filter((j) => !j.parti) ?? [];

  return (
    <main className="equipe">
      <Haut titre="L’équipe" sous={r && pluriel(presents.length, 'personne')} />
      <div className="page">
        {r?.mail && (
          <>
            <p>Envoie ce lien à l’équipe : chacun s’inscrit avec son mail et choisit son monstre.</p>
            <Partager className="gros-bouton" texte={inscription(r.invitation)}>Envoyer le lien d’inscription</Partager>
            {change ? (
              <div className="boutons">
                <button className="bouton fort" disabled={action.envoi} onClick={() => action.lancer(async () => { await api('invitation', {}); setChange(false); dire('Le lien a changé, envoie le nouveau'); })}>Couper l’ancien lien</button>
                <button className="bouton" onClick={() => setChange(false)}>Le garder</button>
              </div>
            ) : <button className="lien" onClick={() => setChange(true)}>Lien envoyé à la mauvaise personne ?</button>}
          </>
        )}
        <Erreur>{action.erreur}</Erreur>
        <form className="formulaire" onSubmit={(e) => { e.preventDefault(); action.lancer(async () => { await api('equipe', { emails }); setEmails(''); dire('C’est ajouté'); }); }}>
          <label className="champ"><span>{r?.mail ? 'Ou ajouter quelqu’un par son mail' : 'Ajouter des gens'}</span><textarea rows="2" required value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="Colle une ou plusieurs adresses mail" /></label>
          <button className="bouton" disabled={action.envoi || !emails.trim()}>Ajouter</button>
        </form>
        {r && !r.mail && <p>L’envoi des codes par mail n’est pas encore branché : donne son code à chacun, il marche 24 h.</p>}
        <ul className="membres">
          {presents.map((j) => (
            <li key={j.id}>
              <details>
                <summary><Tete monstre={j.monstre} palette={3} /><span><strong>{j.pseudo || j.email}</strong><small>{[j.pseudo && j.email, j.admin && 'gère la billetterie', !j.connecte && 'pas encore venu'].filter(Boolean).join(', ')}</small></span></summary>
                <div className="boutons">
                  {!r.mail && <button className="bouton" onClick={() => action.lancer(async () => { const { code } = await api(`equipe/${j.id}/code`, {}); setCodes({ ...codes, [j.id]: code }); })}>Donner un code</button>}
                  <button className="bouton" onClick={() => action.lancer(() => api(`equipe/${j.id}/admin`, { admin: !j.admin }))}>{j.admin ? 'Retirer la billetterie' : 'Confier la billetterie'}</button>
                  {retrait === j.id
                    ? <button className="bouton fort" onClick={() => action.lancer(async () => { await api(`equipe/${j.id}/retirer`, {}); dire('C’est retiré, et le lien d’inscription a changé'); })}>Confirmer le départ</button>
                    : <button className="bouton" onClick={() => setRetrait(j.id)}>Retirer</button>}
                </div>
                {codes[j.id] && <p>Code à lui donner : <strong className="code">{codes[j.id]}</strong></p>}
              </details>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
