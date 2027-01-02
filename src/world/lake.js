import * as THREE from 'three';
import { GeoBuilder, C, TAU, mat, prim, rng, smooth, clamp } from '../core/util.js';
import { G, solidMaterial } from '../core/glsl.js';
import { CELL, cx, way, height } from './river.js';
import { Z0, GR, WOODS, box, sub, post, hip, rail, bench, fringe, lantern } from './timber.js';
import { dougong } from './bracket.js';
import { lotusPads, lotusFlowers } from './flora.js';

/**
 * 星湖上的陈设，取意西湖：三座水中石灯，遥遥站成一个三角（三潭印月的三塔相距六十来米）；
 * 靠右岸一座六角水榭，一道折桥连着岸。湖面要空，就这几样。
 */
const LAMPS = [[2546, -9.5, 0.2], [2602, -12, 0.75], [2573, 12.5, 1.3]]; // 沿河、离航线（正右负左）、朝向
const PAV = { s: 2652, d: 27 };
const once = {}, memo = (k, f) => once[k] ??= f();

/** 水中石灯：出水两米。覆莲台、六面透空的灯室、二十四道瓦棱的伞盖，顶上一颗莲苞 */
const stoneGeo = () => memo('stone', () => {
  const b = new GeoBuilder(), r = rng(7), S = (v, o = 0) => C('#a8a297').lerp(C('#6e7862'), o).multiplyScalar(v), O = { stroke: 0.85, snow: 1 }, wet = v => clamp(0.5 + v.y * 1.1, 0.5, 1); // 贴水的一截常年湿着，颜色深
  const hex = (y, h, R, c, o = {}) => b.add(prim.cyl(6), mat(0, y + h / 2, 0, 0, 0, 0, R, h, R), c, { ...O, shade: wet, ...o });
  hex(-3.5, 3.56, 0.44, S(0.7, 0.5)); hex(0.05, 0.1, 0.6, S(0.82, 0.35)); hex(0.15, 0.13, 0.78, S(0.95, 0.15)); hex(0.28, 0.06, 0.68, S(1.02)); hex(0.34, 0.06, 0.58, S(0.98));
  /* 灯室：六根角柱，上下一道框，每面开一扇长窗 */ const R = 0.49, A = R * Math.cos(Math.PI / 6); hex(0.4, 0.15, R, S(1)); hex(1.08, 0.13, R, S(0.96));
  for (let i = 0; i < 6; i++) { const m = i / 6 * TAU, q = sub(b, Math.sin(m) * A, 0, Math.cos(m) * A, m); for (const s of [-1, 1]) box(q, s * 0.172, 0.81, -0.035, 0.146, 0.56, 0.08, S(r.range(0.93, 1.05), r.range(0, 0.15)), O); box(q, 0, 0.56, -0.02, 0.2, 0.05, 0.1, S(1.05), O); box(q, 0, 1.065, -0.02, 0.2, 0.05, 0.1, S(0.9), O); }
  /* 伞盖 */ const N = 96, K = [[0.06, 1.755], [0.2, 1.735], [0.36, 1.67], [0.54, 1.56], [0.72, 1.43], [0.87, 1.325], [0.93, 1.29]], pos = [], idx = [], g = new THREE.BufferGeometry(), M = K.length;
  for (let i = 0; i <= N; i++) { const t = i / N * TAU, rib = Math.abs(Math.cos(t * 12)) ** 0.7; K.forEach(([x, y]) => pos.push(Math.sin(t) * x * (1 + 0.02 * rib * x), y + (0.062 * rib - 0.03) * Math.min(1, x * 1.5), Math.cos(t) * x * (1 + 0.02 * rib * x))); pos.push(Math.sin(t) * 0.9, 1.235, Math.cos(t) * 0.9, Math.sin(t) * 0.46, 1.2, Math.cos(t) * 0.46); }
  for (let i = 0; i < N; i++) for (let j = 0; j < M + 1; j++) { const a = i * (M + 2) + j, c = a + M + 2; idx.push(a, a + 1, c, c, a + 1, c + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  b.add(g, mat(), S(0.9, 0.18), { ...O, shade: v => 0.82 + 0.2 * Math.abs(Math.cos(Math.atan2(v.x, v.z) * 12)) });
  const bud = new THREE.LatheGeometry([[0.001, 1.73], [0.12, 1.74], [0.1, 1.79], [0.075, 1.81], [0.13, 1.87], [0.145, 1.93], [0.115, 2.0], [0.05, 2.06], [0.001, 2.11]].map(p => new THREE.Vector2(...p)), 14); b.add(bud, mat(), S(0.96, 0.1), O); return b.build();
});
/* 灯室里的光：天黑才慢慢亮起来 */
const glowGeo = () => memo('glow', () => { const b = new GeoBuilder(); b.add(prim.cyl(6), mat(0, 0.33, 0, 0, 0, 0, 0.36, 0.66, 0.36), C('#ffc27a'), { emis: -2.1, ...Z0 }); return b.build(); });

/* 水里的木桩：粗些、颜色深，贴水的一截常年湿着，近乎黑；这样入水的地方和倒影连得上 */
const PILE = '#5a4231', wetPile = { stroke: 0.9, snow: 0, shade: v => clamp(0.42 + v.y * 1.5, 0.42, 1) };
/** 六角水榭：木桩撑着木台，五面美人靠，一面接折桥 */
const pavGeo = () => memo('pav', () => {
  const b = new GeoBuilder(), W = { ...WOODS[2], col: '#7e4f3a', beam: '#6c4434', board: '#94694a' }, p = sub(b, 0, 0, 0, Math.PI / 6), R = 3.0, A = R * Math.cos(Math.PI / 6), D = 0.72, r = rng(19), lamps = [];
  /* 台 */ p.add(prim.cyl(6), mat(0, D - 0.07, 0, 0, Math.PI / 6, 0, 3.75, 0.14, 3.75), C('#8d745a'), { stroke: 0.9, snow: 1 }); p.add(prim.cyl(6), mat(0, D - 0.24, 0, 0, Math.PI / 6, 0, 3.6, 0.22, 3.6), C('#5e4534'), GR);
  for (let i = -8; i <= 8; i++) { const x = i * 0.36, u = Math.abs(x) + 0.17, L = 2 * (3.68 - u / Math.sqrt(3)); if (u < 3.2) box(b, x, D + 0.008, 0, 0.345, 0.03, L, C('#9a7c5c').multiplyScalar(r.range(0.86, 1.1)), { stroke: 0.95, snow: 1 }); }
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU, m = (i + 1) / 6 * TAU, x = Math.sin(a) * R, z = Math.cos(a) * R, q = sub(p, Math.sin(m) * A, 0, Math.cos(m) * A, m);
    p.add(prim.taper(8, 0.9), mat(x * 1.08, -1.4, z * 1.08, 0, 0, 0, 0.25, 4.2, 0.25), C(PILE), wetPile); post(p, x, D, z, 2.95, 0.135, W.col);
    box(q, 0, D + 2.86, 0, R + 0.34, 0.2, 0.15, W.beam, Z0); box(q, 0, D + 2.58, 0, R, 0.1, 0.1, W.beam, Z0); box(q, 0, D + 2.72, 0, R, 0.1, 0.04, W.board, Z0); fringe(q, R - 0.3, D + 2.53, W, 0.34); for (const u of [-0.5, -0.17, 0.17, 0.5]) dougong(q, u * R, D + 2.96, 0, Math.abs(u) > 0.4 ? 0.6 : 0.5, u > 0 ? W.col : W.board);
    if (i) bench(q, -R / 2 + 0.13, R / 2 - 0.13, D, 0.02, W); }
  /* 顶：举折陡，六角轻挑 */ hip(p, { w: 8.5, d: 8.5, h: 2.75, y: D + 3.2, curl: 0.95, n: 6, c: '#454d52', wood: '#6e4a36', pitch: 0.34 }); p.add(prim.cyl(6), mat(0, D + 3.2, 0, 0, Math.PI / 6, 0, 3.3, 0.06, 3.3), C('#6a4a36'), { stroke: 0.6, snow: 0 });
  b.add(new THREE.LatheGeometry([[0.3, 0], [0.36, 0.09], [0.2, 0.18], [0.26, 0.3], [0.3, 0.44], [0.18, 0.62], [0.06, 0.74], [0.02, 0.95], [0.001, 0.97]].map(q => new THREE.Vector2(...q)), 14), mat(0, D + 5.82, 0), C('#5c5f5c'), { stroke: 0.5, snow: 1 });
  /* 亭心：矮几一张，两只蒲团，一盏灯 */ box(b, 0, D + 0.36, 0, 0.95, 0.05, 0.62, '#6e4a32', { stroke: 0.8, snow: 0 }); for (const x of [-0.4, 0.4]) for (const z of [-0.24, 0.24]) box(b, x, D + 0.18, z, 0.05, 0.34, 0.05, '#543624', Z0); for (const s of [-1, 1]) b.add(prim.sphere(12, 6), mat(0.05 * s, D + 0.08, s * 0.72, 0, 0, 0, 0.3, 0.08, 0.3), C('#a8905c'), { stroke: 0.8, snow: 0 });
  lantern(b, 0, D + 2.75, 0, 1.05, -1.0, '#f09a4c'); lamps.push([0, D + 2.2, 0]); const g = b.ranked(); g.userData.lamps = lamps; return g;
});

/** 折桥：三折，木桩木板，两边矮栏。P 是一串折点（自己的坐标） */
function bridge(b, P, r) {
  const W = { col: '#7a5a44', beam: '#6c4e3a', board: '#94765a', lat: '#5e4432' }, D = 0.72;
  for (let i = 0; i < P.length - 1; i++) { const p = P[i], e = P[i + 1], L = Math.hypot(e[0] - p[0], e[1] - p[1]), q = sub(b, (p[0] + e[0]) / 2, 0, (p[1] + e[1]) / 2, Math.atan2(-(e[1] - p[1]), e[0] - p[0])), n = Math.round(L / 0.27), ext = i < P.length - 2 ? 0.35 : 0;
    for (let k = 0; k < n + (ext ? 2 : 0); k++) box(q, -L / 2 + (k + 0.5) * L / n, D - 0.03 + r.range(-0.006, 0.006), 0, L / n - 0.02, 0.06, 1.62 + r.range(-0.03, 0.03), C('#94785a').multiplyScalar(r.range(0.84, 1.1)), { stroke: 0.95, snow: 1 });
    for (const s of [-1, 1]) { box(q, ext / 2, D - 0.15, s * 0.62, L + ext, 0.17, 0.13, W.beam, Z0); rail(q, -L / 2 + 0.3, L / 2 - 0.15, D, s * 0.76, W, 0.56, 3); }
    for (let k = 0, m = Math.max(1, Math.round(L / 2.9)); k <= m; k++) { const x = -L / 2 + 0.2 + k * (L - 0.4) / m; for (const s of [-1, 1]) q.add(prim.taper(7, 0.9), mat(x, -1.5, s * 0.58, 0, 0, 0, 0.15, 4.2, 0.15), C(PILE), wetPile); box(q, x, D - 0.3, 0, 0.17, 0.14, 1.6, '#5e4534', GR); } }
}

export function* lake(ch, taken) {
  const M = solidMaterial(), In = s => s >= ch.s0 && s < ch.s0 + CELL;
  for (const [s, off, ry] of LAMPS) if (In(s)) {
    const z = ch.z0 - (s - ch.s0), x = way(z) + off, g = new THREE.Group(), m = new THREE.Mesh(stoneGeo(), M), l = new THREE.Mesh(glowGeo(), M); m.userData.keep = true; g.position.set(x, 0, z); g.rotation.y = ry; l.position.y = 0.5; l.visible = false; g.add(m, l); ch.group.add(g);
    const lp = { x, y: -60, z }; ch.lamps.push(lp); ch.tick.push(() => { const k = smooth(0.12, 0.6, G.uNight.value); l.visible = k > 0.01; l.scale.y = Math.max(0.01, k); lp.y = k > 0.05 ? -0.8 : -60; /* 光落在水上，不把自己的伞盖照红 */ });
    ch.block.push({ x, z, r: 1.5 }); ch.items.push({ kind: 'lamp', x, y: 1.1, z, r: 1.0, pri: 2, deg: 3 + LAMPS.findIndex(q => q[0] === s) * 2 }); yield;
  }
  if (In(PAV.s)) {
    const z = ch.z0 - (PAV.s - ch.s0), x = cx(z) + PAV.d, r = rng(53), m = new THREE.Mesh(pavGeo(), M); yield; m.userData.keep = true; m.position.set(x, 0, z); ch.group.add(m); m.updateMatrixWorld(); for (const l of m.geometry.userData.lamps) ch.lamps.push({ x: x + l[0], y: l[1], z: z + l[2] });
    let e = 8; while (e < 50 && height(x + e, z - 1.6) < 0.5) e += 0.5; const P = [[3.1, 0], [3.1 + (e - 3.1) * 0.3, 2.3], [3.1 + (e - 3.1) * 0.66, -2.1], [e + 0.6, -1.6]], b = new GeoBuilder(); bridge(b, P, r); const q = new THREE.Mesh(b.ranked(), M); q.userData.keep = true; q.position.set(x, 0, z); ch.group.add(q); ch.own.push(q.geometry); yield;
    ch.block.push({ x, z, r: 3.9 }); for (let i = 0; i < 3; i++) for (let k = 0.15; k < 1; k += 0.3) ch.block.push({ x: x + P[i][0] + (P[i + 1][0] - P[i][0]) * k, z: z + P[i][1] + (P[i + 1][1] - P[i][1]) * k, r: 1.1 }); taken.push([x + e + 1, z - 1.6, 3]); ch.items.push({ kind: 'house', x, y: 3.4, z, r: 3.2, deg: 4 });
    /* 亭脚下两小片荷 */ const L = [], F = []; for (const [ox, oz, n, w] of [[-3.4, 4.6, 34, 2.2], [7.4, -3.6, 20, 1.7]]) for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * w, px = x + ox + Math.cos(a) * d * 1.3, pz = z + oz + Math.sin(a) * d, up = r() < 0.34; if (Math.hypot(px - x, pz - z) < 4.1) continue; L.push({ x: px, z: pz, h: up ? r.range(0.4, 0.85) : 0.03, s: r.range(0.25, 0.52) }); if (r() < 0.16) F.push({ x: px + 0.15, z: pz + 0.1, h: r.range(0.7, 1.1), s: r.range(0.23, 0.31), bloom: r.range(0.4, 1), tint: '#ffc8d8' }); }
    const put = o => { ch.veg.push(o); ch.group.add(o); }; if (L.length) put(lotusPads(L)); if (F.length) put(lotusFlowers(F)); yield;
  }
}
/** 摆了石灯和水榭的地方，别的东西让一让 */
export const lakeClear = (x, z, s) => LAMPS.some(q => Math.abs(s - q[0]) < 4 && Math.abs(x - way(z) - q[1]) < 4) || Math.abs(s - PAV.s) < 7 && x - cx(z) > PAV.d - 7;
