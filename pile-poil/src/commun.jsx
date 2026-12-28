import { useState } from 'react';
import { aller } from './outils.js';

export function Lien({ vers, ...props }) {
  const suivre = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    aller(vers);
  };
  return <a href={`/pile-poil${vers}`} onClick={suivre} {...props} />;
}

// Un formulaire qui attend le serveur : bouton bloqué pendant l'envoi, erreur affichée sous les champs.
export function useEnvoi(action) {
  const [etat, setEtat] = useState({ envoi: false, erreur: '' });
  const lancer = async (...a) => {
    if (etat.envoi) return;
    setEtat({ envoi: true, erreur: '' });
    try {
      await action(...a);
      setEtat({ envoi: false, erreur: '' });
    } catch (e) {
      setEtat({ envoi: false, erreur: e.message });
    }
  };
  return { ...etat, lancer };
}

export const Erreur = ({ children }) => <p className="erreur" role="alert">{children}</p>;

export function Champ({ nom, aide, ...props }) {
  return <label className="champ"><span>{nom}</span><input {...props} />{aide && <small>{aide}</small>}</label>;
}

export function Partager({ texte, children }) {
  const envoyer = async () => {
    if (navigator.share) return navigator.share({ text: texte }).catch(() => {});
    open(`https://wa.me/?text=${encodeURIComponent(texte)}`, '_blank', 'noopener');
  };
  return <button className="bouton" onClick={envoyer}>{children}</button>;
}
