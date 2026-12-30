// Les monstres hors de la salle 3D : une tête par joueur dans les listes, un monstre vivant là où il compte.
// Le rendu vient de src/salle ; en attendant, ou sans WebGL, on garde un monstre dessiné.
import { useEffect, useRef, useState } from 'react';
import { garderPortrait, lirePortrait } from './album.js';
import { FONDS, PALETTES } from './palettes.js';
import { avancerRideau } from './rideau.js';
import { ouvrirMonstre, portraits } from './salle/index.js';

const urls = new Map(); // clé du monstre → adresse de son portrait, ou promesse

// Ce que l'écran de chargement attend : les portraits demandés et les monstres vivants pas encore à l'écran.
const enCours = new Set();
const attendre = (p) => { enCours.add(p); p.finally(() => enCours.delete(p)); return p; };
export async function monstresPrets() { while (enCours.size) await Promise.all(enCours); }

let aDessiner = 0, dessines = 0;
async function dessiner(cle, monstre, options) {
  const garde = await lirePortrait(cle);
  if (garde) return garde;
  aDessiner++;
  const url = await portraits([monstre], options).then((r) => r?.[0] ?? null, () => null);
  dessines++;
  avancerRideau(0.3 + (0.7 * dessines) / aDessiner, `On dessine les monstres : ${dessines} sur ${aDessiner}`);
  if (url) garderPortrait(cle, url);
  return url;
}

function portrait(monstre, palette, taille) {
  const cle = `${palette}|${taille}|${devicePixelRatio}|${['type', 'couleur', 'motif', 'yeux', 'bouche', 'pose', 'tete', 'visage', 'main'].map((k) => monstre[k]).join()}`;
  if (!urls.has(cle)) {
    // chaque tête s'affiche dès qu'elle est prête, sans attendre les autres
    const demande = attendre(dessiner(cle, monstre, { palette, taille }).then((url) => { urls.set(cle, url); return url; }));
    urls.set(cle, demande);
  }
  return urls.get(cle);
}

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
    let arrive;
    attendre(new Promise((ok) => { arrive = ok; }));
    module.current = ouvrirMonstre(el.current, depart.current, { surPret: () => { arrive(); setPret(true); }, surPanne: arrive });
    if (!module.current) arrive();
    return () => { arrive(); module.current?.detruire(); };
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
  'M32 100V84a30 30 0 0 1-8-46 34 26 0 0 1 52 0 30 30 0 0 1-8 46v16Z',
  'M22 88a32 26 0 0 1-9-32C-2 44 2 24 16 22l2 14 10-10c6 10 2 18-4 24 14-14 38-14 52 0-6-6-10-14-4-24l10 10 2-14c14 2 18 22 3 34a32 26 0 0 1-9 32l4 12H18Z',
  'M8 100c0-16 14-18 26-18-18-8-18-50 16-50s34 42 16 50c12 0 14-6 14-14 14 6 14 32 2 32Z',
  'M20 100V56c0-8 4-14 10-18L20 4c8-8 18 0 18 8l6 20h10L66 8c8-10 20-2 16 8L70 38c6 4 10 10 10 18v44Z',
  'M4 100 12 46l12-4a27 26 0 0 1 52 0l12 4 8 54h-7l-8-47-7-1a24 32 0 0 1-48 0l-7 1-8 47Z',
  'M14 26q0-6 6-6h60q6 0 6 6v74H14Z',
  'M50 8a44 46 0 0 1 24 85v7H26v-7A44 46 0 0 1 50 8Zm0 24a8 8 0 1 0 0 14 8 8 0 1 0 0-14Z',
  'M22 100V44H8C2 44 0 40 4 34 22 4 78 4 96 34c4 6 2 10-4 10H78v56Z',
  'M50 2l16 32 30 4q6 4 0 10L80 66l8 34H12l8-34L4 48q-6-6 0-10l30-4Z',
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
