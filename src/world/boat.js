import * as THREE from 'three';
import { GeoBuilder, prim, mat, stick, V3, C, TAU, clamp, damp, angDiff, rng, lerp, smooth } from '../core/util.js';
import { G, solidMaterial, variant } from '../core/glsl.js';
import { make } from './things.js';
import { lantern } from './timber.js';
import { lotusPads } from './flora.js';
import { Cat, DECK, NEST, SHELF } from './cat.js';
import { blob, el, limb } from '../core/blob.js';

/* 吃水线在船身上的高度 */
const WL = 0.05;
function hullGeo(L, B, color, up = 1, bare = false) {
  const U = 28, S = bare ? 24 : 12; const pos = [], idx = []; const hw = t => B * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.8)), 0.62) + 0.05, sheer = t => 0.42 + 0.62 * up * Math.pow(Math.abs(t), 2.6), keel = t => -0.32 + 0.62 * Math.pow(Math.abs(t), 3.2);
  for (let j = 0; j <= U; j++) { const t = j / U * 2 - 1; for (let i = 0; i <= S; i++) { const s = i / S * 2 - 1; const x = hw(t) * Math.sin(s * Math.PI / 2) * (1 + 0.05 * Math.abs(s)); const y = keel(t) + (sheer(t) - keel(t)) * Math.pow(Math.abs(s), 2.3); pos.push(x, y, -t * L / 2); } }
  for (let j = 0; j < U; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  for (const j of [0, U]) for (let i = 0; i < S / 2; i++) { const a = j * (S + 1) + i, b = j * (S + 1) + S - i; idx.push(a, a + 1, b, a + 1, b - 1, b); } // 船头船尾封口，舱里的灯光不从缝里漏出去
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const gb = new GeoBuilder(); gb.add(g, mat(), color, { stroke: bare ? 4.55 : 0.65, snow: bare ? 0 : 1, shade: v => (0.82 + 0.3 * Math.abs(Math.sin(v.y * 13))) * (bare ? lerp(0.42, 1, smooth(WL - 0.02, WL + 0.15, v.y + 0.02 * Math.sin(v.z * 5.3) + 0.012 * Math.sin(v.z * 13))) : 1) /* 贴水的一圈是湿的 */ });
  if (!bare) for (const sd of [-1, 1]) for (let j = 0; j < U; j++) { const t = j / U * 2 - 1, t2 = (j + 1) / U * 2 - 1; stick(gb, V3(sd * hw(t) * 1.05, sheer(t), -t * L / 2), V3(sd * hw(t2) * 1.05, sheer(t2), -t2 * L / 2), 0.05, 0.05, C('#6a4e34'), { n: 5, stroke: 0.4 }); }
  return { gb, hw, sheer, keel };
}
const lathe = (pts, n = 12) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);

/** 红泥小炉摆在哪儿（船身坐标 x、z） */
export const STOVE = [0.53, 1.12];
export function lanternGeo(color = '#ffb45a', s = 1) {
  const b = new GeoBuilder(); b.add(lathe([[0.1, -0.24], [0.2, -0.17], [0.235, 0], [0.2, 0.17], [0.1, 0.24]], 12), mat(0, 0, 0, 0, 0, 0, s), C(color), { emis: -2.1, stroke: 0, snow: 4 });
  b.add(prim.cyl(10), mat(0, 0.26 * s, 0, 0, 0, 0, 0.11 * s, 0.05 * s, 0.11 * s), C('#2a1a14')); b.add(prim.cyl(10), mat(0, -0.26 * s, 0, 0, 0, 0, 0.11 * s, 0.05 * s, 0.11 * s), C('#2a1a14'));
  for (let i = 0; i < 5; i++) stick(b, V3(Math.cos(i) * 0.03 * s, -0.28 * s, Math.sin(i) * 0.03 * s), V3(Math.cos(i) * 0.05 * s, -0.52 * s, Math.sin(i) * 0.05 * s), 0.008, 0.008, C('#a83020'), { n: 3 });
  return b.build();
}

/** 竹篾编的篷：斜纹一挑二压，每一片篾的深浅都不同。吸光，不反光 */
function wovenShell(gb, { z0, z1, R, H, y0 = 0.36, a0 = 0, a1 = Math.PI, seed = 1, c = ['#7a5c38', '#634829'], snow = 4.85 }) {
  const r = rng(seed), arc = 3.85 * (a1 - a0) / Math.PI, U = Math.round(arc / 0.062), V = Math.round((z1 - z0) / 0.062), pos = [], idx = [], nor = [], col = [], A = C(c[0]), B = C(c[1]), warp = Array.from({ length: U }, () => r.range(0.8, 1.15)), weft = Array.from({ length: V }, () => r.range(0.8, 1.15));
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const over = (i + j * 1) % 4 < 2, k = (over ? warp[i] : weft[j]) * r.range(0.93, 1.07), q = over ? A : B, b = pos.length / 3; for (const [p, w] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const a = a0 + (a1 - a0) * (i + p) / U, z = z0 + (z1 - z0) * (j + w) / V, d = over === (p === w) ? 0.006 : 0; pos.push(Math.cos(a) * (R + d), y0 + Math.sin(a) * (H + d), z); const n = V3(Math.cos(a) / R + (over ? 0 : (p - 0.5) * 0.25), Math.sin(a) / H, over ? (w - 0.5) * 0.22 : 0).normalize(); nor.push(n.x, n.y, n.z); const e = 0.86 + 0.14 * (p + w === 1 ? 1 : 0.4); col.push(q.r * k * e, q.g * k * e, q.b * k * e); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); const n0 = gb.c.length; gb.add(g, mat(), A, { stroke: 0.12, snow }); for (let i = 0; i < col.length; i++) gb.c[n0 + i] = col[i];
  if (snow > 4.5) { /* 篾缝底下衬一层，缝里不漏黑 */ const P = [], X = [], I = 36, J = 8; for (let i = 0; i <= I; i++) for (let j = 0; j <= J; j++) { const a = a0 + (a1 - a0) * i / I; P.push(Math.cos(a) * (R - 0.004), y0 + Math.sin(a) * (H - 0.004), z0 + (z1 - z0) * j / J); if (i < I && j < J) { const b = i * (J + 1) + j; X.push(b, b + J + 1, b + 1, b + 1, b + J + 1, b + J + 2); } } const u = new THREE.BufferGeometry(); u.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); u.setIndex(X); u.computeVertexNormals(); { const N = u.attributes.normal; if (N.getY((I / 2) * (J + 1)) < 0) { for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); } } gb.add(u, mat(), B, { stroke: 0.12, snow }); }
}
/** 蓝印花布：靛底白花 */
function indigo(gb, { x0, x1, y0, y1, z, sway = 0.5, seed = 3 }) {
  const n = 26, m = 14, g = new THREE.PlaneGeometry(1, 1, n, m), P = g.attributes.position, n0 = gb.c.length; for (let i = 0; i < P.count; i++) { const u = P.getX(i) + 0.5, v = P.getY(i) + 0.5; P.setXYZ(i, lerp(x0, x1, u), lerp(y0, y1, v), z + 0.035 * Math.sin(u * 19 + seed) * (1.2 - v)); } g.computeVertexNormals();
  gb.add(g, mat(), C('#2c4468'), { stroke: 0.12, snow: 4, sway: v => clamp((y1 - v.y) * sway, 0, 0.4) }); const w = C('#dfe4e4'), b = C('#2c4468'), q = new THREE.Color(); for (let i = 0; i < P.count; i++) { const u = i % (n + 1), v = i / (n + 1) | 0, d = (u % 6 === 3 && v % 6 === 3) ? 1 : ((u % 6 === 3 && (v % 6 === 2 || v % 6 === 4)) || (v % 6 === 3 && (u % 6 === 2 || u % 6 === 4))) ? 0.7 : v === m || v === m - 1 ? 0.55 : 0; q.copy(b).lerp(w, d * 0.8); gb.c[n0 + i * 3] = q.r; gb.c[n0 + i * 3 + 1] = q.g; gb.c[n0 + i * 3 + 2] = q.b; }
}
const rgb = h => { const c = C(h); return [c.r, c.g, c.b]; };

