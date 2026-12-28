// Pâte à modeler : on décrit un corps par des volumes qui fondent les uns dans les autres,
// puis on en tire une seule peau continue, avec ses poids d'animation.
import * as THREE from 'three';
const smin = (a, b, k) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

// part : { c, r, k } ellipsoïde, ou boîte de demi-côtés r avec `coins`, ou anneau debout avec `trou` : [rayon, épaisseur]  |  { p: [[x,y,z]…], r: [r0, r1], k, chain } membre souple ; `spine` par défaut
function dist(P, x, y, z) {
  if (P.c) {
    const a = x - P.c[0],
      b = y - P.c[1],
      c = z - P.c[2];
    if (P.trou) return Math.hypot(Math.hypot(a, b) - P.trou[0], c) - P.trou[1];
    if (P.coins) {
      const q = [a, b, c].map((v, i) => Math.abs(v) - P.r[i] + P.coins);
      return Math.hypot(...q.map((v) => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - P.coins;
    }
    const [u, v, w] = P.r,
      k0 = Math.hypot(a / u, b / v, c / w),
      k1 = Math.hypot(a / (u * u), b / (v * v), c / (w * w));
    return k1 < 1e-6 ? -Math.min(u, v, w) : (k0 * (k0 - 1)) / k1;
  }
  let best = 9;
  const n = P.p.length - 1;
  for (let i = 0; i < n; i++) {
    const A = P.p[i],
      B = P.p[i + 1],
      dx = B[0] - A[0],
      dy = B[1] - A[1],
      dz = B[2] - A[2],
      t = Math.min(1, Math.max(0, ((x - A[0]) * dx + (y - A[1]) * dy + (z - A[2]) * dz) / (dx * dx + dy * dy + dz * dz))),
      u = (i + t) / n,
      r = P.r[0] + (P.r[1] - P.r[0]) * u,
      d = Math.hypot(x - A[0] - dx * t, y - A[1] - dy * t, z - A[2] - dz * t) - r;
    if (d < best) {
      best = d;
      P.u = u;
    }
  }
  return best;
}
export const field = (parts) => (x, y, z) => {
  let d = 9;
  for (const P of parts) d = smin(d, dist(P, x, y, z), P.k ?? 0.25);
  return d;
};

export function sculpt(parts, cell) {
  const f = field(parts),
    lo = [9, 9, 9],
    hi = [-9, -9, -9];
  for (const P of parts)
    for (const [q, r] of P.c ? [[P.c, P.r]] : P.p.map((q) => [q, [1, 1, 1].map(() => Math.max(...P.r))]))
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], q[i] - r[i] - 0.15);
        hi[i] = Math.max(hi[i], q[i] + r[i] + 0.15);
      }
  const B = 4,
    N = lo.map((l, i) => Math.ceil((hi[i] - l) / cell / B) * B + 1),
    [nx, ny, nz] = N,
    V = new Float32Array(nx * ny * nz).fill(1),
    id = (i, j, k) => i + nx * (j + ny * k),
    rad = B * cell * 0.87 + 0.12;
  for (let k = 0; k < nz - 1; k += B)
    for (let j = 0; j < ny - 1; j += B)
      for (let i = 0; i < nx - 1; i += B) {
        const c = f(lo[0] + (i + B / 2) * cell, lo[1] + (j + B / 2) * cell, lo[2] + (k + B / 2) * cell),
          far = Math.abs(c) > rad * 1.5;
        for (let c2 = 0; c2 <= B; c2++)
          for (let b = 0; b <= B; b++)
            for (let a = 0; a <= B; a++) {
              const q = id(i + a, j + b, k + c2);
              if (far) {
                if (V[q] === 1) V[q] = c > 0 ? 1.01 : -1;
              } else if (V[q] === 1 || V[q] === 1.01 || V[q] === -1 || !V[q])
                V[q] = f(lo[0] + (i + a) * cell, lo[1] + (j + b) * cell, lo[2] + (k + c2) * cell);
            }
      }
  // Surface nets
  const pos = [],
    idx = [],
    vid = new Int32Array(nx * ny * nz).fill(-1),
    E = [
      [0, 1],
      [0, 2],
      [0, 4],
      [1, 3],
      [1, 5],
      [2, 3],
      [2, 6],
      [3, 7],
      [4, 5],
      [4, 6],
      [5, 7],
      [6, 7],
    ],
    g = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let m = 0;
        for (let c = 0; c < 8; c++) {
          g[c] = V[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
          if (g[c] < 0) m |= 1 << c;
        }
        if (m === 0 || m === 255) continue;
        let x = 0,
          y = 0,
          z = 0,
          n = 0;
        for (const [a, b] of E)
          if (g[a] < 0 !== g[b] < 0) {
            const t = g[a] / (g[a] - g[b]);
            x += (a & 1) + ((b & 1) - (a & 1)) * t;
            y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
            z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
            n++;
          }
        vid[id(i, j, k)] = pos.length / 3;
        pos.push(lo[0] + (i + x / n) * cell, lo[1] + (j + y / n) * cell, lo[2] + (k + z / n) * cell);
      }
  const quad = (a, b, c, d, s) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    s ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s = V[id(i, j, k)] < 0;
        if (s !== V[id(i + 1, j, k)] < 0)
          quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], s);
        if (s !== V[id(i, j + 1, k)] < 0)
          quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], s);
        if (s !== V[id(i, j, k + 1)] < 0)
          quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], s);
      }
  // Lissage sur la vraie surface, normales exactes
  const nor = [],
    e = 0.012;
  for (let i = 0; i < pos.length; i += 3) {
    let nx, ny, nz;
    for (let it = 0; it < 2; it++) {
      const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
      nx = f(x + e, y, z) - f(x - e, y, z);
      ny = f(x, y + e, z) - f(x, y - e, z);
      nz = f(x, y, z + e) - f(x, y, z - e);
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      if (it === 0) {
        const d = Math.max(-cell, Math.min(cell, f(x, y, z))) * 0.9;
        pos[i] -= nx * d;
        pos[i + 1] -= ny * d;
        pos[i + 2] -= nz * d;
      }
    }
    nor.push(nx, ny, nz);
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  G.setIndex(idx);
  return G;
}

