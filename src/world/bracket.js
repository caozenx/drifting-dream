import * as THREE from 'three';
import { mat, prim, C } from '../core/util.js';

/**
 * 唐式铺作，照佛光寺东大殿与应县木塔。尺寸以一朵的大小 s 为单位，朝 +z 挑出，高约 1.25。
 * 斗：上半直、下半收腰；拱：拱头从下面卷杀成弧；昂：斜着压出来，昂嘴劈成一道薄刃。
 */
const Z0 = { snow: 0, stroke: 0 }, DOU = '#7f5a3e', ARM = '#9a7049', T = 0.14, H = 0.155;
/** 把一个凸的侧面轮廓（x,y 逆时针）拉出厚度；朝上的面在檐下看不见，不做；贴着墙的连背面也省了 */
function slab(P, one = false) {
  const p = [], n = [], tri = (a, b, c, N) => { for (const q of [a, b, c]) { p.push(...q); n.push(...N); } };
  for (const z of one ? [0.5] : [0.5, -0.5]) for (let i = 1; i < P.length - 1; i++) { const a = [...P[0], z], b = [...P[i], z], c = [...P[i + 1], z]; z > 0 ? tri(a, b, c, [0, 0, 1]) : tri(a, c, b, [0, 0, -1]); }
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), N = [dy / L, -dx / L, 0]; if (N[1] > 0.98) continue; tri([...a, 0.5], [...a, -0.5], [...b, -0.5], N); tri([...a, 0.5], [...b, -0.5], [...b, 0.5], N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g;
}
const G = new Map(), keep = (k, f) => { if (!G.has(k)) G.set(k, f()); return G.get(k); };
/** 拱头的卷杀，离端头多远、留多高（以拱高计） */
const CURVE = [[[1.05, 0], [0.47, 0.045], [0.12, 0.18], [0, 0.42]], [[0.95, 0], [0.26, 0.11], [0, 0.42]]];
/** 一根拱，长 L；half 只有右半截，从中心伸出去 */
const arm = (L, half, lite, one = false) => keep(`${L}${half}${lite}${one}`, () => { const e = CURVE[+lite].map(([d, v]) => [L - d * H, v * H]); return slab(half ? [[0, 0], ...e, [L, H], [0, H]] : [...e, [L, H], [-L, H], ...e.map(([x, y]) => [-x, y]).reverse()], one); });
/** 下昂：底边 y = y0 − 0.34z，昂嘴在 z1 */
const ang = (y0, z1) => keep(`a${y0}`, () => { const f = z => y0 - 0.34 * z; return slab([[0.05, f(0.05)], [z1, f(z1)], [z1, f(z1) + 0.025], [z1 - 0.44, f(z1 - 0.44) + H * 1.05], [0.05, f(0.05) + H * 1.05]]); });
/** 斗：宽 1 高 1，底在 0 */
const dou = lite => keep(`d${lite}`, () => {
  const R = lite ? [[0.34, 0], [0.5, 0.42], [0.5, 1]] : [[0.35, 0], [0.385, 0.2], [0.5, 0.42], [0.5, 1]], p = [], n = [], idx = [];
  for (let k = 0; k < 4; k++) { const c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k]; for (let i = 0; i < R.length - 1; i++) { const [a, y0] = R[i], [b, y1] = R[i + 1], l = Math.hypot(y1 - y0, b - a), nr = (y1 - y0) / l, ny = (a - b) / l, v = p.length / 3; for (const [r, y, t] of [[a, y0, -1], [a, y0, 1], [b, y1, 1], [b, y1, -1]]) { p.push(c * r - s * r * t, y, s * r + c * r * t); n.push(c * nr, ny, s * nr); } idx.push(v, v + 2, v + 1, v, v + 3, v + 2); } }
  { const v = p.length / 3, r = R[0][0]; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x * r, 0, z * r); n.push(0, -1, 0); } idx.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(idx); return g;
});