/* 伞插：左舷边立着的一截粗竹，伞柄插进去就站稳了。F 是脚，D 是朝向，往舱里微微斜 */
const STAND = { F: V3(-0.7, 0.07, -2.02), D: V3(0.2, 1, 0.02).normalize(), L: 1.0 }, along = k => STAND.F.clone().addScaledVector(STAND.D, k);
const ARM = 0.3, UP = V3(0, 1, 0), VA = V3(), VB = V3(), VC = V3(), QT = new THREE.Quaternion();
export class Boat {
  /** 一件一件地造，每造一件就停一下，让加载动画走一帧 */
  *build(scene) {
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); scene.add(this.root); yield;
    const sm = solidMaterial(); const add = (g, p = this.tilt) => { const m = new THREE.Mesh(g, sm); m.renderOrder = 2; p.add(m); return m; }; yield;
    const dry = { stroke: 0.5, snow: 4 }, soft = { stroke: 0.1, snow: 4 }; yield;
    // 船身：桐油养过的老杉木，一列一列的船板
    const { gb, hw, sheer, keel } = hullGeo(8, 0.98, C('#6b4a2e'), 1, true);  yield;
    for (const s of [-1, 1]) for (const k of [0.45, 0.68, 0.86]) for (let j = 1; j < 23; j++) { const f = i => { const t = i / 24 * 2 - 1, y = keel(t) + (sheer(t) - keel(t)) * k, u = Math.pow(k, 1 / 2.3); return V3(s * hw(t) * Math.sin(u * Math.PI / 2) * (1 + 0.05 * u) * 1.004, y, -t * 4); }; stick(gb, f(j), f(j + 1), 0.011, 0.011, C('#33210f'), { n: 4, stroke: 0, snow: 4 }); } yield;
     for (const s of [-1, 1]) for (let j = 0; j < 28; j++) { const f = i => { const t = i / 28 * 2 - 1; return V3(s * hw(t) * 1.05, sheer(t) + 0.045, -t * 4); }; stick(gb, f(j), f(j + 1), 0.062, 0.062, C('#8a6238'), { n: 6, stroke: 4.4, snow: 0.45 }); } yield;
    for (const e of [-1, 1]) { gb.add(prim.box(), mat(0, 1.06, e * 3.96, 0, 0, 0, 0.34, 0.1, 0.16), C('#8a6238'), { stroke: 2.4, snow: 0.45 }); gb.add(prim.box(), mat(0, 0.66, e * 3.95, 0, 0, 0, 0.2, 0.8, 0.12), C('#5c3e24'), { stroke: 2.4, snow: 0 }); } yield;
    for (let i = 0; i < 27; i++) { const z = -2.75 + i * 0.205, q = -z / 4, kk = (0.01 - keel(q)) / (sheer(q) - keel(q)); if (kk < 0.04) continue; const uu = Math.pow(kk, 1 / 2.3), w = Math.min(1.72, 2 * hw(q) * Math.sin(uu * Math.PI / 2) * (1 + 0.05 * uu) - 0.05); gb.add(prim.box(), mat(0, 0.045, z, 0, 0, 0, w, 0.05, 0.19), C('#94703f').multiplyScalar(0.82 + ((i * 7) % 5) * 0.07), { stroke: 2.5, snow: Math.abs(z - 0.35) < 1.3 ? 4 : 0.35 }); } yield;
    for (const [z, w, d] of [[-2.95, 1.2, 0.5], [2.95, 1.16, 0.85]]) { gb.add(prim.box(), mat(0, 0.41, z, 0, 0, 0, w, 0.07, d), C('#94703f'), { stroke: 2.5, snow: 0.45 }); gb.add(prim.box(), mat(0, 0.22, z + (z < 0 ? 0.2 : -0.36), 0, 0, 0, w * 0.96, 0.34, 0.05), C('#6b4a2e'), { stroke: 2.4, snow: 0 }); } yield;
    // 篷：三段相叠，中间高两头低；外面压竹骨，边口卷一道
    const zA = -0.95, zB = 1.6; wovenShell(gb, { z0: zA, z1: 0.0, R: 0.985, H: 1.27, seed: 3 }); wovenShell(gb, { z0: 0.65, z1: zB, R: 0.985, H: 1.27, seed: 4 }); wovenShell(gb, { z0: -0.12, z1: 0.78, R: 1.02, H: 1.315, seed: 5, c: ['#846640', '#6b4f2e'] }); wovenShell(gb, { z0: zA + 0.02, z1: zB - 0.02, R: 0.95, H: 1.235, seed: 9, c: ['#a07a48', '#84623a'], snow: 4 }); yield;
    for (let i = 0; i < 22; i++) for (const [z, k, rr] of [[zA, 1.0, 0.04], [-0.12, 1.035, 0.022], [0.33, 1.035, 0.022], [0.78, 1.035, 0.022], [zB, 1.0, 0.042]]) { const f = q => { const a = q / 22 * Math.PI; return V3(Math.cos(a) * 0.985 * k, 0.36 + Math.sin(a) * 1.27 * k, z); }; stick(gb, f(i), f(i + 1), rr, rr, C('#b48c50').multiplyScalar(0.86 + (i % 3) * 0.09), { n: 6, ...dry, snow: 4.7 }); } yield;
    for (const a of [0.35, 0.8, 1.25, 1.9, 2.35, 2.8]) stick(gb, V3(Math.cos(a) * 1.025, 0.36 + Math.sin(a) * 1.32, zA), V3(Math.cos(a) * 1.025, 0.36 + Math.sin(a) * 1.32, zB), 0.017, 0.017, C('#a98248'), { n: 5, ...dry, snow: 4.7 }); yield;
    // 舱里：褥子、两只靠枕、一张小几，点着灯
    gb.add(prim.box(), mat(0, 0.12, 0.2, 0, 0, 0, 1.5, 0.12, 1.75), C('#a8885a'), soft); gb.add(blob([el(-0.3, 0.2, -0.1, 0.42, 0.1, 0.62, 0.08), el(-0.32, 0.22, -0.4, 0.38, 0.1, 0.3, 0.08), el(-0.28, 0.21, 0.35, 0.4, 0.09, 0.24, 0.08)], 0.05, (x, y, z) => { const k = (Math.floor(x * 7 + 20) + Math.floor(z * 7 + 20)) % 2; return rgb(k ? '#a8432e' : '#c46a42'); }, { snow: 4 }), mat(), C('#ffffff'), soft); yield;
    for (const [x, z, h] of [[-0.5, -0.62, '#d9b070'], [-0.12, -0.66, '#4a6a78']]) gb.add(blob([el(x, 0.34, z, 0.2, 0.13, 0.09, 0.05)], 0.03, () => [1, 1, 1]), mat(), C(h), soft); yield;
    gb.add(prim.box(), mat(0.46, 0.36, 0.15, 0, 0, 0, 0.46, 0.035, 0.62), C('#7a4e2c'), { ...dry, stroke: 2.3 }); for (const x of [0.28, 0.64]) for (const z of [-0.1, 0.4]) gb.add(prim.box(), mat(x, 0.26, z, 0, 0, 0, 0.035, 0.2, 0.035), C('#5c3a20'), dry); gb.add(prim.cyl(10), mat(0.42, 0.4, 0.3, 0, 0, 0, 0.032, 0.045, 0.032), C('#cfd8cc'), soft); gb.add(prim.box(), mat(0.47, 0.395, 0.02, 0, 0.3, 0, 0.17, 0.03, 0.23), C('#e4d6b4'), soft); yield;
    gb.add(lathe([[0.05, -0.12], [0.1, -0.08], [0.115, 0], [0.1, 0.08], [0.05, 0.12]], 12), mat(0.1, 1.24, 0.45), C('#ff9e48'), { emis: -1.2, stroke: 0, snow: 4 }); stick(gb, V3(0.1, 1.36, 0.45), V3(0.1, 1.58, 0.45), 0.008, 0.008, C('#4a3420'), { n: 3, ...soft }); yield;
    // 布帘与檐下的小物
    indigo(gb, { x0: -0.86, x1: -0.3, y0: 0.3, y1: 1.2, z: zA + 0.05, sway: 0.25 }); indigo(gb, { x0: 0.34, x1: 0.86, y0: 0.32, y1: 1.18, z: zA + 0.05, sway: 0.25, seed: 7 }); indigo(gb, { x0: -0.62, x1: 0.62, y0: 1.18, y1: 1.4, z: zB - 0.05, sway: 0.9, seed: 5 }); yield;
    for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 1.0 - i * 0.045; gb.add(prim.cone(6), mat(-0.8 + Math.cos(a) * 0.03, y, zB + 0.05 + Math.sin(a) * 0.03, Math.PI, 0, Math.cos(a) * 0.5, 0.016, 0.085, 0.016), C(i % 3 ? '#c23018' : '#d84a20'), { stroke: 0, snow: 4 }); } stick(gb, V3(-0.8, 1.08, zB + 0.05), V3(-0.8, 0.6, zB + 0.05), 0.006, 0.006, C('#8a7048'), { n: 3, ...soft }); yield;
    // 船头：琴案、茶具、蒲团
    gb.add(prim.box(), mat(0, 0.36, -1.75, 0, 0, 0, 1.0, 0.045, 0.42), C('#5a3420'), { stroke: 2.4, snow: 4.65 }); for (const x of [-0.42, 0.42]) gb.add(prim.box(), mat(x, 0.2, -1.75, 0, 0, 0, 0.05, 0.3, 0.36), C('#4a2a1a'), dry); gb.add(prim.box(), mat(-0.02, 0.41, -1.75, 0, 0, 0, 0.92, 0.05, 0.17), C('#6a2418'), { stroke: 0.3, snow: 4 }); for (let i = 0; i < 5; i++) gb.add(prim.box(), mat(-0.02, 0.44, -1.81 + i * 0.03, 0, 0, 0, 0.88, 0.004, 0.004), C('#e8dcc0'), soft); gb.add(prim.cyl(18), mat(0, 0.11, -1.32, 0, 0, 0, 0.25, 0.1, 0.25), C('#c09c5c'), { stroke: 0.6, snow: 4 }); yield;
    gb.add(prim.sphere(12, 9), mat(0.38, 0.52, -2.88, 0, 0, 0, 0.1, 0.085, 0.1), C('#7f9a8a'), soft); stick(gb, V3(0.46, 0.52, -2.88), V3(0.55, 0.57, -2.88), 0.02, 0.012, C('#7f9a8a'), soft); for (const x of [0.12, 0.24]) gb.add(prim.cyl(10), mat(x, 0.475, -2.8 - x * 0.2, 0, 0, 0, 0.035, 0.045, 0.035), C('#d4dccc'), soft); yield;
    stick(gb, V3(0, 0.7, -3.5), V3(0, 2.15, -3.7), 0.035, 0.025, C('#6b4a2e'), dry); stick(gb, V3(0, 2.15, -3.7), V3(0, 2.28, -4.12), 0.025, 0.015, C('#6b4a2e'), dry); yield;
    // 船尾：红泥小炉烧着水，竹篮里是刚买的菜，坛子里插一枝应时的花
    { /* 往舱里靠一些，划船时从后头望得见炉口的火和壶嘴的热气 */ const x = STOVE[0], z = STOVE[1]; gb.add(lathe([[0.1, 0], [0.13, 0.03], [0.15, 0.16], [0.135, 0.24], [0.11, 0.24], [0.1, 0.17]], 16), mat(x, 0.07, z), C('#b05a34'), { stroke: 0.3, snow: 4 }); gb.add(prim.cyl(12), mat(x, 0.27, z, 0, 0, 0, 0.1, 0.03, 0.1), C('#ff7a2c'), { emis: 1.4, stroke: 0, snow: 4 }); gb.add(prim.box(), mat(x - 0.02, 0.16, z + 0.135, -0.1, 0, 0, 0.09, 0.07, 0.03), C('#ff8a38'), { emis: 1.3, stroke: 0, snow: 4 }); gb.add(blob([el(x, 0.4, z, 0.125, 0.095, 0.125, 0.03), limb([x + 0.1, 0.4, z], [x + 0.2, 0.48, z], 0.025, 0.014, 0.03)], 0.022, () => [1, 1, 1]), mat(), C('#4a4038'), soft); gb.add(prim.sphere(8, 5), mat(x, 0.505, z, 0, 0, 0, 0.022), C('#8a6a40'), soft); gb.add(new THREE.TorusGeometry(0.11, 0.009, 5, 18, Math.PI), mat(x, 0.45, z, 0, 0.3, 0), C('#8a6a40'), soft); this.spout = V3(x + 0.2, 0.52, z); } yield;
    { const x = -0.62, z = 2.28; const r = rng(4); for (let k = 0; k < 6; k++) for (let i = 0; i < 18; i++) { const f = q => { const a = q / 18 * TAU, R = 0.13 + k * 0.012; return V3(x + Math.cos(a) * R, 0.09 + k * 0.03, z + Math.sin(a) * R); }; stick(gb, f(i), f(i + 1), 0.017, 0.017, C((i + k) % 2 ? '#c49c5c' : '#a07c42'), { n: 4, ...soft }); } gb.add(new THREE.TorusGeometry(0.17, 0.012, 5, 20, Math.PI), mat(x, 0.24, z, 0, 0.7, 0), C('#a07c42'), soft); for (let i = 0; i < 7; i++) gb.add(prim.sphere(8, 6), mat(x + r.range(-0.1, 0.1), 0.27, z + r.range(-0.1, 0.1), 0, 0, 0, 0.05), C(r.pick(['#e8903c', '#e8a040', '#d86a2c'])), soft); } yield;
    // 缆绳、舷杆、葫芦
    for (let k = 0; k < 3; k++) for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, a2 = (i + 1) / 16 * TAU, R = 0.17 - k * 0.03, y = 0.47 + k * 0.034; stick(gb, V3(0.36 + Math.cos(a) * R, y, 3.1 + Math.sin(a) * R), V3(0.36 + Math.cos(a2) * R, y, 3.1 + Math.sin(a2) * R), 0.02, 0.02, C(i % 2 ? '#c0a468' : '#a48a54'), { n: 5, ...soft }); } yield;
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = -0.8 + i * 0.46; stick(gb, V3(s * 1.02, 0.42, z), V3(s * 1.05, 0.84, z), 0.017, 0.015, C('#b48c50'), { n: 5, ...dry }); if (i < 5) stick(gb, V3(s * 1.05, 0.82, z), V3(s * 1.05, 0.82, z + 0.46), 0.018, 0.018, C('#b48c50'), { n: 5, ...dry }); } yield;
    gb.add(blob([el(1.1, 0.62, 0.9, 0.065, 0.075, 0.065, 0.03), el(1.1, 0.74, 0.9, 0.042, 0.045, 0.042, 0.03)], 0.018, () => [1, 1, 1]), mat(), C('#d89c48'), soft); yield;
    { /* 伞插：竹筒、木座、搭到船舷上的横木和缠绳 */ const { F, L } = STAND, bam = { stroke: 0.5, snow: 2 }, c = C('#a98a4e'), p = along(0.53); stick(gb, F, along(L), 0.04, 0.036, c, { n: 10, ...bam }); for (const k of [0.3, 0.62, 0.9]) stick(gb, along(k - 0.007), along(k + 0.007), 0.044, 0.044, C('#8a6c3a'), { n: 10, ...bam }); stick(gb, along(L), along(L + 0.002), 0.029, 0.029, C('#1c140c'), { n: 10, stroke: 0, snow: 4 });
      gb.add(prim.box(), mat(F.x, F.y + 0.035, F.z, 0, 0, 0, 0.2, 0.08, 0.2), C('#7a5636'), { stroke: 2.4, snow: 0.6 }); stick(gb, V3(p.x + 0.07, p.y + 0.02, p.z + 0.05), V3(-1.0, 0.59, p.z + 0.05), 0.026, 0.028, C('#86602f'), { n: 7, ...bam }); for (const k of [-0.03, -0.01, 0.01, 0.03]) { const a = along(0.55 + k); stick(gb, a, a.clone().addScaledVector(STAND.D, 0.014), 0.05, 0.05, C('#cdb688'), { n: 9, ...bam }); } for (const k of [-0.025, 0, 0.025]) gb.add(new THREE.TorusGeometry(0.072, 0.009, 5, 14), mat(-0.985, 0.57, p.z + 0.05 + k, 0, 0, 0), C('#cdb688'), bam); } yield;
    /* 船头搭一条横板，两头搁在船舷上用绳缠住：鸬鹚歇在这儿 */
    gb.add(prim.box(), mat(0, 0.892, -3.25, 0, 0, 0, 1.44, 0.045, 0.2), C('#8a6238'), { stroke: 2.5, snow: 0.45 }); for (const s of [-1, 1]) for (const q of [-0.05, 0, 0.05]) stick(gb, V3(s * (0.64 + q * 0.3), 0.922, -3.25 - 0.11), V3(s * (0.64 + q * 0.3), 0.922, -3.25 + 0.11), 0.011, 0.011, C('#b89a62'), { n: 5, ...soft }); yield;
    this.hull = add(gb.build()); this.hull.renderOrder = 0.3; this.hull.material = variant(sm, 'HULL'); const crew = this.crewMat = variant(variant(sm, 'HULL'), 'CREW'); // 先船壳，再隔水面，再水
    yield;
    { /* 舱里的隔水面：只占深度、不着色，水就画不进船里 */ const U = 40, pos = [], ix = []; for (let j = 0; j <= U; j++) { const t = (j / U * 2 - 1) * 0.915, k = clamp((WL + 0.10 - keel(t)) / (sheer(t) - keel(t))), s = Math.pow(k, 1 / 2.3), x = Math.max(0, hw(t) * Math.sin(s * Math.PI / 2) * (1 + 0.05 * s) - 0.012); pos.push(-x, 0, -t * 4, x, 0, -t * 4); if (j < U) { const a = j * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); this.plug = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })); this.plug.position.y = WL + 0.12; /* 比船最沉、最晃时的水位还高一点 */ this.plug.renderOrder = 0.4; this.plug.layers.set(1); this.plug.castShadow = false; this.tilt.add(this.plug); } yield;
    // 灯：船头一盏，篷后左右各一盏小的
    this.lantern = new THREE.Group(); this.lantern.position.set(0, 2.24, -4.08); this.tilt.add(this.lantern); const lg = lanternGeo(); lg.translate(0, -0.42, 0); add(lg, this.lantern); this.lampPos = V3(); this.cabin = V3(); yield;
    this.small = [-0.7, 0.7].map(x => { const g = new THREE.Group(); g.position.set(x, 1.28, zB + 0.1); this.tilt.add(g); const q = lanternGeo('#ff9a4a', 0.5); q.translate(0, -0.2, 0); add(q, g); return g; }); yield;
    // 坛中的荷（夏天才有）放在船尾左侧，离猫远远的
    // 狸花猫：睡在篷顶的蒲垫上
    /* 猫的席子：篷顶左侧搭一块平平的小竹架，几根短脚顺着篷的弧落下去撑着 */
    this.catSeat = new THREE.Group(); this.catSeat.position.set(...SHELF); this.tilt.add(this.catSeat); { const b = new GeoBuilder(), r = rng(5), bam = { stroke: 0.5, snow: 4.7 }, L = 0.8; for (let i = 0; i < 12; i++) { const x = -0.36 + i * 0.0655; stick(b, V3(x, 0, -L / 2 + r.range(-0.012, 0.012)), V3(x, 0, L / 2 + r.range(-0.012, 0.012)), 0.019, 0.017, C(r.pick(['#b8945a', '#a88448', '#c2a066'])), { n: 6, ...bam }); } for (const z of [-0.29, 0.29]) { stick(b, V3(-0.4, -0.034, z), V3(0.4, -0.034, z), 0.019, 0.019, C('#94703c'), { n: 6, ...bam }); for (const [x0, x1] of [[-0.34, -0.37], [-0.12, -0.13], [0.34, 0.35]]) { /* 脚一直落到篷面上，略微扎进篾里，脚跟缠一圈绳 */ const wz = SHELF[2] + z, mid = wz > -0.12 && wz < 0.78, R = mid ? 1.02 : 0.985, H = mid ? 1.315 : 1.27, y = 0.36 + H * Math.sqrt(1 - ((SHELF[0] + x1) / R) ** 2) - SHELF[1]; if (y > -0.03) continue; stick(b, V3(x0, -0.02, z), V3(x1, y - 0.02, z), 0.017, 0.019, C('#94703c'), { n: 6, ...bam }); stick(b, V3(x1, y - 0.005, z), V3(x1, y + 0.022, z), 0.027, 0.025, C('#6e5230'), { n: 7, ...bam }); } }
      for (let k = 0; k < 7; k++) b.add(new THREE.TorusGeometry(0.03 + k * 0.047, 0.026, 5, 30), mat(0, 0.028, 0, Math.PI / 2, 0, 0, 1, 1, 0.7), C(k % 2 ? '#c8a868' : '#b8945a'), { ...soft, snow: 4.7 }); add(b.build(), this.catSeat); } yield;
    this.pet = new Cat(); this.cat = this.pet.g; this.cat.scale.setScalar(1.35); /* 大个子的狸花猫：肩高约三十四厘米 */; this.tilt.add(this.cat); yield* this.pet.build(); yield;
    // 舱口的小猫窝：藤编的圈，里头一只软垫；入冬添一圈厚绒、一条小毯子
    { const b = new GeoBuilder(), [X, Z] = NEST, D = DECK - 0.07, r = rng(8); for (let k = 0; k < 5; k++) for (let i = 0; i < 26; i++) { const f = q => { const a = q / 26 * TAU, R = 0.37 + k * 0.014, dip = Math.cos(a - 1.2) > 0.72 ? 0.5 : 1; return V3(X + Math.cos(a) * R, D + 0.09 + k * 0.036 * dip, Z + Math.sin(a) * R); }; stick(b, f(i), f(i + 1), 0.022, 0.022, C((i + k) % 2 ? '#c8a060' : '#a07c42'), { n: 5, ...soft }); } b.add(blob([el(X, D + 0.12, Z, 0.35, 0.055, 0.35, 0.03)], 0.03, (x, y, z) => { const c = (Math.floor(x * 9 + 40) + Math.floor(z * 9)) & 1; return rgb(c ? '#e8dcc0' : '#8aa0ac'); }, { snow: 4 }), mat(), C('#ffffff'), soft); add(b.build());
      const w = new GeoBuilder(); for (let i = 0; i < 54; i++) { const a = i / 54 * TAU, dip = Math.cos(a - 1.2) > 0.72 ? D + 0.16 : D + 0.22; w.add(prim.sphere(7, 5), mat(X + Math.cos(a) * 0.375 + r.range(-0.02, 0.02), dip + r.range(-0.02, 0.03), Z + Math.sin(a) * 0.375 + r.range(-0.02, 0.02), 0, 0, 0, r.range(0.055, 0.08)), C(r.pick(['#fff8ea', '#f4e8d4', '#fbf0de'])), soft); } w.add(blob([el(X, D + 0.14, Z, 0.35, 0.045, 0.35, 0.03)], 0.03, (x, y, z) => rgb(Math.sin(x * 60) * Math.sin(z * 60) > 0.2 ? '#fff4e0' : '#f0dfc4'), { snow: 4 }), mat(), C('#ffffff'), soft); this.plush = add(w.build()); this.plush.visible = false; }
    // 舟子
    this.man = new THREE.Group(); this.man.position.set(-0.05, 0.45, 2.95); this.tilt.add(this.man); yield;
    { const robe = rgb('#4f6a86'), dark = rgb('#3c5470'), sash = rgb('#8a3a28'), skin = rgb('#d8a884'), white = rgb('#e8dfcc'), hair = rgb('#cfc8bc'); const P = [limb([0, 0.95, 0], [0, 1.2, -0.01], 0.17, 0.165, 0.08), el(0, 1.24, 0, 0.215, 0.09, 0.13, 0.08), limb([0, 0.88, 0], [0, 0.14, 0.02], 0.17, 0.235, 0.08), el(0.11, 0.07, -0.08, 0.08, 0.07, 0.15, 0.05), el(-0.11, 0.07, 0.04, 0.08, 0.07, 0.15, 0.05), limb([0, 1.3, 0], [0, 1.4, -0.01], 0.06, 0.055, 0.03), el(0, 1.5, -0.015, 0.098, 0.12, 0.108, 0.02), el(0, 1.49, -0.12, 0.018, 0.022, 0.02, 0.02), limb([0, 1.42, -0.09], [0, 1.3, -0.12], 0.04, 0.012, 0.03)];
      add(blob(P, 0.026, (x, y, z) => { if (y > 1.36) { if (z < -0.055 && y < 1.44) return hair; return y > 1.56 || z > 0.03 ? hair : skin; } if (z < -0.095 && y > 1.27 && Math.abs(x) < 0.05) return hair; if (y < 0.1) return rgb('#3a2c22'); if (y > 0.87 && y < 0.97) return sash; const lap = z < 0 && Math.abs(x + (y - 1.15) * 0.45) < 0.028 && y > 0.95; return lap ? white : y < 0.16 ? dark : robe; }, { snow: 4.58, stroke: 0.15 }), this.man).material = crew;
      const h = new GeoBuilder(); h.add(lathe([[0.5, 0], [0.47, 0.02], [0.24, 0.17], [0.08, 0.3], [0, 0.34]], 30), mat(0, 1.56, 0), C('#c09a5c'), { stroke: 0.5, snow: 4.9, shade: v => 0.86 + 0.2 * Math.abs(Math.sin(Math.atan2(v.z, v.x) * 15)) }); for (const q of [0.5, 0.33, 0.16]) h.add(new THREE.TorusGeometry(q, 0.011, 4, 30), mat(0, 1.56 + (0.5 - q) * 0.66, 0, Math.PI / 2), C('#8a6a38'), { snow: 4.9 }); this.hat = add(h.build(), this.man); this.hat.material = crew;
      const c = new GeoBuilder(); const r = rng(6); for (let l = 0; l < 3; l++) for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + l; const y = 1.34 - l * 0.36, R = 0.17 + l * 0.08; stick(c, V3(Math.cos(a) * R, y, Math.sin(a) * R * 0.85), V3(Math.cos(a) * (R + 0.16), y - 0.5, Math.sin(a) * (R + 0.16) * 0.85), 0.03, 0.045, C(r.pick(['#8a7040', '#a08448', '#786038'])), { n: 3, stroke: 0.4, snow: 4.55 }); } this.cape = add(c.build(), this.man); this.cape.material = crew; this.cape.visible = false;
      // 臂：上臂、前臂各一段，每帧由肩弯到手；手固定在橹柄上，永远握得住
      const part = (r0, r1, L, cuff) => blob([limb([0, 0, 0], [0, L, 0], r0, r1, 0.03)], 0.022, (x, y) => cuff && y > L - 0.035 ? white : robe, { snow: 4 }), U = part(0.078, 0.066, ARM), F = part(0.066, 0.056, ARM - 0.02, 1);
      this.arms = [-1, 1].map(sd => ({ sd, u: add(U), f: add(F), el: V3(), at: V3() }));
      const fist = blob([el(0, 0, 0, 0.046, 0.046, 0.046, 0.02), ...[-0.033, -0.011, 0.011, 0.033].map(y => el(0.022, y, -0.03, 0.026, 0.0125, 0.024, 0.008)), limb([-0.03, 0.01, -0.02], [0.004, 0.045, -0.043], 0.014, 0.011, 0.01)], 0.0095, () => skin, { snow: 4 });
    // 橹：支在船尾，柄伸到舟子身侧
    this.oar = new THREE.Group(); this.oar.position.set(0.14, 1.02, 3.95); this.tilt.add(this.oar);
      const top = V3(0.34, 0.6, -1.2), d = this.oarD = top.clone().normalize(), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d), b = new GeoBuilder(); stick(b, top.clone().addScaledVector(d, 0.05), d.clone().multiplyScalar(-2.85), 0.024, 0.036, C('#8a6238'), { stroke: 4.4, snow: 4 }); b.add(prim.box(), new THREE.Matrix4().compose(d.clone().multiplyScalar(-3), q, V3(0.17, 1.05, 0.035)), C('#8a6238'), { stroke: 4.4, snow: 4 }); b.add(new THREE.TorusGeometry(0.045, 0.013, 5, 12), new THREE.Matrix4().compose(V3(), q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI / 2)), V3(1, 1, 1)), C('#c8a868'), dry); add(b.build(), this.oar).material = crew;
      for (const a of this.arms) { a.grip = top.clone().addScaledVector(d, a.sd < 0 ? -0.07 : -0.3); const m = add(fist, this.oar); m.position.copy(a.grip); m.quaternion.copy(q); if (a.sd < 0) m.rotateY(2.6); } }
    this.initGuests(add); yield;
    this.pos = this.root.position; this.yaw = 0; this.speed = 0; this.turn = 0; this.vel = V3(); this.phase = 0; this.rowing = 0; this.lift = 0; this.bank = 0; this.maxSpeed = 7; yield;
  }
  /** 会慢慢留在船上的东西。每件都能碰出自己的声音 */
  initGuests(add) {
    const G0 = this.guests = {}; const put = (id, g, x, y, z, s = 1, ry = 0) => { g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = ry; g.traverse(o => { if (o.isMesh) o.renderOrder = 2; }); g.visible = false; this.tilt.add(g); G0[id] = { g, s, y, k: 0, on: false }; };
    { const b = new GeoBuilder(), r = rng(8); for (let i = 0; i < 70; i++) { const a = r.range(0.35, 2.8), z = r.range(-0.8, 1.5); b.add(prim.sphere(5, 3), mat(Math.cos(a) * 1.03, 0.37 + Math.sin(a) * 1.36, z, r(), r() * 6, a - 1.57, 0.045, 0.006, 0.032), C(r.pick(['#ffc4d2', '#ffe6ea', '#f8a4bc'])), { stroke: 0, snow: 0 }); } const g = new THREE.Group(); add(b.build(), g); put('petals', g, 0, 0, 0); }
    put('snowman', make.snowman(), -0.4, 0.45, -2.95, 1.25, 2.6);
    { const g = new THREE.Group(), b = new GeoBuilder(); b.add(lathe([[0.07, 0], [0.13, 0.05], [0.15, 0.16], [0.1, 0.27], [0.07, 0.3], [0.085, 0.33]], 16), mat(), C('#5c4632'), { stroke: 0.3, snow: 4 }); add(b.build(), g); const L = lotusPads([{ x: 0.1, z: 0.04, s: 0.28, h: 1.05, pot: 1 }, { x: -0.1, z: -0.06, s: 0.21, h: 0.72, pot: 1 }]); g.add(L); const f = make.bud(); f.position.set(-0.03, 0.98, 0.1); g.add(f); put('leaf', g, -0.66, 0.07, 1.82, 0.8); g.userData.handles = null; }
    put('umbrella', make.umbrella(), 0, 0, 0, 0.86); { const q = G0.umbrella; /* 伞柄长 0.95，下端插进筒里一拃 */ q.p1 = along(STAND.L - 0.14 + 0.95 * q.s); q.r1 = new THREE.Quaternion().setFromUnitVectors(UP, STAND.D).multiply(new THREE.Quaternion().setFromAxisAngle(UP, 0.4)); q.p0 = V3(0.62, 0.52, -2.15); q.r0 = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3(0.1, 0.5, -0.86).normalize()); q.on = true; q.k = 1; q.u = 0; q.want = 0; q.g.visible = true; } { /* 落下来的那颗星，养在一碗清水里 */ const g = new THREE.Group(), b = new GeoBuilder(), o = { stroke: 0.15, snow: 4 }; b.add(lathe([[0, 0], [0.042, 0], [0.044, 0.012], [0.07, 0.03], [0.092, 0.06], [0.1, 0.088], [0.094, 0.088], [0.085, 0.06], [0.06, 0.03], [0, 0.022]], 22), mat(), C('#a9bfae'), { ...o, shade: v => 0.82 + 2.2 * v.y }); b.add(prim.cyl(20), mat(0, 0.066, 0, 0, 0, 0, 0.085, 0.003, 0.085), C('#35525c'), { stroke: 0, snow: 4 }); add(b.build(), g); put('star', g, -0.09, 0.446, -2.86); }
  }
  welcome(id, instant) { const q = this.guests[id]; if (!q || q.on) return false; q.on = true; q.k = instant ? 1 : 0; q.g.visible = true; return true; }
  get fwd() { return V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  place(x, z, yaw = 0) { this.pos.set(x, 0, z); this.yaw = yaw; this.speed = 0; this.turn = 0; this.lift = 0; }
  /** 两臂：肩在身上，手在橹上，肘往外往下弯 */
  reach() {
    this.man.updateMatrix(); this.oar.updateMatrix(); for (const a of this.arms) {
      const S = a.at.set(a.sd * 0.19, 1.2, 0).applyMatrix4(this.man.matrix), H = VA.copy(a.grip).applyMatrix4(this.oar.matrix), D = VB.subVectors(H, S), L = D.length(), k = Math.max(1, L / (ARM * 1.96)), l = ARM * k; D.divideScalar(L); H.addScaledVector(D, -0.02);
      const P = VC.set(a.sd * 0.75, -1, 0.35).applyQuaternion(this.man.quaternion); P.addScaledVector(D, -P.dot(D)).normalize(); a.el.copy(S).addScaledVector(D, L / 2).addScaledVector(P, Math.sqrt(Math.max(0, l * l - L * L / 4)));
      for (const [m, p, e] of [[a.u, S, a.el], [a.f, a.el, H]]) { m.position.copy(p); VB.subVectors(e, p); const n = VB.length(); m.quaternion.setFromUnitVectors(UP, VB.divideScalar(n)); m.scale.set(1, n / ARM, 1); }
    }
  }
  /** steer: 目标航向(弧度)|null, thr: 0..1 */
  nudge(v) { this.nv = (this.nv || 0) + v * 0.035; }
  update(dt, t, { steer, thr, terrain, water, drift = 0.35, blockers = [], own = false, helm = 0, soft = false }) { // own：有人在掌舵，船头只听他的
    const target = thr < 0 ? thr * this.maxSpeed * 0.62 : Math.max(thr * this.maxSpeed, drift);
    const push = own && thr > 0 && target > this.speed; this.speed = damp(this.speed, target, push ? 0.8 : thr > 0 ? 0.55 : thr < 0 ? 0.9 : 0.4, dt); if (push) /* 有人撑一篙：起步就走，再慢慢加到顶 */ this.speed = Math.min(target, this.speed + (this.speed < 0 ? 5 : 2.4 * smooth(4.2, 1.2, this.speed)) * dt);
    if (own && thr < 0 && this.speed > target) /* 往后撑：先稳稳刹住，再退起来，一两秒就到顶 */ this.speed = Math.max(target, this.speed - (this.speed > 0 ? 1.9 : 1.1) * dt);
    const nb = this.nimble || 0, TR = 0.28 + 0.16 * nb; /* 洞里水道窄，舵灵一些 */ if (own && steer != null) { /* 掌舵：打多少舵就按多快匀速转。船身八米长，每秒至多十六度，拐的是大弯 */ const d = angDiff(this.yaw, steer), w = helm ? -helm : clamp(d * 3, -1, 1); this.turn = damp(this.turn, w * TR, (helm ? 8 : 6) + 3 * nb, dt); } else if (steer != null) { const d = angDiff(this.yaw, steer); this.turn = soft ? damp(this.turn, clamp(d * 0.58, -0.165, 0.165), 1.5, dt) : damp(this.turn, clamp(d * 0.9, -0.28, 0.28), 2.2, dt); } else this.turn = damp(this.turn, 0, 5, dt);
    this.yaw += this.turn * dt; const f = this.fwd; const v = this.speed * dt; let nx = this.pos.x + f.x * v, nz = this.pos.z + f.z * v; this.hit = 0;
    if (terrain && this.lift < 0.5) {
      const Z = this.gz ??= { k: 0, x: 0, z: 0 }; if (Z.k > 0.01) { /* 刚擦过壁：先把往壁里去的那份劲卸掉，贴着滑，才不会一下走一下停 */ const q = Math.max(0, -(f.x * Z.x + f.z * Z.z) * Math.sign(v)) * Math.abs(v) * Z.k; nx += Z.x * q; nz += Z.z * q; Z.k = Math.max(0, Z.k - dt * 2.5); }
      // 沿岸轻轻推开，绝不“撞停”
      const sg = this.speed < -0.2 ? -1 : 1, px = nx + f.x * 3 * sg, pz = nz + f.z * 3 * sg; /* 倒着走时看船尾 */ for (const [qx, qz, w] of [[nx, nz, 1], [px, pz, 0.8]]) { const h = terrain.height(qx, qz); if (h > -1.1) { const n = terrain.normal(qx, qz, 2.5); const k = clamp((h + 1.1) * 0.9, 0, 1) * 6 * dt * w; const l = Math.hypot(n.x, n.z) || 1; const ux = n.x / l, uz = n.z / l, q = -sg * (f.x * ux + f.z * uz), bk = q > 0 ? q * (1 - q * q) * sg : 0; /* 斜着靠岸只往旁边让，不往回拽：船速才不忽快忽慢 */ nx += (ux + f.x * bk) * k; nz += (uz + f.z * bk) * k; this.hit = Math.max(this.hit, clamp(h + 1.1)); const away = Math.atan2(-n.x, -n.z); if (!own) this.yaw += clamp(angDiff(this.yaw, away), -1, 1) * 0.35 * dt * clamp(h + 1.1); } }
      if (terrain.height(nx, nz) > -0.45) { nx = this.pos.x; nz = this.pos.z; const n = terrain.normal(nx, nz, 3), l = Math.hypot(n.x, n.z) || 1, ax = n.x / l, az = n.z / l, into = Math.max(0, -sg * (f.x * ax + f.z * az)), av = Math.abs(v), cap = Math.max(2.2, this.maxSpeed * (1 - Math.max(0, into - 0.2) / 0.8)); /* 斜斜蹭过去不减速，船头真冲着岸才慢 */ /* 擦着浅滩：只卸掉往岸上去的劲，顺岸的照走 */ if (Math.abs(this.speed) > cap) this.speed = damp(this.speed, cap * sg, 3, dt); const r = Z.k > 0.01 ? 1 - Math.exp(-14 * dt) : 1, gx = lerp(Z.x, ax, r), gz = lerp(Z.z, az, r), gl = Math.hypot(gx, gz) || 1; Z.x = gx / gl; Z.z = gz / gl; Z.k = 1; const tx = f.x * v + ax * into * av, tz = f.z * v + az * into * av; for (const [q, o] of [[1, 1.5], [0.9, 2.6], [0.7, 3.4], [0.4, 3], [0, 1.5]]) { nx = this.pos.x + tx * q + ax * o * dt; nz = this.pos.z + tz * q + az * o * dt; if (terrain.height(nx, nz) <= -0.4) break; } }
    }
    for (const b of blockers) { const dx = nx - b.x, dz = nz - b.z, d = Math.hypot(dx, dz), R = b.r + 1.4; if (d < R && d > 0.01) { nx = b.x + dx / d * R; nz = b.z + dz / d * R; this.hit = 0.5; } }
    this.pos.x = nx; this.pos.z = nz;
    /* 船头落了只大鸟，轻轻沉一沉 */ this.nv = ((this.nv || 0) - (this.nod || 0) * 14 * dt) * Math.exp(-2.2 * dt); this.nod = (this.nod || 0) + this.nv * dt;
    // 起伏
    const bob = Math.sin(t * 1.05) * 0.045 + Math.sin(t * 1.7 + 1) * 0.02; this.pos.y = bob - WL + this.lift; G.uDraft.value = -this.pos.y; this.plug.visible = this.lift < 0.05;
    this.bank = damp(this.bank, -this.turn * 0.12 * Math.min(1, this.speed / 4), 2, dt);
    this.root.rotation.y = this.yaw; this.tilt.rotation.z = Math.sin(t * 0.8) * 0.018 + this.bank; this.tilt.rotation.x = Math.sin(t * 0.93 + 2) * 0.012 + this.speed * 0.0022 + (this.pitch || 0) - (this.nod || 0);
    // 摇橹
    this.rowing = damp(this.rowing, Math.abs(thr) > 0.05 ? 1 : 0, 1.6, dt); this.phase += dt * (1.3 + this.speed * 0.18) * (0.15 + this.rowing); const s = Math.sin(this.phase); { const n = Math.floor(this.phase / Math.PI - 0.5); if (n !== this.beat) { this.beat = n; if (this.rowing > 0.3) this.onBeat?.(n & 1 ? 1 : -1, Math.PI / ((1.3 + this.speed * 0.18) * (0.15 + this.rowing))); } } /* 橹摇到头，往回带 */
    const go = 0.2 + this.rowing, sw = Math.cos(this.phase); this.oar.quaternion.setFromAxisAngle(UP, s * 0.085 * go).multiply(QT.setFromAxisAngle(this.oarD, sw * 0.3 * this.rowing)); this.man.rotation.set(-0.03 - 0.03 * this.rowing * sw, -0.75 + s * 0.13 * go, -s * 0.05 * go); this.reach();
    const gu = this.gs = damp(this.gs || 0, this.gust || 0, 3, dt), A0 = G.uAir.value, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), ak = 0.42 * gu + 0.2 * G.uAirK.value, wx = (cy * A0.x - sy * A0.y) * ak, wz = (sy * A0.x + cy * A0.y) * ak; /* 灯往下风处歪 */ this.lantern.rotation.set(Math.sin(t * 1.3) * (0.08 + 0.1 * gu) - this.speed * 0.012 - wz, 0, Math.sin(t * 1.02 + 1) * 0.1 - this.turn * 0.25 + wx); this.pet.update(dt, t); this.plush.visible = this.pet.env.snow > 0.2; this.small.forEach((g, i) => g.rotation.set(Math.sin(t * 1.5 + i * 2) * (0.09 + 0.12 * gu) - wz * 0.8, 0, Math.sin(t * 1.2 + i) * 0.1 - this.turn * 0.2 + wx * 0.8));
    // 涟漪
    if (water && this.lift < 0.25) {
      this.wt = (this.wt || 0) + dt; if (this.wt > 1 / 30) { this.wt = 0; const k = this.speed / 7; if (k > 0.03) { water.drop(nx + f.x * 3.5, nz + f.z * 3.5, 0.85, 0.028 * k + 0.004); water.drop(nx - f.x * 3.2, nz - f.z * 3.2, 0.9, -0.03 * k); }
        if (this.rowing > 0.3 && Math.abs(s) > 0.86) { const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw); water.drop(nx - f.x * 5.2 + rx * s * 0.8, nz - f.z * 5.2 + rz * s * 0.8, 0.5, 0.07 * this.rowing); } }
    }
    // 来客轻轻呼吸；应时的客人（雪人、荷、伞、花瓣）随季节来去
    for (const id in this.guests) { const q = this.guests[id]; if (!q.on) continue; const wk = q.want ?? 1; if (id === 'umbrella') { /* 伞一直在船上：雨来举起、插进竹筒撑开，雨停合拢、拔出来靠回船头 */ q.u = clamp(q.u + (wk > 0.5 ? dt : -dt) / 3.4); const mv = smooth(0, 0.42, q.u), dn = 0.3 * (mv - smooth(0.4, 0.58, q.u)), op = smooth(0.56, 1, q.u); q.j = (q.j || 0) * Math.exp(-dt * 3); q.g.userData.fold(op * (1 - 0.12 * q.j * Math.abs(Math.sin(t * 9)))); q.g.position.lerpVectors(q.p0, q.p1, mv); q.g.position.addScaledVector(STAND.D, dn); /* 先举到筒口上方，再顺着插下去 */ q.g.position.y += 0.3 * Math.sin(mv * Math.PI); q.g.quaternion.slerpQuaternions(q.r0, q.r1, mv); continue; } q.k = damp(q.k, wk, id === 'leaf' && q.k > 0.05 ? 0.07 : wk < 0.5 ? 0.5 : 1.6, dt); q.g.visible = q.k > 0.02; if (!q.g.visible) continue; q.j = (q.j || 0) * Math.exp(-dt * 3); const e = q.s * Math.max(0.01, q.k) * (1 + 0.02 * Math.sin(t * 2.2 + q.y * 5)); if (id === 'snowman') q.g.scale.set(q.s * (0.55 + 0.45 * q.k), q.s * q.k, q.s * (0.55 + 0.45 * q.k)); /* 雪人是慢慢化的，不是缩小 */ else if (id === 'star') q.g.scale.setScalar(e); /* 一碗水，稳稳放着 */ else { q.g.scale.set(e, e * (1 + q.j * 0.3 * Math.sin(t * 22)), e); q.g.position.y = q.y + q.j * 0.16 * Math.abs(Math.sin(t * 7)); } }
    this.root.updateMatrixWorld(); this.lampPos.set(0, -0.4, 0).applyMatrix4(this.lantern.matrixWorld); this.cabin.set(0.1, 1.05, 0.9).applyMatrix4(this.tilt.matrixWorld);
  }
  dispose() {}
}

