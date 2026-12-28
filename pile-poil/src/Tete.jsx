// Les monstres hors de la salle 3D : une tête par joueur dans les listes, un monstre vivant là où il compte.
// Le rendu vient de src/salle ; en attendant, ou sans WebGL, on garde un monstre dessiné.
import { useEffect, useRef, useState } from 'react';
import { PALETTES } from './palettes.js';
import { ouvrirMonstre, portraits } from './salle/index.js';

const urls = new Map(); // clé du monstre → adresse de son portrait, ou promesse
const lots = {};

function portrait(monstre, palette, taille) {
  const groupe = `${palette}|${taille}`;
  const cle = `${groupe}|${['type', 'couleur', 'motif', 'yeux', 'bouche', 'pose', 'acc'].map((k) => monstre[k]).join()}`;
  if (!urls.has(cle)) {
    const demande = new Promise((ok) => {
      // toutes les têtes d'un écran partent en un seul lot
      if (!lots[groupe]) {
        lots[groupe] = [];
        setTimeout(async () => {
          const lot = lots[groupe];
          delete lots[groupe];
          const r = await portraits(lot.map((l) => l.monstre), { palette, taille }).catch(() => null);
          lot.forEach((l, i) => l.ok(r?.[i] ?? null));
        });
      }
      lots[groupe].push({ monstre, ok });
    }).then((url) => { urls.set(cle, url); return url; });
    urls.set(cle, demande);
  }
  return urls.get(cle);
}

// L'encre derrière chaque monstre, jamais celle de son corps ni de son motif : il se lit sur n'importe quel écran.
const FONDS = ['b', 'a', 'a', 'b', 'a', 'p'];

// `fond` : 'rond' (une pastille), 'colle' (détouré comme un autocollant, pour les foules) ou rien.
export function Tete({ monstre, palette = 0, taille = 72, nom = '', fond = 'rond', style, className = '', ...props }) {
  const pret = portrait(monstre, palette, taille);
  const [, setRecu] = useState(0);
  useEffect(() => {
    let actif = true;
    if (pret?.then) pret.then(() => actif && setRecu((n) => n + 1));
    return () => { actif = false; };
  }, [pret]);
  return (
    <span className={`tete ${fond} ${className}`} style={{ ...style, '--fond': PALETTES[palette][FONDS[monstre.couleur]] }} {...props}>
      {typeof pret === 'string' ? <img src={pret} alt={nom} draggable="false" /> : <Dessin monstre={monstre} palette={palette} nom={nom} />}
    </span>
  );
}

export function Vivant({ monstre, palette = 0, humeur = 'calme', className = '' }) {
  const el = useRef(null), module = useRef(null);
  const [pret, setPret] = useState(false);
  const depart = useRef({ monstre, palette, humeur });
  useEffect(() => {
    module.current = ouvrirMonstre(el.current, depart.current, { surPret: () => setPret(true) });
    return () => module.current?.detruire();
  }, []);
  useEffect(() => { module.current?.changer({ monstre, palette, humeur }); }, [monstre, palette, humeur]);
  return <div className={`vivant ${className}`}>{!pret && <Tete monstre={monstre} palette={palette} fond="" />}<div ref={el} /></div>;
}

// Un monstre vivant devant son soleil, qui change d'encre si le monstre a la même.
export const Vedette = ({ monstre, palette = 0, humeur }) => (
  <div className="soleil vedette" style={{ '--a': PALETTES[palette][FONDS[monstre.couleur]], '--b': PALETTES[palette][FONDS[monstre.couleur] === 'b' ? 'a' : 'b'] }}><div><Vivant monstre={monstre} palette={palette} humeur={humeur} /></div></div>
);

/* ---------- Le monstre dessiné ---------- */

const PAIRES = [['a', 'd'], ['b', 'd'], ['p', 'bg'], ['d', 'a'], ['bg', 'p'], ['b', 'a']];
const CORPS = [
  'M12 100V56l-6-9 11-2 0-14 11 5 6-15 11 9 11-13 7 14 13-8 1 14 13 1-7 10 6 8-7 6v38Z',
  'M16 100V52a34 34 0 0 1 68 0v48Z',
  'M14 100V50a36 38 0 0 1 72 0v50l-12-9-12 9-12-9-12 9-12-9Z',
  'M20 82a34 34 0 1 1 60 0l10 18H74l-8-9-7 9H41l-7-9-8 9H10Z',
  'M20 100V46C20 30 30 20 50 20s30 10 30 26v54Z',
  'M8 100V74a19 19 0 0 1 13-30 24 24 0 0 1 45-9 20 20 0 0 1 21 24 20 20 0 0 1 5 24v17Z',
  'M10 100V48c0-24 80-24 80 0v52Z',
];

function Dessin({ monstre: m, palette, nom }) {
  const encre = PALETTES[palette];
  const [corps, trait] = PAIRES[m.couleur].map((k) => encre[k]);
  const yeux = m.type === 1 ? [[50, 15]] : m.type === 4 ? [[31, 9], [50, 11], [69, 9]] : [[37, 11], [63, 11]];
  const bas = m.type === 6 ? 78 : 74;
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={nom} aria-hidden={!nom}>
      <path d={CORPS[m.type]} fill={corps} />
      {m.motif === 1 && <ellipse cx="50" cy="96" rx="22" ry="14" fill={trait} opacity=".35" />}
      {m.motif > 1 && [[24, 72], [76, 66], [70, 88]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill={trait} opacity=".45" />)}
      {yeux.map(([x, r]) => (
        <g key={x}>
          <circle cx={x} cy="52" r={r} fill={encre.p} stroke={encre.d} strokeWidth="2" />
          <circle cx={x + 1} cy="53" r={r * [0.45, 0.4, 0.4, 0.28, 0.72][m.yeux]} fill={encre.d} />
          {[1, 2].includes(m.yeux) && <path d={`M${x - r - 1} ${52 - (m.yeux === 2 && x < 50 ? r / 2 : 0)}a${r + 1} ${r + 1} 0 0 1 ${2 * r + 2} 0Z`} fill={corps} stroke={encre.d} strokeWidth="2" />}
        </g>
      ))}
      {[
        <path key="0" d={`M40 ${bas}q10 9 20 0`} fill="none" />, <path key="1" d={`M38 ${bas}h24`} fill="none" />,
        <path key="2" d={`M36 ${bas - 2}h28q-2 15-14 15T36 ${bas - 2}Z`} fill={encre.d} />, <ellipse key="3" cx="50" cy={bas + 3} rx="6" ry="7" fill={encre.d} />,
        <path key="4" d={`M38 ${bas + 2}q6-7 12 0t12 0`} fill="none" />,
      ].map((b, i) => i === m.bouche && <g key={i} stroke={corps === encre.d ? encre.p : encre.d} strokeWidth="3" strokeLinecap="round">{b}</g>)}
    </svg>
  );
}
