import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const easeInOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

export function rng(seed = 1) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => Math.floor(f.range(a, b + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.sign = () => f() < 0.5 ? -1 : 1;
  return f;
}

const hash2 = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}
export function fbm(x, y, o = 4) { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise2(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= 0.5; } return s; }
export function ridge(x, y, o = 4) { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { const n = 1 - Math.abs(noise2(x, y) * 2 - 1); s += a * n * n; x = x * 2.07 + 7.3; y = y * 2.07 + 3.1; a *= 0.5; } return s; }

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const C = h => new THREE.Color(h);

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
export function mat(px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return M.clone().compose(V3(px, py, pz), Q.setFromEuler(E.set(rx, ry, rz)).clone(), V3(sx, sy, sz));
}

/** 几何合并器：把许多带颜色/摆动/自发光的部件合成一个 BufferGeometry */
export class GeoBuilder {
  constructor() { this.p = []; this.n = []; this.c = []; this.f = []; this.k = []; this.uv = []; this.idx = []; this.v = 0; this.part = []; }
  /** fx: [sway, emissive, stroke, snowAccept] */
  add(geo, m, color, { sway = 0, emis = 0, stroke = 0.5, snow = 1, shade = null, center = null, keepNormal = null } = {}) {
    const g = geo; const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, K = g.attributes.color;
    const col = color.isColor ? color : new THREE.Color(color);
    const nm = new THREE.Matrix3().getNormalMatrix(m); const v = V3(), n = V3();
    const flip = m.determinant() < 0, i0 = this.idx.length, p0 = this.p.length;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); const ly = v.y; v.applyMatrix4(m);
      if (keepNormal) n.copy(keepNormal); else n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z);
      const s = shade ? shade(v, ly) : 1;
      if (K) this.c.push(col.r * s * K.getX(i), col.g * s * K.getY(i), col.b * s * K.getZ(i)); else this.c.push(col.r * s, col.g * s, col.b * s);
      this.f.push(typeof sway === 'function' ? sway(v) : sway, emis, stroke, snow);
      if (center) this.k.push(center.x, center.y, center.z); else this.k.push(v.x, v.y, v.z);
      if (U) this.uv.push(U.getX(i), U.getY(i)); else this.uv.push(0, 0);
    }
    const I = g.index; const cnt = I ? I.count : P.count;
    for (let i = 0; i < cnt; i += 3) {
      const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2;
      if (flip) this.idx.push(this.v + a, this.v + c, this.v + b); else this.idx.push(this.v + a, this.v + b, this.v + c);
    }
    { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = p0; i < this.p.length; i++) { const k = i % 3, q = this.p[i]; if (q < lo[k]) lo[k] = q; if (q > hi[k]) hi[k] = q; } const d = hi.map((q, k) => q - lo[k]).sort((a, b) => a - b); this.part.push([i0, this.idx.length, d[1]]); }
    this.v += P.count; return this;
  }
  /** 按粗细分三档、粗的排前头：倒影影子只画最粗的，远些去掉窗格一类细条，近看才全画 */
  ranked(cut) { const it = this.rank(cut); let r; while (!(r = it.next()).done); return r.value; }
  /** 同上，分几步做：大件（寺、塔）一次打包要二三十毫秒，拆到几帧里 */
  *rank(cut = [0.26, 0.09]) {
    const L = [[], [], []]; for (const q of this.part) L[q[2] >= cut[0] ? 0 : q[2] >= cut[1] ? 1 : 2].push(q);
    const out = new Uint32Array(this.idx.length), at = []; let k = 0; for (const o of L) { for (const [a, b] of o) for (let i = a; i < b; i++) out[k++] = this.idx[i]; at.push(k); }
    yield; const g = new THREE.BufferGeometry(); for (const a of this.attrs()) { g.setAttribute(...a); yield; }
    g.setIndex(new THREE.BufferAttribute(out, 1)); g.computeBoundingSphere(); g.userData.coarse = at.slice(0, 2); return g;
  }
  *attrs() { for (const [n, a, k] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['aFx', this.f, 4], ['aCenter', this.k, 3], ['uv', this.uv, 2]]) yield [n, new THREE.Float32BufferAttribute(a, k)]; }
  build() { const g = new THREE.BufferGeometry(); for (const a of this.attrs()) g.setAttribute(...a); g.setIndex(this.idx); g.computeBoundingSphere(); return g; }
}

/** 常用基元缓存 */
const cache = {};
export const prim = {
  box: () => cache.box ??= new THREE.BoxGeometry(1, 1, 1),
  cyl: (n = 8) => cache['cyl' + n] ??= new THREE.CylinderGeometry(1, 1, 1, n, 1),
  cylOpen: (n = 8) => cache['cylo' + n] ??= new THREE.CylinderGeometry(1, 1, 1, n, 1, true),
  taper: (n = 6, t = 0.7) => cache['tp' + n + t] ??= new THREE.CylinderGeometry(t, 1, 1, n, 1, true),
  cone: (n = 10) => cache['cone' + n] ??= new THREE.ConeGeometry(1, 1, n, 1),
  sphere: (a = 12, b = 8) => cache['sp' + a + b] ??= new THREE.SphereGeometry(1, a, b),
  quad: () => cache.quad ??= new THREE.PlaneGeometry(1, 1),
};
/** 两点之间的圆柱 */
export function stick(b, a, c, r0, r1, color, opt = {}) {
  const d = c.clone().sub(a), L = d.length(); const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize());
  const m = new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), q, V3(r0, L, r0));
  b.add(prim.taper(opt.n || 6, +(r1 / r0).toFixed(2)), m, color, opt); return b;
}

/** 简模：挨得近的顶点并成一个，共用原来那份顶点，只另给一套疏的面。倒影和投影里用 */
export function lean(g, cell, end) { const it = leanBy(g, cell, end); let q; do q = it.next(); while (!q.done); return q.value; }
/** 同上，分几口气做，不占满一帧；end 只取索引的前一截 */
export function* leanBy(g, cell, end) {
  const P = g.attributes.position.array, n = P.length / 3, M = new Map(), R = new Uint32Array(n), I = g.index ? g.index.array : null, m = Math.min(end ?? 1e9, I ? I.length : n), O = [];
  for (let i = 0; i < n; i++) { if (i % 12000 === 11999) yield; const k = Math.round(P[i * 3] / cell) + 4096 + (Math.round(P[i * 3 + 1] / cell) + 4096) * 8192 + (Math.round(P[i * 3 + 2] / cell) + 4096) * 67108864, v = M.get(k); if (v === undefined) { M.set(k, i); R[i] = i; } else R[i] = v; }
  yield; for (let i = 0; i < m; i += 3) { if (i % 90000 === 89997) yield; const a = R[I ? I[i] : i], b = R[I ? I[i + 1] : i + 1], c = R[I ? I[i + 2] : i + 2]; if (a !== b && b !== c && a !== c) O.push(a, b, c); }
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(new THREE.BufferAttribute(new Uint32Array(O), 1)); o.boundingSphere = g.boundingSphere; return o;
}

/** 随手用的随机数（不求可重复的地方）：R 取 0–1，rr 取区间，pick 从数组里挑一个 */
export const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = a => a[R() * a.length | 0];
