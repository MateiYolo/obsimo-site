import { useState } from 'react';
import { Champ, Erreur, Soleil, useEnvoi } from '../commun.jsx';
import { INVITATION, api } from '../outils.js';

export function Connexion({ entrer }) {
  const [email, setEmail] = useState('');
  const [etape, setEtape] = useState(null); // null, puis { mail, invitation } : code envoyé par mail ? lien d'invitation encore bon ?
  const [code, setCode] = useState('');
  const demande = useEnvoi(async () => { setEtape(await api('connexion', { email, invitation: INVITATION })); setCode(''); });
  const essai = useEnvoi(async (c) => {
    try { await api('code', { email, code: c }); } catch (e) { setCode(''); throw e; }
    await entrer();
  });
  const taper = (e) => {
    const c = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(c);
    if (c.length === 6) essai.lancer(c);
  };

  return (
    <main className="seuil">
      <div className="devanture">
        <Soleil><h1>Pile<br />Poil</h1></Soleil>
      </div>
      {!etape ? (
        <form key="mail" onSubmit={(e) => { e.preventDefault(); demande.lancer(); }}>
          <p className="accroche">Combien de billets vendus&nbsp;? Le plus proche gagne.</p>
          {INVITATION && <p>Mets ton mail pour t’inscrire. Tu recevras un code pour entrer.</p>}
          <Champ nom="Ton mail du boulot" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Erreur>{demande.erreur}</Erreur>
          <button className="gros-bouton" disabled={demande.envoi}>{demande.envoi ? 'Un instant…' : 'Recevoir mon code'}</button>
        </form>
      ) : (
        <form key="code" onSubmit={(e) => { e.preventDefault(); essai.lancer(code); }}>
          <p className="accroche">{etape.mail ? 'Regarde tes mails' : 'Demande ton code'}</p>
          <p>{!etape.mail ? 'Demande un code à 6 chiffres à la personne qui gère la billetterie.' : etape.invitation ? `Un code à 6 chiffres part à l’instant vers ${email}.` : `Si ${email} est inscrit au jeu, un code à 6 chiffres part à l’instant.`}</p>
          <label className={`cases ${essai.erreur ? 'non' : ''}`}>
            <span className="invisible">Ton code à 6 chiffres</span>
            <input inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={taper} disabled={essai.envoi} />
            {Array.from({ length: 6 }, (_, i) => <i key={i} className={i === code.length ? 'ici' : ''}>{code[i] && <b>{code[i]}</b>}</i>)}
          </label>
          <Erreur>{essai.erreur}</Erreur>
          {etape.mail && (etape.invitation
            ? <p>Rien reçu au bout d’une minute ? Regarde dans tes spams, ou vérifie l’adresse.</p>
            : <p><strong>Rien reçu au bout d’une minute ?</strong> Cette adresse n’est sans doute pas inscrite. {etape.invitation === false ? 'Et ton lien d’inscription ne marche plus : demande le nouveau' : 'Pour t’inscrire, demande le lien d’inscription'} à la personne qui gère la billetterie.</p>)}
          <button type="button" className="lien" onClick={() => setEtape(null)}>Changer d’adresse</button>
        </form>
      )}
    </main>
  );
}
