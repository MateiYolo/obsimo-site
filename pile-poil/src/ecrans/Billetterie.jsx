// L'espace de Jeanne : créer un concert, rentrer le chiffre, tenir la liste de l'équipe.
import { useEffect, useState } from 'react';
import { dateReleve, jourParis } from '../../server/regles.js';
import { Champ, Erreur, Lien, Partager, useEnvoi } from '../commun.jsx';
import { DUREES, NOM_DUREE, aller, api, jour, moment, nb, participation } from '../outils.js';
import { annonce, invitation } from './Concert.jsx';

export function Billetterie({ donnees, recharger }) {
  const { concerts } = donnees;
  const groupe = (etat) => concerts.filter((c) => c.etat === etat);
  const attendus = groupe('ferme').sort((a, b) => a.releve.localeCompare(b.releve));
  return (
    <main className="page">
      <h1>Billetterie</h1>
      <p><Lien className="gros-bouton" vers="/billetterie/nouveau">Ajouter un concert</Lien></p>
      {attendus.length > 0 && <h2>Chiffres à rentrer</h2>}
      {attendus.map((c) => <Attendu key={c.id} c={c} recharger={recharger} />)}
      {groupe('ouvert').length > 0 && <h2>Paris ouverts</h2>}
      {groupe('ouvert').map((c) => (
        <Ligne key={c.id} c={c} info={`Ferme ${moment(c.cloture)}. ${c.parieurs.length ? participation(c.parieurs.length, donnees.equipe) : 'Aucun pari'}.`}>
          <Partager texte={invitation(c)}>Partager</Partager>
          <Lien className="bouton" vers={`/billetterie/${c.id}`}>Modifier</Lien>
        </Ligne>
      ))}
      {groupe('revele').length > 0 && <h2>Résultats donnés</h2>}
      {groupe('revele').reverse().map((c) => (
        <Ligne key={c.id} c={c} info={`Relevé ${jour(c.releve)}`}>
          <Partager texte={annonce(c)}>Annoncer</Partager>
          <Lien className="bouton" vers={`/billetterie/${c.id}/chiffre`}>Corriger</Lien>
          <Lien className="bouton" vers={`/billetterie/nouveau/${c.id}`}>Dupliquer</Lien>
        </Ligne>
      ))}
      <Equipe />
    </main>
  );
}

const Ligne = ({ c, info, children }) => (
  <section className="ligne">
    <Lien vers={`/concert/${c.id}`}><strong>{c.artiste}</strong></Lien>
    <p>{[c.salle, c.ville].filter(Boolean).join(', ')}. {info}</p>
    <div className="boutons">{children}</div>
  </section>
);

function Attendu({ c }) {
  const pret = jourParis() >= c.releve;
  return (
    <Ligne c={c} info={pret ? 'C’est le moment du relevé.' : `Relevé ${jour(c.releve)}.`}>
      <Lien className={pret ? 'bouton fort' : 'bouton'} vers={`/billetterie/${c.id}/chiffre`}>{pret ? 'Rentrer le chiffre' : 'Déjà complet ?'}</Lien>
      <Lien className="bouton" vers={`/billetterie/${c.id}`}>Modifier</Lien>
    </Ligne>
  );
}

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
    aller(`/billetterie/${c.id}/pret`, { remplacer: true });
  });

  if (c.etat === 'ouvert' || c.etat === 'annule') return <main className="page"><h1>{c.artiste}</h1><p>{c.etat === 'ouvert' ? 'Les paris sont encore ouverts.' : 'Ce pari est annulé.'}</p></main>;
  if (recap) {
    return (
      <main className="page">
        <p>{c.artiste}, {c.salle}</p>
        <p className="enorme">{complet ? 'Complet' : nb(n)}</p>
        <p>{complet ? `Les ${nb(c.jauge)} places sont parties${duree ? `. ${NOM_DUREE[duree]}` : ''}.` : `billets vendus sur ${nb(c.jauge)}, préventes comprises, sans les invitations.`}</p>
        {!complet && n > c.jauge && <p><strong>C’est plus que la jauge. Vérifie le chiffre.</strong></p>}
        <p>{c.etat === 'revele' ? 'Les points et le classement seront recalculés, et tout le monde verra que le chiffre a été corrigé.' : 'En publiant, la révélation s’ouvre pour tout le monde.'}</p>
        <Erreur>{envoi.erreur}</Erreur>
        <button className="gros-bouton" disabled={envoi.envoi} onClick={envoi.lancer}>{c.etat === 'revele' ? 'Corriger le chiffre' : 'Publier'}</button>
        <button className="lien" onClick={() => setRecap(false)}>Revenir</button>
      </main>
    );
  }
  return (
    <main className="page">
      <h1>{c.artiste}</h1>
      <p>{c.salle}, relevé {jour(c.releve)}</p>
      <form className="formulaire" onSubmit={(e) => { e.preventDefault(); setRecap(true); }}>
        {tot
          ? <p>Le relevé n’est pas encore arrivé. Tu peux seulement déclarer un complet.</p>
          : <>
            {!complet && <Champ nom="Billets vendus" className="geant" inputMode="numeric" autoFocus value={vendus} onChange={(e) => setVendus(e.target.value.replace(/\D/g, '').slice(0, 6))} aide="Préventes comprises, sans les invitations." />}
            <label className="case"><input type="checkbox" checked={complet} onChange={(e) => setComplet(e.target.checked)} /> C’est complet</label>
          </>}
        {complet && c.gros && (
          <label className="champ"><span>Complet en combien de temps ?</span>
            <select required value={duree} onChange={(e) => setDuree(e.target.value)}><option value="">Choisis</option>{DUREES.map((d) => <option key={d} value={d}>{NOM_DUREE[d]}</option>)}</select>
          </label>
        )}
        <button className="gros-bouton" disabled={!ok}>Vérifier</button>
      </form>
    </main>
  );
}

