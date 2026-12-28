// Sculpte les monstres une fois pour toutes, pour que le téléphone n'ait plus qu'à télécharger leurs moules.
// À relancer après toute retouche de anatomie.js ou pate.js : node pile-poil/src/salle/outils/cuire-moules.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { anatomie, TYPES } from '../anatomie.js';
import { hasard } from '../hasard.js';
import { sculpt, weigh } from '../pate.js';
import { encoder } from '../moules.js';

const PI = Math.PI,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function poils(g, s) {
  const P = g.attributes.position,
    N = g.attributes.normal,
    I = g.attributes.skinIndex,
    W = g.attributes.skinWeight,
    r = hasard(7),
    pts = [],
    out = [],
    min = 0.105;
  const order = [...Array(P.count).keys()].map((i) => [r(), i]).sort((a, b) => a[0] - b[0]);
  for (const [, i] of order) {
    const p = V().fromBufferAttribute(P, i),
      F = s.face;
    if (p.y < 0.3 || Math.abs(p.x) > 1.72) continue;
    if (p.z > 0.15 && ((p.x - F.x) / (F.rx + 0.04)) ** 2 + ((p.y - F.y) / (F.ry + 0.02)) ** 2 < 1) continue;
    if (pts.some((q) => q.distanceToSquared(p) < min * min)) continue;
    pts.push(p);
    const n = V().fromBufferAttribute(N, i),
      L = 0.3 * (0.75 + r() * 0.5) * (Math.abs(p.x) > 1.1 ? 0.75 : 1),
      d1 = n
        .clone()
        .multiplyScalar(0.75)
        .add(V((r() - 0.5) * 0.5, -0.55 - r() * 0.3, 0))
        .normalize(),
      d2 = d1
        .clone()
        .add(V((r() - 0.5) * 0.3, -0.75, 0.05))
        .normalize(),
      side = V().crossVectors(n, d1).normalize(),
      up = V().crossVectors(side, d1).normalize(),
      w = 0.072,
      K = 5;
    const rings = [
        [p.clone().addScaledVector(n, -0.05), 1, 0],
        [p.clone().addScaledVector(d1, L * 0.5), 0.78, 0.35],
        [
          p
            .clone()
            .addScaledVector(d1, L * 0.5)
            .addScaledVector(d2, L * 0.6),
          0.02,
          1,
        ],
      ],
      po = [],
      no = [],
      tp = [],
      si = [],
      sw = [],
      id = [];
    rings.forEach(([c, k, t], j) => {
      for (let q = 0; q < K; q++) {
        const a = (q / K) * 2 * PI,
          o = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        const v = c.clone().addScaledVector(o, w * k),
          nn = o.clone().multiplyScalar(0.45).add(n).normalize();
        po.push(v.x, v.y, v.z);
        no.push(nn.x, nn.y, nn.z);
        tp.push(t);
        for (let e = 0; e < 4; e++) {
          si.push(I.getComponent(i, e));
          sw.push(W.getComponent(i, e));
        }
        if (j < 2) {
          const A = j * K + q,
            B = j * K + ((q + 1) % K);
          id.push(A, A + K, B, B, A + K, B + K);
        }
      }
    });
    const h = new THREE.BufferGeometry();
    h.setAttribute('position', new THREE.Float32BufferAttribute(po, 3));
    h.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3));
    h.setAttribute('aTip', new THREE.Float32BufferAttribute(tp, 1));
    h.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    h.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    h.setIndex(id);
    out.push(h);
  }
  return mergeGeometries(out);
}

function sculpter(type) {
  const a = anatomie(type),
    peau = weigh(sculpt(a.parts, 0.064), a.parts, a.s.L);
  return { peau, poils: a.s.fur ? poils(peau, a.s) : null };
}

const dossier = new URL('../moules/', import.meta.url);
for (let t = 0; t < TYPES.length; t++) {
  const m = sculpter(t);
  const buf = encoder(m);
  fs.writeFileSync(new URL(`monstre-${t}.bin`, dossier), Buffer.from(buf));
  console.log(
    TYPES[t],
    m.peau.attributes.position.count,
    'points,',
    Math.round(buf.byteLength / 1024),
    'Ko',
  );
}
