import { useState } from 'react';
import { Champ, Erreur, Foule, Soleil, useEnvoi } from '../commun.jsx';
import { api } from '../outils.js';

const COMITE = [[4, 1, 0], [0, 0, 1], [2, 2, 2], [6, 3, 0], [3, 5, 3], [1, 1, 4], [5, 2, 0]]
  .map(([type, couleur, yeux], id) => ({ id, monstre: { type, couleur, motif: 0, yeux, bouche: id % 5, pose: 0, acc: 0 } }));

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
        <Foule joueurs={COMITE} palette={0} />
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
          <p>{etape.mail ? `Si ${email} est sur la liste, un code à 6 chiffres vient d’y arriver.` : 'La billetterie peut te donner un code à 6 chiffres.'}</p>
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