export const Pret = ({ c }) => (
  <main className="page">
    <h1>La révélation est prête</h1>
    <p>Préviens l’équipe. Le message ne donne pas le chiffre.</p>
    <p className="boutons"><Partager texte={annonce(c)}>Envoyer sur WhatsApp</Partager><Lien className="bouton fort" vers={`/concert/${c.id}`}>La regarder</Lien></p>
  </main>
);

/* ---------- La fiche ---------- */

const local = (iso) => { const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

export function Fiche({ c, modele, concerts, recharger }) {
  const de = c || modele;
  const [f, setF] = useState({
    artiste: de?.artiste ?? '', salle: c?.salle ?? '', ville: c?.ville ?? '', jauge: c?.jauge ?? '', date: c?.date ?? '',
    cloture: de ? local(de.cloture) : '', gros: de?.gros ?? false, prevente: c?.prevente ?? '', releve: c?.releve ?? '',
  });
  const [annuler, setAnnuler] = useState(false);
  const salles = [...new Map(concerts.map((x) => [x.salle, x])).values()];
  const propose = f.cloture ? dateReleve(f.cloture.slice(0, 10), f.gros) : '';
  const [releveLibre, setReleveLibre] = useState(!!c && c.releve !== propose);
  const releve = releveLibre ? f.releve : propose;

  const changer = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    const connue = k === 'salle' && salles.find((s) => s.salle.toLowerCase() === v.trim().toLowerCase());
    setF({ ...f, [k]: v, ...(connue && { ville: connue.ville, jauge: connue.jauge }) });
  };
  const nombre = (v) => (v === '' ? null : Number(v));
  const envoi = useEnvoi(async () => {
    const corps = { ...f, releve, cloture: new Date(f.cloture).toISOString(), jauge: nombre(f.jauge), prevente: nombre(f.prevente) };
    const { id } = await api(c ? `concerts/${c.id}` : 'concerts', corps);
    await recharger();
    aller(`/concert/${c?.id ?? id}`, { remplacer: true });
  });
  const annulation = useEnvoi(async () => { await api(`concerts/${c.id}/annuler`, {}); await recharger(); aller('/billetterie', { remplacer: true }); });

  return (
    <main className="page">
      <h1>{c ? 'Modifier la fiche' : 'Nouveau concert'}</h1>
      <form className="formulaire" onSubmit={(e) => { e.preventDefault(); envoi.lancer(); }}>
        <Champ nom="Artiste" required maxLength={80} value={f.artiste} onChange={changer('artiste')} />
        <Champ nom="Salle" required maxLength={80} list="salles" autoComplete="off" value={f.salle} onChange={changer('salle')} aide="Une salle déjà utilisée remplit la ville et la jauge toute seule." />
        <datalist id="salles">{salles.map((s) => <option key={s.salle} value={s.salle}>{s.ville}</option>)}</datalist>
        <div className="duo">
          <Champ nom="Ville" maxLength={80} value={f.ville} onChange={changer('ville')} />
          <Champ nom="Jauge" required type="number" min="1" max="200000" inputMode="numeric" value={f.jauge} onChange={changer('jauge')} />
        </div>
        <Champ nom="Mise en vente" required type="datetime-local" value={f.cloture} onChange={changer('cloture')} aide="Les paris ferment à cette heure-là." />
        <label className="case"><input type="checkbox" checked={f.gros} onChange={changer('gros')} /> Gros concert : relevé le lendemain, on peut parier « complet »</label>
        {releve && !releveLibre && <p>Relevé <strong>{jour(releve)}</strong>. <button type="button" className="lien" onClick={() => { setF({ ...f, releve }); setReleveLibre(true); }}>Changer</button></p>}
        {releveLibre && <Champ nom="Relevé" required type="date" value={f.releve} onChange={changer('releve')} />}
        <div className="duo">
          <Champ nom="Date du concert" type="date" value={f.date} onChange={changer('date')} aide="Facultatif" />
          <Champ nom="Déjà vendus en prévente" type="number" min="0" inputMode="numeric" value={f.prevente} onChange={changer('prevente')} aide="Facultatif, visible de tous" />
        </div>
        <Erreur>{envoi.erreur || annulation.erreur}</Erreur>
        <button className="gros-bouton" disabled={envoi.envoi}>{c ? 'Enregistrer' : 'Ouvrir les paris'}</button>
        {c && !annuler && <button type="button" className="lien" onClick={() => setAnnuler(true)}>Annuler ce pari</button>}
        {annuler && <p><strong>Le concert disparaît du jeu, sans points pour personne. On ne peut pas revenir en arrière.</strong><br /><button type="button" className="bouton" disabled={annulation.envoi} onClick={annulation.lancer}>Oui, annuler le pari</button></p>}
      </form>
    </main>
  );
}

