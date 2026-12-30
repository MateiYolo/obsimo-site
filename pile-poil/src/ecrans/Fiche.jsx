// Créer un concert : une question par écran (l'artiste, la salle, la mise en vente), puis on vérifie et on ouvre.
// Modifier : le même récapitulatif, où chaque ligne rouvre sa question.
import { useEffect, useRef, useState } from 'react';
import { dateReleve, jourParis, plusJours } from '../../server/regles.js';
import { Champ, Erreur, Icone, useEnvoi } from '../commun.jsx';
import { aller, api, dire, jour, jourCourt, lieu, moment, pluriel, vibrer } from '../outils.js';
import { Affiche } from './Accueil.jsx';
import { Haut, Puces } from './Billetterie.jsx';

const NUMERO = { artiste: 1, salle: 2, places: 2, vente: 3 };
const HEURES = ['10:00', '11:00', '12:00', '18:00'];
const ANNEES = { min: '2020-01-01', max: '2099-12-31' };
// Au clavier, un champ date passe par des années comme 0002 : tant que l'année n'est pas crédible, il compte pour vide.
const credible = (d) => (/^20\d\d-\d\d-\d\d$/.test(d) ? d : '');
const local = (iso) => { const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const nombre = (v) => (v === '' ? null : Number(v));
const simple = (s) => s.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/* Les étapes vivent dans l'historique du navigateur : le geste « retour » du téléphone recule d'une question.
   n compte les pas depuis l'arrivée ; retour est le pas du récapitulatif quand on en vient pour corriger une ligne. */
function useEtapes(depart) {
  const [ici, setIci] = useState({ etape: depart, n: 0 });
  const fini = useRef(false);
  useEffect(() => {
    history.replaceState(null, '');
    const suivre = () => { if (!fini.current) setIci(history.state?.etape ? history.state : { etape: depart, n: 0 }); };
    addEventListener('popstate', suivre);
    return () => removeEventListener('popstate', suivre);
  }, [depart]);
  const ouvrir = (etape, retour = ici.retour) => {
    const pas = { etape, n: ici.n + 1, retour };
    history.pushState(pas, '');
    setIci(pas);
    scrollTo(0, 0);
  };
  return {
    ...ici,
    ouvrir,
    corriger: (etape) => ouvrir(etape, ici.n),
    // la question suivante, ou le récapitulatif si on en vient
    suivre: (etape) => (ici.retour == null ? ouvrir(etape) : history.go(ici.retour - ici.n)),
    // sort en effaçant les étapes de l'historique, pour ne pas y retomber en revenant en arrière
    quitter: (vers) => {
      fini.current = true;
      if (!ici.n) return aller(vers, { remplacer: true });
      addEventListener('popstate', () => aller(vers, { remplacer: true }), { once: true });
      history.go(-ici.n);
    },
  };
}

export function Fiche({ c, modele, concerts, recharger }) {
  const [f, setF] = useState(() => {
    const de = c || modele;
    // une tournée part souvent en vente d'un coup : le double garde la mise en vente si elle est à venir
    const [vente, heure] = c || modele?.etat === 'ouvert' ? local(de.cloture).split('T') : ['', '10:00'];
    return {
      artiste: de?.artiste ?? '', salle: c?.salle ?? '', ville: c?.ville ?? '', jauge: c?.jauge ?? '', date: c?.date ?? '',
      vente, heure, gros: de?.gros ?? false, prevente: c?.prevente ?? '', releve: c?.releve ?? '',
    };
  });
  const poser = (neuf) => setF((x) => ({ ...x, ...neuf }));
  const champ = (k) => ({ value: f[k], onChange: (e) => poser({ [k]: e.target.value }) });

  const vente = credible(f.vente);
  const propose = vente ? dateReleve(vente, f.gros) : '';
  const [releveLibre, setReleveLibre] = useState(!!c && c.releve !== propose);
  const releve = releveLibre ? credible(f.releve) : propose;
  const cloture = vente && f.heure ? new Date(`${vente}T${f.heure}`) : null;

  const pas = useEtapes(c ? 'fiche' : modele ? 'salle' : 'artiste');
  const { etape } = pas;
  const [erreur, setErreur] = useState('');
  useEffect(() => setErreur(''), [etape, f]);
  // au changement de question, le lecteur d'écran repart du titre (sauf si un champ a déjà pris la main)
  const titre = useRef(null);
  useEffect(() => { if (pas.n && !titre.current?.closest('form').contains(document.activeElement)) titre.current?.focus({ preventScroll: true }); }, [etape, pas.n]);

  // ce qui cloche dans une réponse, ou rien
  const souci = {
    artiste: () => !f.artiste.trim() && 'Il manque l’artiste.',
    salle: () => !f.salle.trim() && 'Il manque la salle.',
    places: () => !(Number(f.jauge) > 0) && 'Il manque la jauge.',
    vente: () => (!vente ? 'Choisis un jour.' : !f.heure ? 'Choisis une heure.' : !c && cloture <= new Date() && 'Cette date est déjà passée. Choisis-en une plus tard, pour que l’équipe ait le temps de parier.'),
    releve: () => !(releve > vente) && 'Choisis un jour après la mise en vente.',
  };
  const envoi = useEnvoi(async () => {
    const { vente: _, heure, ...reste } = f;
    const { id } = await api(c ? `concerts/${c.id}` : 'concerts', { ...reste, releve, cloture: cloture.toISOString(), jauge: nombre(f.jauge), prevente: nombre(f.prevente) });
    await recharger();
    if (c) dire('Concert enregistré');
    pas.quitter(c ? '/billetterie' : `/billetterie/${id}/pret`);
  });
  const valider = (e) => {
    e.preventDefault();
    if (etape === 'fiche') {
      const trou = Object.keys(souci).find((k) => souci[k]());
      return trou ? pas.corriger(trou) : envoi.lancer();
    }
    const non = souci[etape]?.();
    if (non) { vibrer([20, 60, 20]); return setErreur(non); }
    vibrer();
    pas.suivre({ artiste: 'salle', places: 'vente', vente: 'fiche' }[etape]);
  };

  const question = (mots) => <h2 ref={titre} tabIndex={-1}>{mots}</h2>;
  const suite = <><Erreur>{erreur}</Erreur><button className="gros-bouton">{pas.retour == null ? <>Suivant<Icone nom="suite" /></> : 'C’est bon'}</button></>;
  const ecrans = {
    artiste: () => <>{question('Qui joue ?')}<Champ nom="Artiste" required autoFocus maxLength={80} autoComplete="off" enterKeyHint="next" {...champ('artiste')} />{suite}</>,
    salle: () => (
      <>
        {question('Dans quelle salle ?')}
        <Salles concerts={concerts} actuelle={f} prendre={(s) => { vibrer(); poser({ salle: s.salle, ville: s.ville, jauge: s.jauge }); pas.suivre('vente'); }} ajouter={(salle) => { vibrer(); poser({ salle, ville: '', jauge: '' }); pas.ouvrir('places'); }} />
      </>
    ),
    places: () => (
      <>
        {question('Combien de places ?')}
        <Champ nom="Jauge" required autoFocus type="number" min="1" max="200000" inputMode="numeric" {...champ('jauge')} />
        <div className="duo">
          <Champ nom="Salle" required maxLength={80} autoComplete="off" {...champ('salle')} />
          <Champ nom="Ville" maxLength={80} autoComplete="off" {...champ('ville')} />
        </div>
        {suite}
      </>
    ),
    vente: () => (
      <>
        {question('En vente quand ?')}
        <p className="fin-paris" role="status">{cloture && (c || cloture > new Date()) ? <span key={+cloture}>Fin des paris : <strong>{moment(cloture)}</strong></span> : 'L’équipe peut parier jusqu’à la mise en vente.'}</p>
        <Calendrier valeur={vente} min={c ? '' : jourParis()} choisir={(d) => { vibrer(); poser({ vente: d }); if (releveLibre && !(credible(f.releve) > d)) setReleveLibre(false); }} />
        <Heure valeur={f.heure} choisir={(heure) => poser({ heure })} />
        {suite}
      </>
    ),
    prevente: () => <>{question('Déjà des billets vendus ?')}<Champ nom="Vendus en prévente" autoFocus type="number" min="0" max="200000" inputMode="numeric" aide="Toute l’équipe voit ce chiffre pendant les paris. Laisse vide s’il n’y a rien." {...champ('prevente')} />{suite}</>,
    date: () => <>{question('Le concert a lieu quand ?')}<Champ nom="Date du concert" type="date" {...ANNEES} aide="Facultatif." {...champ('date')} />{suite}</>,
    releve: () => (
      <>
        {question('Tu rentres le chiffre quand ?')}
        <Champ nom="Jour du résultat" required type="date" min={vente ? plusJours(vente, 1) : ANNEES.min} max={ANNEES.max} value={releveLibre ? f.releve : propose} onChange={(e) => { poser({ releve: e.target.value }); setReleveLibre(true); }} />
        {releveLibre && propose && <button type="button" className="lien" onClick={() => setReleveLibre(false)}>Remettre {jour(propose)}</button>}
        {suite}
      </>
    ),
    fiche: () => (
      <>
        <div className="lignes">
          <Ligne nom="Artiste" valeur={f.artiste} ouvrir={() => pas.corriger('artiste')} />
          <Ligne nom="Salle" valeur={lieu(f)} ouvrir={() => pas.corriger('salle')} />
          <Ligne nom="Jauge" valeur={f.jauge && pluriel(Number(f.jauge), 'place')} ouvrir={() => pas.corriger('places')} />
          <div className="frise">
            {!c && <div className="ligne"><span><small>Début des paris</small><strong>Dès que tu ouvres les paris</strong></span></div>}
            <Ligne nom="Fin des paris, à la mise en vente" valeur={cloture && moment(cloture)} ouvrir={() => pas.corriger('vente')} />
            <Ligne nom="Tu rentres le nombre de billets vendus" valeur={releve && jour(releve)} ouvrir={() => pas.corriger('releve')} />
          </div>
          {f.prevente !== '' && <Ligne nom="Déjà vendus en prévente" valeur={pluriel(Number(f.prevente), 'billet')} ouvrir={() => pas.corriger('prevente')} />}
          {credible(f.date) && <Ligne nom="Date du concert" valeur={jour(f.date)} ouvrir={() => pas.corriger('date')} />}
        </div>
        {c?.etat === 'ferme' && cloture > new Date() && <p className="doute"><strong>Les paris vont rouvrir, et toute l’équipe le verra. Fais-le seulement si la vente n’a pas commencé.</strong></p>}
        <label className="bascule"><input type="checkbox" role="switch" checked={f.gros} onChange={(e) => { vibrer(); poser({ gros: e.target.checked }); setReleveLibre(false); }} /><i /><span><strong>Ça peut partir très vite</strong><small>Pour les gros concerts : tu rentres le chiffre dès le lendemain, et l’équipe peut parier « complet ».</small></span></label>
        {(f.prevente === '' || !credible(f.date)) && (
          <div className="boutons">
            {f.prevente === '' && <button type="button" className="bouton" onClick={() => pas.corriger('prevente')}><Icone nom="plus" />Prévente</button>}
            {!credible(f.date) && <button type="button" className="bouton" onClick={() => pas.corriger('date')}><Icone nom="plus" />Date du concert</button>}
          </div>
        )}
        {c && <Annuler c={c} recharger={recharger} quitter={pas.quitter} />}
        <div className="valider"><Erreur>{envoi.erreur}</Erreur><button className="gros-bouton" disabled={envoi.envoi}>{c ? 'Enregistrer' : 'Ouvrir les paris'}</button></div>
      </>
    ),
  };

  const apercu = {
    id: 0, artiste: f.artiste || 'Artiste', salle: f.salle || 'Salle', ville: f.ville, jauge: Number(f.jauge) || 0, parieurs: [], etat: 'ouvert', monPari: null,
    cloture: cloture ?? new Date(Date.now() + 6048e5), palette: c ? c.palette : Math.max(0, ...concerts.map((x) => x.id)) % 4,
  };
  const numero = pas.retour == null && NUMERO[etape];
  return (
    <main className="edition">
      <Haut titre={c ? 'Modifier' : etape === 'fiche' ? 'Tout est bon ?' : 'Nouveau concert'} sous={numero ? `Étape ${numero} sur 3` : etape !== 'fiche' && f.artiste} retour={pas.n > 0 && (() => history.back())} />
      <div className="modele" aria-hidden="true"><Affiche c={apercu} seule /></div>
      <form className="formulaire" onSubmit={valider}>
        {numero && <div className="etapes" aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} className={i <= numero ? 'faite' : ''} />)}</div>}
        <div key={etape} className="etape">{ecrans[etape]()}</div>
      </form>
    </main>
  );
}

