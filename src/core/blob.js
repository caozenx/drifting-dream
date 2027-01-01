import * as THREE from 'three';
import { TAU } from './util.js';

/**
 * 圆润的活物（猫、鸭、龟、蛙、鸟、人）用“揉泥”的办法来做：
 * 一团团椭球与肢节平滑地融在一起，再从距离场里剥出一层表面，于是没有接缝，也不像积木。
 *   e: {c:[x,y,z], r:[a,b,c], q:[rx,ry,rz], k}   椭球
 *   s: {a:[..], b:[..], ra, rb, k}               两端粗细不同的肢节
 */
const E = new THREE.Euler(), M = new THREE.Matrix4();
export const el = (x, y, z, a, b = a, c = a, k = 0.04, q) => { const o = { c: [x, y, z], r: [a, b, c], k }; if (q) { M.makeRotationFromEuler(E.set(...q)); const e = M.elements; o.m = [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]]; } return o; };
export const limb = (a, b, ra, rb = ra, k = 0.03) => ({ a, b, ra, rb, k, d: [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l: (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2 || 1e-9 });
const dist = (o, x, y, z) => {
  if (o.c) { let u = x - o.c[0], v = y - o.c[1], w = z - o.c[2]; if (o.m) { const m = o.m, p = u * m[0] + v * m[1] + w * m[2], q = u * m[3] + v * m[4] + w * m[5]; w = u * m[6] + v * m[7] + w * m[8]; u = p; v = q; } const [a, b, c] = o.r, k0 = Math.sqrt((u / a) ** 2 + (v / b) ** 2 + (w / c) ** 2), k1 = Math.sqrt((u / a / a) ** 2 + (v / b / b) ** 2 + (w / c / c) ** 2); return k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1; }
  const u = x - o.a[0], v = y - o.a[1], w = z - o.a[2], t = Math.min(1, Math.max(0, (u * o.d[0] + v * o.d[1] + w * o.d[2]) / o.l)); const g = u - o.d[0] * t, h = v - o.d[1] * t, i = w - o.d[2] * t; return Math.sqrt(g * g + h * h + i * i) - (o.ra + (o.rb - o.ra) * t);
};
export const field = (P, x, y, z) => { let d = 1e3; for (const o of P) { const e = dist(o, x, y, z), k = o.k; if (d > 900) { d = e; continue; } const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; } return d; };

/** 表面网：cell 为网格边长；color(x,y,z,nx,ny,nz) → [r,g,b]（线性） */
export const run = it => { let r; while (!(r = it.next()).done); return r.value; }; // 把分步的活一口气做完
export const blob = (...a) => run(blobs(...a));
/** 同上，一层一层地剥：大件用它，免得一帧里卡住 */
export function* blobs(P, cell, color, { snow = 2, stroke = 0.12, emis = 0 } = {}) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const o of P) for (let i = 0; i < 3; i++) { if (o.c) { const r = o.m ? Math.max(...o.r) : o.r[i]; lo[i] = Math.min(lo[i], o.c[i] - r); hi[i] = Math.max(hi[i], o.c[i] + r); } else { lo[i] = Math.min(lo[i], o.a[i] - o.ra, o.b[i] - o.rb); hi[i] = Math.max(hi[i], o.a[i] + o.ra, o.b[i] + o.rb); } }
  const n = [0, 1, 2].map(i => { lo[i] -= cell * 2; return Math.ceil((hi[i] + cell * 2 - lo[i]) / cell) + 1; }), [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  /* 先按 4×4×4 的方块探一下：离表面远的整块填同号；近的也只算够得着的那几团 */ const B = 4, bx = Math.ceil(nx / B), by = Math.ceil(ny / B), near = [], far = cell * 8.5, km = Math.max(...P.map(o => o.k)), es = new Float64Array(P.length);
  for (let k0 = 0; k0 < nz; k0 += B, yield) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) { const X = lo[0] + (i0 + 1.5) * cell, Y = lo[1] + (j0 + 1.5) * cell, Z = lo[2] + (k0 + 1.5) * cell; let d = 1e3, m = 1e3; for (let q = 0; q < P.length; q++) { const e = es[q] = dist(P[q], X, Y, Z), k = P[q].k; if (e < m) m = e; if (d > 900) { d = e; continue; } const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; }
    const skip = Math.abs(d) > far, k1 = Math.min(nz, k0 + B), j1 = Math.min(ny, j0 + B), i1 = Math.min(nx, i0 + B), Q = skip ? null : P.filter((o, q) => es[q] < m + 2 * km + cell * 11); near.push(Q);
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) V[at(i, j, k)] = skip ? d : field(Q, lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell); }
  const id = new Int32Array(V.length).fill(-1), pos = [], nor = [], col = [], fx = [], idx = [], cen = [], uv = [], ED = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], c8 = new Float32Array(8);
  for (let k = 0; k < nz - 1; k % 4 === 3 ? yield : 0, k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { const v = c8[q] = V[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (v < 0) m++; } if (!m || m === 8) continue;
    let x = 0, y = 0, z = 0, c = 0; for (let q = 0; q < 12; q++) { const a = ED[q][0], b = ED[q][1], va = c8[a], vb = c8[b]; if (va < 0 === vb < 0) continue; const t = va / (va - vb); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; c++; }
    x = lo[0] + (i + x / c) * cell; y = lo[1] + (j + y / c) * cell; z = lo[2] + (k + z / c) * cell; const h = cell * 0.6, Q = near[(i >> 2) + bx * ((j >> 2) + by * (k >> 2))] || P; let gx = field(Q, x + h, y, z) - field(Q, x - h, y, z), gy = field(Q, x, y + h, z) - field(Q, x, y - h, z), gz = field(Q, x, y, z + h) - field(Q, x, y, z - h); const L = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= L; gy /= L; gz /= L;
    const f = field(Q, x, y, z); x -= gx * f; y -= gy * f; z -= gz * f; id[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(gx, gy, gz); const rgb = color(x, y, z, gx, gy, gz); col.push(rgb[0], rgb[1], rgb[2]); fx.push(0, emis, stroke, snow); cen.push(x, y, z); uv.push(0, 0);
  }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); };
  yield; for (let k = 1; k < nz - 1; k % 16 === 0 ? yield : 0, k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = V[at(i, j, k)] < 0; if (s !== V[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s); if (s !== V[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s); if (s !== V[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s); }
  const g = new THREE.BufferGeometry(), A = (q, a, s) => g.setAttribute(q, new THREE.Float32BufferAttribute(a, s)); A('position', pos, 3); A('normal', nor, 3); A('color', col, 3); A('aFx', fx, 4); A('aCenter', cen, 3); A('uv', uv, 2); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
/** 几何合并（同一套属性） */
export function merge(list) { const g = new THREE.BufferGeometry(), idx = []; let v = 0; const A = { position: 3, normal: 3, color: 3, aFx: 4, aCenter: 3, uv: 2 }, out = {}; for (const k in A) out[k] = new Float32Array(list.reduce((s, q) => s + q.attributes[k].array.length, 0)); const o = Object.fromEntries(Object.keys(A).map(k => [k, 0])); for (const q of list) { for (const k in A) { out[k].set(q.attributes[k].array, o[k]); o[k] += q.attributes[k].array.length; } for (const i of q.index.array) idx.push(i + v); v += q.attributes.position.count; } for (const k in A) g.setAttribute(k, new THREE.BufferAttribute(out[k], A[k])); g.setIndex(idx); g.computeBoundingSphere(); return g; }
/** 一根会弯的软管（尾巴、颈）：n 段 m 边，沿 pts 重新摆放 */
export class Tube {
  constructor(n, m, radius, color, snow = 2) { this.n = n; this.m = m; this.r = radius; const c = (n + 1) * m, g = this.geo = new THREE.BufferGeometry(), A = (q, s) => { const a = new THREE.BufferAttribute(new Float32Array(c * s), s); g.setAttribute(q, a); return a; }; this.P = A('position', 3); this.N = A('normal', 3); const K = A('color', 3), F = A('aFx', 4); A('aCenter', 3); A('uv', 2); this.P.setUsage(THREE.DynamicDrawUsage); this.N.setUsage(THREE.DynamicDrawUsage); const idx = []; for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) { const q = i * m + j; K.setXYZ(q, ...color(i / n, j / m * TAU)); F.setXYZW(q, 0, 0, 0.1, snow); if (i < n) { const a = q, b = i * m + (j + 1) % m; idx.push(a, a + m, b, b, a + m, b + m); } } g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3); this.T = new THREE.Vector3(); this.U = new THREE.Vector3(); this.W = new THREE.Vector3(); }
  set(at) { const { n, m, T, U, W } = this, p = [], up = this.up || new THREE.Vector3(0, 1, 0.02); for (let i = 0; i <= n; i++) p.push(at(i / n)); for (let i = 0; i <= n; i++) { T.subVectors(p[Math.min(n, i + 1)], p[Math.max(0, i - 1)]).normalize(); W.crossVectors(T, this.carry && i ? U : up).normalize(); /* carry：顺着上一节的朝向传下去，竖直处也不拧 */ U.crossVectors(W, T); const r = this.r(i / n); for (let j = 0; j < m; j++) { const a = j / m * TAU, c = Math.cos(a), s = Math.sin(a), nx = W.x * c + U.x * s, ny = W.y * c + U.y * s, nz = W.z * c + U.z * s, q = i * m + j; this.P.setXYZ(q, p[i].x + nx * r, p[i].y + ny * r, p[i].z + nz * r); this.N.setXYZ(q, nx, ny, nz); } } this.P.needsUpdate = this.N.needsUpdate = true; }
}
