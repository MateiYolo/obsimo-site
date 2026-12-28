// /pile-poil/demo : le pari et la révélation avec des données inventées, sans serveur.
import { useMemo, useState } from 'react';
import { Monte } from './Monte.jsx';
import { encres } from './palettes.js';
import { demo, joueurs } from './salle/demo.js';
import { ouvrirPari, ouvrirRevelation } from './salle/index.js';

const CAS = { Club: { jauge: 180, vendus: 34 }, Salle: { jauge: 900, vendus: 420 }, Zénith: { jauge: 6000, vendus: 4200, gros: true }, Complet: { jauge: 6000, gros: true, complet: true } };

export function Demo() {
  const [cas, setCas] = useState('Salle');
  const [palette, setPalette] = useState(0);
  const [valeur, setValeur] = useState(null);
  const [show, setShow] = useState(false);
  const donnees = useMemo(() => demo({ ...CAS[cas], palette }), [cas, palette]);
  const attendre = (pari) => new Promise((ok) => setTimeout(ok, 600)).then(() => setValeur(pari));

  if (show) return <div style={encres(palette)}><Monte ouvrir={ouvrirRevelation} donnees={donnees.revelation} rappels={{ surFin: () => setShow(false) }} /></div>;
  return (
    <div style={encres(palette)}>
      <nav className="demo">
        {Object.keys(CAS).map((c) => <button key={c} aria-pressed={c === cas} onClick={() => { setCas(c); setValeur(null); }}>{c}</button>)}
        <button onClick={() => setPalette((palette + 1) % 4)}>Palette</button>
        <button onClick={() => setShow(true)}>Révélation</button>
      </nav>
      <Monte key={cas + palette} ouvrir={ouvrirPari} donnees={{ concert: donnees.concert, moi: joueurs[0], valeur }} rappels={{ surChange() {}, surValider: attendre }} />
    </div>
  );
}