const Ligne = ({ nom, valeur, ouvrir }) => (
  <button type="button" className="ligne" onClick={ouvrir}><span><small>{nom}</small><strong>{valeur || 'À compléter'}</strong></span><em>Modifier</em></button>
);

// Un seul champ : il cherche dans les salles déjà utilisées et, si elle n'y est pas, propose de l'ajouter.
function Salles({ concerts, actuelle, prendre, ajouter }) {
  const [mot, setMot] = useState('');
  const cle = (s) => `${simple(s.salle)}|${simple(s.ville || '')}`;
  const connues = [];
  for (const x of concerts.toReversed()) if (!connues.some((s) => cle(s) === cle(x))) connues.push(x); // les dernières d'abord
  const vues = mot.trim() ? connues.filter((s) => simple(lieu(s)).includes(simple(mot))) : connues.slice(0, 6);
  const pareilles = connues.filter((s) => simple(s.salle) === simple(mot));
  const entree = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!mot.trim()) return;
    if (pareilles.length === 1) prendre(pareilles[0]);
    else if (!vues.length) ajouter(mot.trim());
    else e.target.blur(); // plusieurs possibles : le clavier se range et laisse voir la liste
  };
  return (
    <>
      <Champ nom={connues.length ? 'Cherche ou ajoute une salle' : 'Nom de la salle'} autoFocus={!connues.length} maxLength={80} autoComplete="off" enterKeyHint="search" value={mot} onChange={(e) => setMot(e.target.value)} onKeyDown={entree} />
      <ul className="salles">
        {vues.map((s) => (
          <li key={cle(s)}><button type="button" aria-current={cle(s) === cle(actuelle) || undefined} onClick={() => prendre(s)}><span><strong>{s.salle}</strong>{s.ville && <small>{s.ville}</small>}</span><b>{pluriel(s.jauge, 'place')}</b></button></li>
        ))}
        {mot.trim() && <li><button type="button" className="neuve" onClick={() => ajouter(mot.trim())}><Icone nom="plus" /><span><strong>{mot.trim()}</strong><small>Nouvelle salle</small></span></button></li>}
      </ul>
    </>
  );
}