/* ---------- L'équipe ---------- */

function Equipe() {
  const [r, setR] = useState(null);
  const [emails, setEmails] = useState('');
  const [codes, setCodes] = useState({});
  const [retrait, setRetrait] = useState(null);
  const charger = () => api('equipe').then(setR);
  const action = useEnvoi(async (f) => { await f(); await charger(); });
  useEffect(() => { action.lancer(async () => {}); /* premier chargement */ }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <h2>L’équipe</h2>
      <form className="formulaire" onSubmit={(e) => { e.preventDefault(); action.lancer(async () => { await api('equipe', { emails }); setEmails(''); }); }}>
        <label className="champ"><span>Ajouter des gens</span><textarea rows="2" required value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="Une ou plusieurs adresses mail" /></label>
        <Erreur>{action.erreur}</Erreur>
        <button className="bouton fort" disabled={action.envoi}>Ajouter</button>
      </form>
      {r && !r.mail && <p>L’envoi des codes par mail n’est pas encore branché : donne son code à chacun, il marche 24 h.</p>}
      {r?.joueurs.filter((j) => !j.parti).map((j) => (
        <section key={j.id} className="ligne">
          <strong>{j.pseudo || j.email}</strong>
          <p>{j.pseudo && `${j.email}. `}{j.admin ? 'Gère la billetterie. ' : ''}{j.connecte ? '' : 'Pas encore venu.'}</p>
          {codes[j.id] && <p>Code à lui donner : <strong className="code">{codes[j.id]}</strong></p>}
          <div className="boutons">
            {!r.mail && <button className="bouton" onClick={() => action.lancer(async () => { const { code } = await api(`equipe/${j.id}/code`, {}); setCodes({ ...codes, [j.id]: code }); })}>Donner un code</button>}
            <button className="bouton" onClick={() => action.lancer(() => api(`equipe/${j.id}/admin`, { admin: !j.admin }))}>{j.admin ? 'Retirer la billetterie' : 'Confier la billetterie'}</button>
            {retrait === j.id
              ? <button className="bouton fort" onClick={() => action.lancer(() => api(`equipe/${j.id}/retirer`, {}))}>Confirmer le départ</button>
              : <button className="bouton" onClick={() => setRetrait(j.id)}>Retirer</button>}
          </div>
        </section>
      ))}
    </>
  );
}