/** 渔舟 / 他舟 */
/** 别的船船头那盏小纸灯的灯心：光就从这里发出来 */
export const BOWL = V3(0.13, 1.85, -2.78);
export function smallBoat(seed = 1, { canopy = true, man = false, lamp = true } = {}) {
  const { gb } = hullGeo(6, 0.8, C('#3c2e24')); const r = rng(seed);
  gb.add(prim.box(), mat(0, 0.05, 0, 0, 0, 0, 1.2, 0.05, 4), C('#4a3a2a'), { stroke: 0.8 });
  if (canopy) { const N = 10, z0 = -0.5, z1 = 1.5; for (let i = 0; i < N; i++) { const a = i / N * Math.PI, a2 = (i + 1) / N * Math.PI, p = V3(Math.cos(a) * 0.82, 0.36 + Math.sin(a) * 1.05, 0), q = V3(Math.cos(a2) * 0.82, 0.36 + Math.sin(a2) * 1.05, 0), m = p.clone().add(q).multiplyScalar(0.5); gb.add(prim.box(), mat(m.x, m.y, (z0 + z1) / 2, 0, 0, Math.atan2(q.y - p.y, q.x - p.x), p.distanceTo(q) * 1.06, 0.04, z1 - z0), C(i % 2 ? '#5c482e' : '#6b5434'), { stroke: 1, snow: 4 }); } }
  stick(gb, V3(0, 0.6, -2.3), V3(0.1, 2.2, -2.5), 0.035, 0.025, C('#3c2e24')); if (lamp) { stick(gb, V3(0.1, 2.18, -2.5), V3(0.13, 2.26, -2.82), 0.018, 0.012, C('#3c2e24')); lantern(gb, 0.13, 2.24, -2.78, 0.88, -1.2, '#f0b878'); }
  if (man) { gb.add(lathe([[0.34, 0], [0.3, 0.3], [0.2, 0.7], [0.08, 0.82]], 10), mat(0, 0.3, 1.9), C('#6a5a40'), { stroke: 0.7 }); gb.add(lathe([[0.46, 0], [0.22, 0.15], [0, 0.3]], 14), mat(0, 1.08, 1.9), C('#9a8050'), { stroke: 0.6 }); }
  const g = new THREE.Group(); g.add(new THREE.Mesh(gb.build(), solidMaterial())); g.rotation.y = r() * TAU; return g;
}