// Les jours où l'équipe peut parier se colorent, d'aujourd'hui à la mise en vente.
// Quatre semaines à partir d'aujourd'hui plutôt qu'un mois : le 28, un mois n'aurait presque plus de jours à proposer.
const lundi = (d) => plusJours(d, -((new Date(`${d}T12:00Z`).getUTCDay() + 6) % 7));
function Calendrier({ valeur, min, choisir }) {
  const plancher = min && lundi(min);
  const [debut, setDebut] = useState(() => {
    const l = lundi(valeur || jourParis());
    return plancher && l < plusJours(plancher, 28) ? plancher : l;
  });
  const grille = useRef(null);
  const jours = Array.from({ length: 28 }, (_, i) => plusJours(debut, i));
  const cible = jours.includes(valeur) ? valeur : jours.find((d) => d >= min);
  const fleches = (e) => {
    const saut = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!saut) return;
    e.preventDefault();
    grille.current.querySelector(`[data-jour="${plusJours(e.target.dataset.jour, saut)}"]:not(:disabled)`)?.focus();
  };
  return (
    <div className="calendrier" role="group" aria-label="Jour de la mise en vente">
      <header>
        <button type="button" aria-label="Semaines précédentes" disabled={!!plancher && debut <= plancher} onClick={() => setDebut(plusJours(debut, -28))}><Icone nom="retour" /></button>
        <strong aria-live="polite">{jourMois(jours[0])} au {jourMois(jours[27])}</strong>
        <button type="button" aria-label="Semaines suivantes" onClick={() => setDebut(plusJours(debut, 28))}><Icone nom="suite" /></button>
      </header>
      <div className="grille" ref={grille} onKeyDown={fleches}>
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x, i) => <span key={i} aria-hidden="true">{x}</span>)}
        {jours.map((d) => (
          <button key={d} type="button" data-jour={d} tabIndex={d === cible ? 0 : -1} disabled={d < min} aria-label={d === jourParis() ? `aujourd’hui, ${jour(d)}` : jour(d)} aria-pressed={d === valeur} className={`${d === jourParis() ? 'auj' : ''} ${d >= jourParis() && d < valeur ? 'pari' : ''}`} onClick={() => choisir(d)}>{Number(d.slice(8))}</button>
        ))}
      </div>
    </div>
  );
}
const jourMois = (d) => jourCourt(d).replace(/^\S+\s/, '');

