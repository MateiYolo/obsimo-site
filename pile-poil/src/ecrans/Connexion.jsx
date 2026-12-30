import { useState } from 'react';
import { Champ, Erreur, Soleil, useEnvoi } from '../commun.jsx';
import { api } from '../outils.js';

export function Connexion({ entrer }) {
  const [email, setEmail] = useState('');
  const [etape, setEtape] = useState(null); // null, puis { mail } : le code est-il parti par mail ?
  const [code, setCode] = useState('');
  const demande = useEnvoi(async () => { setEtape(await api('connexion', { email })); setCode(''); });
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
          <Champ nom="Ton mail du boulot" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Erreur>{demande.erreur}</Erreur>
          <button className="gros-bouton" disabled={demande.envoi}>{demande.envoi ? 'Un instant…' : 'Recevoir mon code'}</button>
        </form>
      ) : (
        <form key="code" onSubmit={(e) => { e.preventDefault(); essai.lancer(code); }}>
          <p className="accroche">{etape.mail ? 'Regarde tes mails' : 'Demande ton code'}</p>
          <p>{etape.mail ? `Si ${email} est sur la liste de l’équipe, tu vas y recevoir un code à 6 chiffres.` : 'Demande un code à 6 chiffres à la personne qui gère la billetterie.'}</p>
          <label className={`cases ${essai.erreur ? 'non' : ''}`}>
            <span className="invisible">Ton code à 6 chiffres</span>
            <input inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={taper} disabled={essai.envoi} />
            {Array.from({ length: 6 }, (_, i) => <i key={i} className={i === code.length ? 'ici' : ''}>{code[i] && <b>{code[i]}</b>}</i>)}
          </label>
          <Erreur>{essai.erreur}</Erreur>
          <button type="button" className="lien" onClick={() => setEtape(null)}>{etape.mail ? 'Rien reçu, ou mauvaise adresse ?' : 'Changer d’adresse'}</button>
        </form>
      )}
    </main>
  );
}
