import { useState } from 'react';
import { Champ, Erreur, useEnvoi } from '../commun.jsx';
import { api } from '../outils.js';

export function Connexion({ entrer }) {
  const [email, setEmail] = useState('');
  const [etape, setEtape] = useState(null); // null, puis { mail } : le code est-il parti par mail ?
  const [code, setCode] = useState('');
  const demande = useEnvoi(async () => { setEtape(await api('connexion', { email })); setCode(''); });
  const essai = useEnvoi(async (c) => { await api('code', { email, code: c }); await entrer(); });

  const taper = (e) => {
    const c = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(c);
    if (c.length === 6) essai.lancer(c);
  };

  return (
    <main className="seuil">
      <h1 className="logo">Pile<br />Poil</h1>
      {!etape ? (
        <form onSubmit={(e) => { e.preventDefault(); demande.lancer(); }}>
          <p>Combien de billets vendus ? Le plus proche gagne.</p>
          <Champ nom="Ton mail du boulot" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          <Erreur>{demande.erreur}</Erreur>
          <button className="gros-bouton" disabled={demande.envoi}>Recevoir mon code</button>
        </form>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); essai.lancer(code); }}>
          <p>{etape.mail ? `Si ${email} est sur la liste, un code à 6 chiffres vient d’y arriver.` : 'Demande ton code à 6 chiffres à la billetterie.'}</p>
          <Champ nom="Ton code" className="code" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={taper} />
          <Erreur>{essai.erreur}</Erreur>
          <button className="gros-bouton" disabled={essai.envoi || code.length < 6}>Entrer</button>
          <button type="button" className="lien" onClick={() => setEtape(null)}>{etape.mail ? 'Rien reçu, ou mauvaise adresse ?' : 'Changer d’adresse'}</button>
        </form>
      )}
    </main>
  );
}

export function Profil({ moi, recharger, fini }) {
  const [pseudo, setPseudo] = useState(moi.pseudo || '');
  const envoi = useEnvoi(async () => { await api('profil', { pseudo }); await recharger(); fini?.(); });
  const sortie = useEnvoi(async () => { await api('sortie', {}); await recharger(); });
  return (
    <main className="page">
      <h1>{moi.pseudo ? 'Ton pseudo' : 'On t’appelle comment ?'}</h1>
      <form className="formulaire" onSubmit={(e) => { e.preventDefault(); envoi.lancer(); }}>
        <Champ nom="Pseudo" required maxLength={20} autoComplete="nickname" autoFocus={!moi.pseudo} value={pseudo} onChange={(e) => setPseudo(e.target.value)} aide="C’est ce que les autres verront au classement." />
        <Erreur>{envoi.erreur || sortie.erreur}</Erreur>
        <button className="gros-bouton" disabled={envoi.envoi}>C’est moi</button>
        {moi.pseudo && <button type="button" className="lien" onClick={sortie.lancer}>Me déconnecter</button>}
      </form>
    </main>
  );
}
