// L'espace de Jeanne : créer un concert, rentrer le chiffre, tenir la liste de l'équipe.
import { useEffect, useState } from 'react';
import { dateReleve, jourParis } from '../../server/regles.js';
import { Champ, EnGrand, Erreur, Grimpe, Icone, Lien, Partager, Rebours, Soleil, useEnvoi } from '../commun.jsx';
import { Tete } from '../Tete.jsx';
import { annonce, annonces, invitation, invitations } from '../jeu.js';
import { DUREES, NOM_DUREE, aller, api, bientot, dire, jour, jourCourt, lieu, moment, nb, pluriel, vibrer } from '../outils.js';
import { encres } from '../palettes.js';
import { Affiche } from './Accueil.jsx';

export function Billetterie({ donnees }) {
  const { concerts, equipe } = donnees;
  const groupe = (etat) => concerts.filter((c) => c.etat === etat);
  const pret = (c) => jourParis() >= c.releve;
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
      {!aRentrer.length && <p>{enAttente.length ? `Rien à faire. Prochain relevé ${bientot(enAttente[0].releve)} : ${enAttente[0].artiste}.` : 'Rien à faire pour l’instant.'}</p>}
      <Lien className="gros-bouton" vers="/billetterie/nouveau"><Icone nom="plus" />Ajouter un concert</Lien>

      <Groupe nom="Paris ouverts" liste={ouverts} tous={ouverts.length > 1 && <Partager texte={invitations(ouverts)}>Relancer pour les {ouverts.length}</Partager>} info={(c) => <>Ferme dans <Rebours d={c.cloture} />, {c.parieurs.length} sur {equipe.length} ont parié</>}>
        {(c) => <><Partager texte={invitation(c)}>Relancer</Partager><Lien className="bouton" vers={`/billetterie/${c.id}`}>Modifier</Lien></>}
      </Groupe>
      <Groupe nom="En attente du relevé" liste={enAttente} info={(c) => `Relevé ${bientot(c.releve)}`}>
        {(c) => <><Lien className="bouton" vers={`/billetterie/${c.id}/chiffre`}>Déjà complet ?</Lien><Lien className="bouton" vers={`/billetterie/${c.id}`}>Modifier</Lien></>}
      </Groupe>
      <Groupe nom="Terminés" replie liste={finis} info={(c) => `Relevé ${jourCourt(c.releve)}`}>
        {(c) => <><Partager texte={annonce(c)}>Annoncer</Partager><Lien className="bouton" vers={`/billetterie/nouveau/${c.id}`}>Dupliquer</Lien><Lien className="bouton" vers={`/billetterie/${c.id}/chiffre`}>Corriger</Lien></>}
      </Groupe>

      <Lien className="vers-equipe" vers="/billetterie/equipe">
        <span><strong>L’équipe</strong><small>{pluriel(equipe.length, 'personne')}</small></span>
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
          <details><summary><span><strong>{c.artiste}</strong><small>{info(c)}</small></span></summary><div className="boutons">{children(c)}</div></details>
        ) : (
          <><Lien vers={`/concert/${c.id}`}><strong>{c.artiste}</strong></Lien><p>{info(c)}</p><div className="boutons">{children(c)}</div></>
        )}
      </article>
    ))}
  </section>
);

