// Les moules des monstres : géométries sculptées d'avance (outils/cuire-moules.mjs), rangées en binaire compact.
import * as THREE from 'three';
import { anatomie } from './anatomie.js';

const FICHIERS = [
  new URL('./moules/monstre-0.bin', import.meta.url),
  new URL('./moules/monstre-1.bin', import.meta.url),
  new URL('./moules/monstre-2.bin', import.meta.url),
  new URL('./moules/monstre-3.bin', import.meta.url),
  new URL('./moules/monstre-4.bin', import.meta.url),
  new URL('./moules/monstre-5.bin', import.meta.url),
  new URL('./moules/monstre-6.bin', import.meta.url),
  new URL('./moules/monstre-7.bin', import.meta.url),
  new URL('./moules/monstre-8.bin', import.meta.url),
  new URL('./moules/monstre-9.bin', import.meta.url),
  new URL('./moules/monstre-10.bin', import.meta.url),
  new URL('./moules/monstre-11.bin', import.meta.url),
  new URL('./moules/monstre-12.bin', import.meta.url),
  new URL('./moules/monstre-13.bin', import.meta.url),
  new URL('./moules/monstre-14.bin', import.meta.url),
  new URL('./moules/monstre-15.bin', import.meta.url),
];

// Précision de rangement : positions au 1/8000e, normales sur un octet, poids sur 16 bits.
const FORMATS = {
  position: [Int16Array, 8000, Float32Array],
  normal: [Int8Array, 127, Float32Array],
  skinIndex: [Uint8Array, 1, Uint16Array],
  skinWeight: [Uint16Array, 65535, Float32Array],
  aTip: [Uint8Array, 255, Float32Array],
  index: [Uint16Array, 1, Uint16Array],
};
const pair = (n) => n + ((4 - (n % 4)) % 4);

export function encoder(geometries) {
  const plan = {},
    blocs = [];
  let taille = 0;
  const ranger = (nom, attr) => {
    const [Type, k] = FORMATS[nom],
      bloc = Type.from(attr.array, (v) => Math.round(v * k));
    blocs.push([taille, bloc]);
    const fiche = [nom, attr.itemSize, taille, bloc.length];
    taille = pair(taille + bloc.byteLength);
    return fiche;
  };
  for (const [nom, g] of Object.entries(geometries)) {
    if (!g) continue;
    plan[nom] = [...Object.entries(g.attributes), ['index', g.index]].filter(([n]) => FORMATS[n]).map(([n, a]) => ranger(n, a));
  }
  let texte = JSON.stringify(plan);
  texte = texte.padEnd(pair(texte.length));
  const buf = new ArrayBuffer(4 + texte.length + taille);
  new DataView(buf).setUint32(0, texte.length, true);
  new Uint8Array(buf, 4).set(new TextEncoder().encode(texte));
  for (const [ou, bloc] of blocs) new Uint8Array(buf, 4 + texte.length + ou).set(new Uint8Array(bloc.buffer));
  return buf;
}

export function decoder(buf) {
  const n = new DataView(buf).getUint32(0, true),
    plan = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))),
    out = {};
  for (const nom in plan) {
    const g = (out[nom] = new THREE.BufferGeometry());
    for (const [attr, pas, ou, long] of plan[nom]) {
      const [Type, k, Final] = FORMATS[attr],
        a = new THREE.BufferAttribute(
          Final.from(new Type(buf, 4 + n + ou, long), (v) => v / k),
          pas,
        );
      if (attr === 'index') g.setIndex(a);
      else g.setAttribute(attr, a);
    }
  }
  return out;
}

const charge = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Moule introuvable : ${url} (${r.status})`);
  return decoder(await r.arrayBuffer());
};

const moules = new Map(),
  attente = new Map();

export function inscrireMoule(type, { peau, poils }) {
  moules.set(type, { ...anatomie(type), g: peau, fur: poils });
}
export const moule = (type) => moules.get(type);

// Charge les modèles demandés, une seule fois chacun.
export function chargerMonstres(types) {
  return Promise.all(
    [...new Set(types)].map((t) => {
      if (!attente.has(t)) {
        const p = charge(FICHIERS[t]).then((m) => inscrireMoule(t, m));
        p.catch(() => attente.delete(t));
        attente.set(t, p);
      }
      return attente.get(t);
    }),
  );
}
