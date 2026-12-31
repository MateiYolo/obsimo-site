import { useEffect, useRef, useState } from 'react';
import { Tete } from './Tete.jsx';
import { adresse, aller, calme, copier, nb, partager, useRebours, vibrer } from './outils.js';

export function Lien({ vers, ...props }) {
  const suivre = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    vibrer();
    aller(vers);
  };
  return <a href={adresse(vers)} onClick={suivre} {...props} />;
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
      vibrer([20, 60, 20]);
      setEtat({ envoi: false, erreur: e.message });
    }
  };
  return { ...etat, lancer };
}

export const Erreur = ({ children }) => (children ? <p className="erreur" role="alert">{children}</p> : null);

export function Champ({ nom, aide, ...props }) {
  return <label className="champ"><span>{nom}</span><input {...props} />{aide && <small>{aide}</small>}</label>;
}

export const CopierLien = ({ lien, children = 'Copier le lien', className = 'bouton' }) => (
  <button type="button" className={className} onClick={() => copier(lien)}><Icone nom="copier" />{children}</button>
);
export const Partager = ({ texte, children, className = 'bouton' }) => (
  <button type="button" className={className} onClick={() => partager(texte)}><Icone nom="envoyer" />{children}</button>
);

/* ---------- L'affiche ---------- */

// Le soleil porte le chiffre important de chaque écran.
export const Soleil = ({ children, className = '', ...props }) => (
  <div className={`soleil ${className}`} {...props}><div>{children}</div></div>
);

// Un titre d'affiche : le mot le plus long remplit la largeur du conteneur.
export function Titre({ children, balise: Balise = 'h2', className = '' }) {
  const lettres = Math.max(4, ...String(children).split(/[\s-]+/).map((m) => m.length));
  return <Balise className={`titre ${className}`} style={{ '--l': lettres }}>{children}</Balise>;
}

// Un chiffre (ou un mot) en grand : il rétrécit quand il est long, pour rester dans son soleil ou son enveloppe.
export function EnGrand({ n, mot, children }) {
  return <strong className="grand" style={{ '--c': mot ? mot.length * 0.86 : String(n).length + (n > 999 ? 0.3 : 0) }}>{children ?? mot ?? nb(n)}</strong>;
}

export function Rebours({ d }) {
  const reste = useRebours(d);
  return <time dateTime={d} style={{ '--c': reste.length }}>{reste}</time>;
}

// Un nombre qui grimpe jusqu'à sa valeur, une seule fois, quand il arrive à l'écran.
export function Grimpe({ n, duree = 900, delai = 0 }) {
  const [v, setV] = useState(() => (calme() ? n : 0));
  const el = useRef(null);
  useEffect(() => {
    if (calme()) return setV(n);
    let image, debut;
    const pas = (t) => {
      debut ??= t + delai;
      const x = Math.min(1, Math.max(0, (t - debut) / duree));
      setV(Math.round(n * (1 - (1 - x) ** 4)));
      if (x < 1) image = requestAnimationFrame(pas);
    };
    const vue = new IntersectionObserver(([e]) => { if (e.isIntersecting) { vue.disconnect(); image = requestAnimationFrame(pas); } });
    vue.observe(el.current);
    return () => { vue.disconnect(); cancelAnimationFrame(image); };
  }, [n, duree, delai]);
  // la vraie valeur pour les lecteurs d'écran, le compteur pour les yeux
  return <span ref={el}><span aria-hidden="true">{nb(v)}</span><span className="invisible">{nb(n)}</span></span>;
}

// Le public d'une affiche : ceux qui ont déjà parié dépassent du bas.
export function Foule({ joueurs, palette, max = 8 }) {
  const vus = joueurs.slice(0, max);
  return (
    <div className="foule" aria-hidden="true" style={{ '--n': vus.length }}>
      {vus.map((j, i) => <Tete key={j.id} monstre={j.monstre} palette={palette} fond="colle" style={{ '--i': i }} />)}
    </div>
  );
}

// Le pari secret. Rien ne s'affiche tant qu'on n'appuie pas dessus.
export function Enveloppe({ children, sceau, palette, petite }) {
  const [ouverte, setOuverte] = useState(false);
  if (petite) return <span className="enveloppe petite" aria-hidden="true"><i className="dos" /><i className="poche" /><i className="rabat" /></span>;
  const ouvrir = () => { if (!ouverte) vibrer(12); setOuverte(true); };
  const fermer = () => setOuverte(false);
  return (
    <button
      type="button" className={`enveloppe ${ouverte ? 'ouverte' : ''}`} aria-label={ouverte ? 'Cacher mon pari' : 'Revoir mon pari'} aria-pressed={ouverte}
      onPointerDown={ouvrir} onPointerUp={fermer} onPointerLeave={fermer} onPointerCancel={fermer} onBlur={fermer} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ([' ', 'Enter'].includes(e.key) && !e.repeat) { e.preventDefault(); if (ouverte) fermer(); else ouvrir(); } }}
    >
      <i className="dos" /><span className="papier" aria-hidden={!ouverte}>{children}</span><i className="poche" /><i className="rabat" />
      {sceau && <span className="sceau"><Tete monstre={sceau} palette={palette} fond="colle" /></span>}
    </button>
  );
}

/* ---------- Divers ---------- */

export function Bulle() {
  const [texte, setTexte] = useState(null);
  useEffect(() => {
    let t;
    const dire = (e) => { clearTimeout(t); setTexte({ mot: e.detail, n: Date.now() }); t = setTimeout(() => setTexte(null), 2800); };
    addEventListener('pp-dire', dire);
    return () => { clearTimeout(t); removeEventListener('pp-dire', dire); };
  }, []);
  return <div className="bulle" role="status">{texte && <span key={texte.n}>{texte.mot}</span>}</div>;
}

const TRACES = {
  concerts: <><path d="M4 3.5h16v17H4z" /><circle cx="12" cy="10" r="3.6" fill="currentColor" /><path d="M7.5 17h9" /></>,
  classement: <path d="M3 20.5v-7h6v7M9 20.5v-16h6v16M15 20.5V10h6v10.5M2 20.5h20" />,
  billetterie: <><path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z" /><path d="M14.5 6v12" strokeDasharray="2.2 2.2" /></>,
  retour: <path d="M20 12H5M11.5 5 4.5 12l7 7" />,
  suite: <path d="M4 12h15M12.5 5l7 7-7 7" />,
  copier: <path d="M8 8h12.5v12.5H8zM16 8V3.5H3.5V16H8" />,
  envoyer: <path d="M12 15.5V3.5M7 8l5-5 5 5M4.5 13v7.5h15V13" />,
  de: <><path d="M4 4h16v16H4z" /><g fill="currentColor" stroke="none"><circle cx="8.5" cy="8.5" r="1.6" /><circle cx="15.5" cy="15.5" r="1.6" /><circle cx="15.5" cy="8.5" r="1.6" /><circle cx="8.5" cy="15.5" r="1.6" /></g></>,
  feu: <path d="M12 2.5c1 4.5 6 6 6 11.5a6 6 0 0 1-12 0c0-2.5 1.5-3.5 2-5.5 1.5.8 2 2 2 3.2 1.8-2 2.5-5 2-9.2Z" fill="currentColor" />,
  plus: <path d="M12 4v16M4 12h16" />,
};
export const Icone = ({ nom }) => <svg className="icone" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.3">{TRACES[nom]}</svg>;