const Haut = ({ titre, sous, vers = '/billetterie' }) => (
  <header className="haut"><Lien vers={vers} aria-label="Retour"><Icone nom="retour" /></Lien><div><h1>{titre}</h1>{sous && <p>{sous}</p>}</div></header>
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
    aller(`/billetterie/${c.id}/pret`, { remplacer: true });
  });
  const cadre = (corps) => <main className="chiffre" style={encres(c.palette)}><Haut titre={c.artiste} sous={`${c.salle}, relevé ${jour(c.releve)}`} />{corps}</main>;

  if (c.etat === 'ouvert' || c.etat === 'annule') return cadre(<p className="page">{c.etat === 'ouvert' ? 'Les paris sont encore ouverts.' : 'Ce pari est annulé.'}</p>);
  if (recap) {
    return cadre(
      <section className="scene">
        <Soleil>{complet ? <EnGrand mot="Complet" /> : <EnGrand n={n}><Grimpe n={n} duree={500} /></EnGrand>}<small>{complet ? NOM_DUREE[duree] ?? `${nb(c.jauge)} places` : `vendus sur ${nb(c.jauge)}`}</small></Soleil>
        <h2>C’est le bon chiffre ?</h2>
        {!complet && n > c.jauge && <p><strong>Attention, c’est plus que la jauge.</strong></p>}
        <p>{c.etat === 'revele' ? 'Les points et le classement seront recalculés, et tout le monde verra que le chiffre a été corrigé.' : 'En publiant, la révélation s’ouvre pour tout le monde.'}</p>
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
      <p>{tot ? 'Le relevé n’est pas encore arrivé, tu peux seulement déclarer un complet.' : 'Préventes comprises, sans les invitations.'}</p>
      {!tot && <button type="button" className="bouton" aria-pressed={complet} onClick={() => { vibrer(); setComplet(!complet); }}>{complet ? 'Finalement, pas complet' : 'C’est complet'}</button>}
      {complet && c.gros && <Puces nom="Complet en combien de temps ?" choix={DUREES.map((d) => [d, NOM_DUREE[d]])} valeur={duree} choisir={setDuree} />}
      <button className="gros-bouton" disabled={!ok}>Vérifier</button>
    </form>,
  );
}

// Après chaque publication, une seule chose à faire : prévenir l'équipe.
export function Pret({ c, concerts }) {
  const ouvert = c.etat === 'ouvert';
  const reste = concerts.filter((x) => x.etat === 'ferme' && x.releve <= jourParis()).sort((a, b) => a.releve.localeCompare(b.releve));
  // les autres publiés du même jour partent dans le même message
  const lot = concerts.filter((x) => (ouvert ? x.etat === 'ouvert' : x.etat === 'revele' && x.releve === c.releve));
  return (
    <main className="page pret">
      <h1>{ouvert ? 'Les paris sont ouverts' : 'La révélation est prête'}</h1>
      {!ouvert && reste.length > 0 && <Lien className="gros-bouton" vers={`/billetterie/${reste[0].id}/chiffre`}>Chiffre suivant : {reste[0].artiste}<Icone nom="suite" /></Lien>}
      <div className="modele"><Affiche c={{ ...c, vu: false, monPari: null }} seule /></div>
      <p>{ouvert ? 'Envoie le lien à l’équipe, avec l’heure de fermeture dedans.' : 'Préviens l’équipe. Le message ne donne pas le chiffre.'}</p>
      <Partager className="gros-bouton" texte={ouvert ? invitation(c) : annonce(c)}>{ouvert ? 'Envoyer le lien' : 'Prévenir l’équipe'}</Partager>
      <div className="boutons">
        {lot.length > 1 && <Partager texte={ouvert ? invitations(lot) : annonces(lot)}>{ouvert ? `Un message pour les ${lot.length} paris` : `Un message pour les ${lot.length} résultats`}</Partager>}
        {ouvert && <Lien className="bouton" vers="/billetterie/nouveau">Ajouter un autre concert</Lien>}
        <Lien className="bouton" vers={`/concert/${c.id}`}>{ouvert ? 'Parier' : 'Regarder la révélation'}</Lien><Lien className="bouton" vers="/billetterie">Billetterie</Lien>
      </div>
    </main>
  );
}

/* ---------- La fiche ---------- */