// Chaque point suit les os des volumes les plus proches ; la peau s'étire donc sans couture.
export function weigh(G, parts, levels) {
  const P = G.attributes.position,
    si = [],
    sw = [],
    nS = levels.length;
  for (let v = 0; v < P.count; v++) {
    const x = P.getX(v),
      y = P.getY(v),
      z = P.getZ(v),
      W = new Map(),
      add = (b, w) => w > 1e-4 && W.set(b, (W.get(b) ?? 0) + w);
    for (const q of parts) {
      const a = Math.exp(-Math.max(0, dist(q, x, y, z) + 0.02) * 16);
      if (q.chain === undefined) spineW(y, levels).forEach((w, i) => add(i, w * a));
      else {
        const n = q.bones - 1,
          u = q.c ? 1 : q.u,
          t = u * n,
          i = Math.min(n - 1, Math.floor(t));
        add(q.chain + i, (1 - t + i) * a);
        add(q.chain + i + 1, (t - i) * a);
      }
    }
    const s = [...W].sort((a, b) => b[1] - a[1]).slice(0, 4),
      t = s.reduce((a, b) => a + b[1], 0) || 1;
    for (let i = 0; i < 4; i++) {
      si.push(s[i]?.[0] ?? 0);
      sw.push((s[i]?.[1] ?? 0) / t);
    }
  }
  G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  G.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return G;
}
export function spineW(y, L) {
  const n = L.length,
    w = L.map(() => 0);
  if (y <= L[0]) w[0] = 1;
  else if (y >= L[n - 1]) w[n - 1] = 1;
  else
    for (let i = 0; i < n - 1; i++)
      if (y < L[i + 1]) {
        const t = (y - L[i]) / (L[i + 1] - L[i]),
          s = t * t * (3 - 2 * t);
        w[i] = 1 - s;
        w[i + 1] = s;
        break;
      }
  return w;
}

// Un tour de potier, avec des angles arrondis.
export function lathe(pts, seg, smooth = 1) {
  let v = pts.map((p) => new THREE.Vector2(p[0], p[1]));
  if (smooth > 1) v = new THREE.SplineCurve(v).getPoints(pts.length * smooth).map((p) => ((p.x = Math.max(0, p.x)), p));
  return new THREE.LatheGeometry(v, seg);
}