function Heure({ valeur, choisir }) {
  const [autre, setAutre] = useState(!HEURES.includes(valeur));
  return (
    <div className="heure">
      <Puces nom="À quelle heure ?" choix={[...HEURES.map((h) => [h, `${h.slice(0, 2)} h`]), ['autre', 'Autre']]} valeur={autre ? 'autre' : valeur} choisir={(h) => { setAutre(h === 'autre'); if (h !== 'autre') choisir(h); }} />
      {autre && <Champ nom="Heure de mise en vente" type="time" required value={valeur} onChange={(e) => choisir(e.target.value)} />}
    </div>
  );
}

export function Annuler({ c, recharger, quitter, mot = 'Annuler ce pari' }) {
  const [sur, setSur] = useState(false);
  const { envoi, erreur, lancer } = useEnvoi(async () => { await api(`concerts/${c.id}/annuler`, {}); await recharger(); quitter('/billetterie'); });
  if (!sur) return <button type="button" className="lien" onClick={() => setSur(true)}>{mot}</button>;
  return (
    <div>
      <p><strong>Le concert sera retiré du jeu et personne n’aura de points. On ne peut pas revenir en arrière.</strong></p>
      <Erreur>{erreur}</Erreur>
      <button type="button" className="bouton" disabled={envoi} onClick={lancer}>{c.etat === 'revele' ? 'Oui, retirer le concert' : 'Oui, annuler le pari'}</button>
    </div>
  );
}