const Puces = ({ nom, choix, valeur, choisir }) => (
  <fieldset className="puces">
    <legend>{nom}</legend>
    {choix.map(([v, texte]) => <button key={texte} type="button" aria-pressed={valeur === v} onClick={() => { vibrer(); choisir(v); }}>{texte}</button>)}
  </fieldset>
);
// Au clavier, un champ date passe par des années comme 0002 : tant que l'année n'est pas crédible, il compte pour vide.
const credible = (d) => (/^20\d\d-\d\d-\d\d$/.test(d) ? d : '');
const local = (iso) => { const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

const ANNEES = { min: '2020-01-01', max: '2099-12-31' };

export function Fiche({ c, modele, concerts, recharger }) {
  const [f, setF] = useState(() => {
    const de = c || modele;
    const [date, h] = c ? local(c.cloture).split('T') : ['', '10:00'];
    return {
      artiste: de?.artiste ?? '', salle: c?.salle ?? '', ville: c?.ville ?? '', jauge: c?.jauge ?? '', date: c?.date ?? '',
      vente: date, heure: h, gros: de?.gros ?? false, prevente: c?.prevente ?? '', releve: c?.releve ?? '',
    };
  });
  const [annuler, setAnnuler] = useState(false);
  // les dernières salles utilisées d'abord
  const salles = [...new Map(concerts.map((x) => [x.salle.toLowerCase(), x])).values()].reverse();
  const vente = credible(f.vente);
  const propose = vente ? dateReleve(vente, f.gros) : '';
  const [releveLibre, setReleveLibre] = useState(!!c && c.releve !== propose);
  const releve = releveLibre ? f.releve : propose;
  const cloture = vente && f.heure ? new Date(`${vente}T${f.heure}`) : null;

  const poser = (neuf) => setF((x) => ({ ...x, ...neuf }));
  const prendre = (s) => poser({ salle: s.salle, ville: s.ville, jauge: s.jauge });
  const changer = (k) => (e) => {
    const v = e.target.value;
    poser({ [k]: v });
    const connue = k === 'salle' && salles.find((s) => s.salle.toLowerCase() === v.trim().toLowerCase());
    if (connue) prendre(connue);
  };
  const nombre = (v) => (v === '' ? null : Number(v));
  const envoi = useEnvoi(async () => {
    const { vente: _, heure, ...reste } = f;
    const { id } = await api(c ? `concerts/${c.id}` : 'concerts', { ...reste, releve, cloture: cloture.toISOString(), jauge: nombre(f.jauge), prevente: nombre(f.prevente) });
    await recharger();
    if (c) dire('Fiche enregistrée');
    aller(c ? '/billetterie' : `/billetterie/${id}/pret`, { remplacer: true });
  });
  const annulation = useEnvoi(async () => { await api(`concerts/${c.id}/annuler`, {}); await recharger(); aller('/billetterie', { remplacer: true }); });

  const apercu = {
    id: 0, artiste: f.artiste || 'Artiste', salle: f.salle || 'Salle', ville: f.ville, jauge: Number(f.jauge) || 0, parieurs: [], etat: 'ouvert', monPari: null,
    cloture: cloture ?? new Date(Date.now() + 6048e5), palette: c ? c.palette : Math.max(0, ...concerts.map((x) => x.id)) % 4,
  };
  return (
    <main className="edition">
      <Haut titre={c ? 'Modifier' : 'Nouveau concert'} />
      <div className="modele" aria-hidden="true"><Affiche c={apercu} seule /></div>
      <form className="formulaire" onSubmit={(e) => { e.preventDefault(); envoi.lancer(); }}>
        <Champ nom="Artiste" required maxLength={80} autoComplete="off" value={f.artiste} onChange={changer('artiste')} />
        {!c && salles.length > 0 && <Puces nom="Une salle habituelle" choix={salles.slice(0, 5).map((s) => [s, s.salle])} valeur={salles.find((s) => s.salle === f.salle)} choisir={prendre} />}
        <Champ nom={salles.length && !c ? 'Ou une autre' : 'Salle'} required maxLength={80} autoComplete="off" value={f.salle} onChange={changer('salle')} />
        <div className="duo">
          <Champ nom="Ville" maxLength={80} autoComplete="off" value={f.ville} onChange={changer('ville')} />
          <Champ nom="Jauge" required type="number" min="1" max="200000" inputMode="numeric" value={f.jauge} onChange={changer('jauge')} />
        </div>
        <div className="duo">
          <Champ nom="Mise en vente" required type="date" {...ANNEES} value={f.vente} onChange={changer('vente')} />
          <Champ nom="À" required type="time" value={f.heure} onChange={changer('heure')} />
        </div>
        <Puces nom="Heure habituelle" choix={['10:00', '11:00', '12:00', '18:00'].map((h) => [h, `${h.slice(0, 2)} h`])} valeur={f.heure} choisir={(heure) => poser({ heure })} />
        <label className="bascule"><input type="checkbox" role="switch" checked={f.gros} onChange={(e) => { vibrer(); poser({ gros: e.target.checked }); }} /><i /><span><strong>Gros concert</strong><small>Relevé dès le lendemain, et on peut parier « complet ».</small></span></label>
        {credible(releve) && cloture && <p className="resume">Les paris ferment {moment(cloture)}. Tu rentres le chiffre <strong>{jour(releve)}</strong>.</p>}
        <details open={!!(releveLibre || f.date || f.prevente)}>
          <summary>Prévente, dates</summary>
          <Champ nom="Déjà vendus en prévente" type="number" min="0" inputMode="numeric" value={f.prevente} onChange={changer('prevente')} aide="Visible de tous pendant les paris." />
          <div className="duo">
            <Champ nom="Date du concert" type="date" {...ANNEES} value={f.date} onChange={changer('date')} />
            <Champ nom="Jour du relevé" type="date" {...ANNEES} value={releve} onChange={(e) => { poser({ releve: e.target.value }); setReleveLibre(true); }} />
          </div>
        </details>
        <Erreur>{envoi.erreur || annulation.erreur}</Erreur>
        <button className="gros-bouton" disabled={envoi.envoi}>{c ? 'Enregistrer' : 'Ouvrir les paris'}</button>
        {c && !annuler && <button type="button" className="lien" onClick={() => setAnnuler(true)}>Annuler ce pari</button>}
        {annuler && <p><strong>Le concert disparaît du jeu, sans points pour personne. On ne peut pas revenir en arrière.</strong><br /><button type="button" className="bouton" disabled={annulation.envoi} onClick={annulation.lancer}>Oui, annuler le pari</button></p>}
      </form>
    </main>
  );
}

/* ---------- L'équipe ---------- */

export function Equipe() {
  const [r, setR] = useState(null);
  const [emails, setEmails] = useState('');
  const [codes, setCodes] = useState({});
  const [retrait, setRetrait] = useState(null);
  const charger = () => api('equipe').then(setR);
  const action = useEnvoi(async (f) => { await f(); await charger(); });
  useEffect(() => { action.lancer(async () => {}); /* premier chargement */ }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const presents = r?.joueurs.filter((j) => !j.parti) ?? [];

  return (
    <main className="equipe">
      <Haut titre="L’équipe" sous={r && pluriel(presents.length, 'personne')} />
      <div className="page">
        <form className="formulaire" onSubmit={(e) => { e.preventDefault(); action.lancer(async () => { await api('equipe', { emails }); setEmails(''); dire('C’est ajouté'); }); }}>
          <label className="champ"><span>Ajouter des gens</span><textarea rows="2" required value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="Colle une ou plusieurs adresses mail" /></label>
          <Erreur>{action.erreur}</Erreur>
          <button className="gros-bouton" disabled={action.envoi || !emails.trim()}>Ajouter</button>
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
                    ? <button className="bouton fort" onClick={() => action.lancer(() => api(`equipe/${j.id}/retirer`, {}))}>Confirmer le départ</button>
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