/** 越往里越暗，一层层才分得开 */
const tone = (c, z) => C(c).multiplyScalar(0.74 + 0.24 * Math.min(1, Math.max(0, z / 1.2)));
function kit(b, x, y, z, s, lite, { dc = DOU, ac = ARM, one = true, tone: tn = tone } = {}) {
  const at = (ox, oy, oz, ry, sx, sy, sz) => mat(x + ox * s, y + oy * s, z + oz * s, 0, ry, 0, sx * s, sy * s, sz * s);
  return {
    dou: (ox, oy, oz, w = 0.18, h = 0.105, ry = 0) => b.add(dou(lite), at(ox, oy, oz, ry, w, h, w), tn(dc, oz), Z0),
    /** 横拱：β 是转角折过去的角度；方角上两根拱十字相交，八角上各伸半截 */
    cross(L, oy, oz, B, ends = true) { const c = tn(ac, oz), dirs = B ? B > 0.6 ? [B, -B] : [B, Math.PI - B] : [0], half = B > 0 && B < 0.6; for (const a of dirs) { b.add(arm(L, half, lite, one && !B && !oz), at(0, oy, oz, a, 1, 1, T), c, Z0); if (ends) for (const e of half ? [1] : [-1, 1]) { const d = e * (L - 0.08); this.dou(d * Math.cos(a), oy + H - 0.015, oz - d * Math.sin(a), 0.16, 0.095, a); } } },
    /** 出跳的华拱，从墙心往外 */
    out: (L, oy, k = 1, ry = 0) => b.add(arm(L, true, lite), at(0, oy, 0, ry - Math.PI / 2, k, 1, T), tn(ac, L * 0.8), Z0),
    ang: (y0, z1, k = 1, ry = 0) => b.add(ang(y0, z1), at(0, 0, 0, ry - Math.PI / 2, k, 1, T * 0.95), tone(ARM, z1), Z0),
  };
}
/** 出跳的部分：两重华拱、两重下昂，跳头各坐一只斗 */
function leads(q, k = 1, ry = 0) { const S = Math.sin(ry), K = Math.cos(ry), d = (z, y, w) => q.dou(S * z * k, y, K * z * k, w, 0.11, ry); q.out(0.42, 0.18, k, ry); d(0.35, 0.325, 0.17); q.out(0.77, 0.4, k, ry); d(0.69, 0.545, 0.19); q.ang(0.9, 1.3, k, ry); d(1.03, 0.715, 0.17); q.ang(1.19, 1.74, k, ry); d(1.38, 0.875, 0.19); }
/** 柱头铺作（七铺作双杪双下昂，一跳偷心）。bend 是转角：八角 π/8，方角 π/4 */
export function puzuo(b, x, y, z, s, lite = false, bend = 0) {
  const q = kit(b, x, y, z, s, lite), k = 1 / Math.cos(bend);
  q.dou(0, 0, 0, 0.42, 0.25); q.cross(0.4, 0.18, 0, bend, !lite); q.cross(0.62, 0.4, 0, bend, !lite); leads(q, k); if (bend > 0.6) for (const e of [-1, 1]) leads(q, 1, e * bend);
  q.cross(0.38, 0.62, 0.69 * k, bend); q.cross(0.44, 0.965, 1.38 * k, bend); if (!lite) q.dou(0, 1.105, 1.38 * k, 0.17, 0.095);
}
/** 平坐铺作：不用昂，三重华拱一层挑过一层，托住楼板。高 0.88 */
export function flat(b, x, y, z, s, bend = 0) {
  const q = kit(b, x, y, z, s, true), k = 1 / Math.cos(bend); q.dou(0, 0, 0, 0.4, 0.24); q.cross(0.38, 0.17, 0, bend, false);
  [0.42, 0.76, 1.1].forEach((L, i) => { q.out(L, 0.17 + i * 0.22, k); if (i < 2) q.dou(0, 0.31 + i * 0.22, (L - 0.07) * k, 0.17, 0.1); }); q.cross(0.34, 0.61, 0.69 * k, bend, false);
}
/** 补间：一朵人字拱，两脚舒展着撇开，顶上一只斗 */
export function renzi(b, x, y, z, s) {
  const g = keep('ren', () => { const f = t => [0.05 + 0.55 * t, 0.47 * Math.pow(1 - t, 1.7)], N = 5, g = [], up = [0.13, 0.11, 0.1, 0.1, 0.085, 0.03], p = [], n = []; for (let i = 0; i < N; i++) { const a = f(i / N), c = f((i + 1) / N), t = slab([a, c, [c[0] + 0.035, c[1] + up[i + 1]], [a[0] + (i ? 0.035 : 0), a[1] + up[i]]]); g.push(t); } for (const t of g) { p.push(...t.attributes.position.array); n.push(...t.attributes.normal.array); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return G; });
  const c = tone(ARM, 0.5); for (const a of [0, Math.PI]) b.add(g, mat(x, y + 0.01, z, 0, a, 0, s, s, 0.13 * s), c, Z0); b.add(prim.box(), mat(x, y + 0.53 * s, z, 0, 0, 0, 0.12 * s, 0.12 * s, 0.12 * s), c, Z0); b.add(dou(false), mat(x, y + 0.56 * s, z, 0, 0, 0, 0.25 * s, 0.13 * s, 0.25 * s), tone(DOU, 0.4), Z0);
}
/** 民居、亭榭、道观用的小斗拱：一斗三升，full 再出一跳托住檐枋。朝 +z，高 0.45（不 full 是 0.28） */
const soft = (c, z) => c.clone().multiplyScalar(0.88 + 0.16 * Math.min(1, z));
export function dougong(b, x, y, z, s = 1, c = '#7a5236', full = true) {
  const ac = c.isColor ? c : C(c), q = kit(b, x, y, z, s * 0.68, true, { ac, dc: ac.clone().multiplyScalar(0.8), one: false, tone: soft });
  q.dou(0, 0, 0, 0.36, 0.2); q.cross(0.47, 0.15, 0, 0, true); q.out(0.72, 0.15); q.dou(0, 0.29, 0.62, 0.19, 0.12);
  if (full) { q.cross(0.66, 0.395, 0, 0, false); q.out(1.05, 0.395); q.cross(0.53, 0.395, 0.62, 0, true); q.dou(0, 0.535, 0.62, 0.18, 0.125); }
}
