import * as THREE from 'three';
import { C, V3, TAU, clamp, lerp, smooth, fbm, GeoBuilder, prim, mat, stick } from '../core/util.js';
import { blob, blobs, el, limb } from '../core/blob.js';

/**
 * 北魏样式的造像：秀骨清像、长颈削肩、唇角微扬；褒衣博带，阶梯一样细密的衣褶直垂下来，下摆一层层向外撇开；
 * 身后一片莲瓣形的舟形背光，里圈头光，外圈火焰。衣身由一片参数曲面织成，头与手用“揉泥”。
 */
const _c = {}, once = (k, f) => _c[k] ??= f(), Z = { stroke: 0.1, snow: 0 }, both = (x, f) => [f(x, 1), f(-x, -1)], frac = v => v - Math.floor(v);
const step = v => { const q = frac(v); return q < 0.78 ? q / 0.78 : (1 - q) / 0.22; }; // 阶梯式衣纹：缓缓抬起，陡陡落下
const key = (K, y) => { for (let i = 1; i < K.length; i++) if (y <= K[i][0]) return lerp(K[i - 1][1], K[i][1], smooth(K[i - 1][0], K[i][0], y)); return K[K.length - 1][1]; };
/* 高 0..14.2 是衣身（肩以下），半宽与半厚 */
const WID = [[0, 2.0], [2, 2.05], [5, 2.1], [8, 1.95], [10, 1.9], [11.6, 2.12], [12.7, 1.95], [13.4, 1.25], [14.0, 0.66], [14.6, 0.6]], DEP = [[0, 1.25], [5, 1.3], [8, 1.2], [10.5, 1.25], [12.4, 1.05], [13.4, 0.8], [14.6, 0.58]];
const HEM = [[0.35, 0.75, 1.3], [2.2, 1.0, 1.7], [4.2, 1.15, 2.3]]; // 三层下摆：高、外撇、收回去的快慢
const tone = (t, x, y, z, dk = 0) => { const n = fbm(x * 0.45 + 9, y * 0.4 + z * 0.3, 3), w = fbm(x * 1.1, y * 0.14 + 4, 3); t.set('#b98c74').lerp(_a.set('#d6ab8e'), clamp(n * 1.15 - 0.1)).lerp(_a.set('#643f36'), clamp(0.55 * smooth(0.54, 0.74, w) + dk)).lerp(_a.set('#6f7a58'), 0.38 * smooth(2.4, 0, y) + 0.22 * smooth(0.6, 0.75, n)); return t; }; const _a = new THREE.Color();

/** 衣身：nu 圈、nv 层 */
function robe(nu, nv) {
  const pos = [], col = [], fx = [], idx = [], t = new THREE.Color(), H = 14.5, A = 2.15; const at = (u, v) => { const th = (u - 0.5) * 2 * A, y0 = v * H, sn = Math.sin(th), cs = Math.cos(th), sd = Math.abs(sn);
    let w = key(WID, y0), d = key(DEP, y0), y = y0, dk = 0; for (const [hy, fl, run] of HEM) { const e = hy + 0.32 * Math.abs(frac(th * 2.1 + hy) * 2 - 1) - 0.75 * sd ** 5; if (y0 > e) { const q = fl * Math.exp(-(y0 - e) / run); w += q; d += q * 0.42; } if (y0 < e && y0 > e - 0.5) dk = Math.max(dk, 0.42 * (1 - (e - y0) / 0.5)); }
    let x = w * sn, z = d * Math.sign(cs) * Math.abs(cs) ** 0.72;
    // 衣褶：身前一道道垂弧，越往两边越直；裙摆全是直褶
    const up = smooth(3.4, 5.2, y0) * smooth(13.4, 12.4, y0), ax = x / (w + 0.01), arc = step((y0 - 1.25 * Math.abs(ax - 0.16) ** 1.7 + 0.5 * ax + 0.4) / 0.47), ver = step(th * 4.4 + 0.12 * Math.sin(y0 * 0.9)), sm = smooth(0.62, 0.9, sd); const lap = Math.abs(ax) < 0.72 * smooth(8.3, 12.6, y0) ? 0.15 : 1;
    const f = (lerp(arc * 0.062, ver * 0.11, sm) * up * lap + ver * 0.17 * (1 - smooth(3.4, 5.2, y0))) * (y0 < 13.4 ? 1 : 0); const k = 1 + f / Math.max(0.6, w); x *= k; z = z * k + f * cs; dk = Math.max(dk, 0.24 * (1 - (lerp(arc, ver, sm))) ** 3 * (up * lap + (1 - smooth(3.4, 5.2, y0))));
    // 双膝微微顶起衣料
    z += 0.16 * smooth(0.5, 0, Math.abs(Math.abs(x) - 0.95)) * smooth(3, 6, y0) * smooth(9, 7, y0) * (cs > 0 ? 1 : 0); return [x, y, z, dk]; };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [x, y, z, dk] = at(i / nu, j / nv); pos.push(x, y, z); tone(t, x, y, z, dk); col.push(t.r, t.g, t.b); fx.push(0, 0, 0.5, 0.7); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1; idx.push(a, b, c, b, c + 1, c); }
  const g = new THREE.BufferGeometry(), S = (n, v, c) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, c)); S('position', pos, 3); S('color', col, 3); S('aFx', fx, 4); S('aCenter', pos, 3); S('uv', new Array(pos.length / 3 * 2).fill(0), 2); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const paint = (g, f) => { const P = g.attributes.position, K = g.attributes.color, t = new THREE.Color(); for (let i = 0; i < P.count; i++) { f(t, P.getX(i), P.getY(i), P.getZ(i)); K.setXYZ(i, t.r, t.g, t.b); } return g; };
const W1 = () => [1, 1, 1], ST = { snow: 0.7, stroke: 0.42 };

/** 头：窄长的脸，细长低垂的眼，直鼻，浅笑，长耳，高高的肉髻。颈底在 y=0 */
function head(b, y, z, s, cell, top = 'ush') {
  const P = [limb([0, -1.1, -0.05], [0, 0.6, 0.05], 0.56, 0.52, 0.3), el(0, 1.95, 0, 0.98, 1.5, 1.02, 0.3), el(0, 1.12, 0.22, 0.7, 0.72, 0.74, 0.5), ...both(0.42, x => el(x, 1.38, 0.62, 0.36, 0.42, 0.3, 0.25)), // 颈、颅、下颌、颊
    limb([0, 2.12, 0.98], [0, 1.5, 1.2], 0.075, 0.13, 0.1), ...both(0.13, x => el(x, 1.45, 1.08, 0.08, 0.07, 0.08, 0.05)), ...both(1, x => limb([x * 0.07, 2.14, 0.99], [x * 0.46, 2.27, 0.87], 0.055, 0.05, 0.09)), ...both(1, x => limb([x * 0.46, 2.27, 0.87], [x * 0.76, 2.14, 0.62], 0.05, 0.035, 0.08)), // 鼻、弯眉
    ...both(0.42, x => el(x, 1.94, 0.80, 0.27, 0.12, 0.17, 0.07)), ...both(1, x => limb([0, 1.15, 1.0], [x * 0.24, 1.215, 0.9], 0.055, 0.028, 0.05)), el(0, 1.06, 0.95, 0.15, 0.05, 0.09, 0.05), el(0, 0.78, 0.78, 0.24, 0.17, 0.2, 0.18), // 眼睑、上翘的唇、颏
    ...both(0.98, x => el(x, 1.62, -0.05, 0.11, 0.82, 0.26, 0.08))];
  const g = paint(blob(P, cell, W1, ST), (t, x, q, w) => tone(t, x * 1.5 + 4, q + 16, w)); b.add(g, mat(0, y, z, 0, 0, 0, s), C('#fff').multiplyScalar(1.05), ST);
  if (top !== 'ush') { const c1 = C('#8a5f50'), at0 = (x, h, w) => [x * s, y + h * s, z + w * s]; if (top === 'bald') return; /* 菩萨的宝冠：一圈冠带，三片莲瓣，两边垂缯 */ b.add(prim.sphere(14, 9), mat(...at0(0, 2.5, -0.1), 0, 0, 0, 1.03 * s, 1.1 * s, 1.0 * s), C('#7c5447'), ST); b.add(prim.cyl(16), mat(...at0(0, 2.78, 0.0), 0, 0, 0, 1.1 * s, 0.3 * s, 1.08 * s), c1, ST); for (const a of [-0.95, 0, 0.95]) b.add(prim.sphere(9, 7), mat(...at0(Math.sin(a) * 0.95, 3.45 + (a ? -0.1 : 0.2), Math.cos(a) * 0.9), -0.12, a, 0, 0.5 * s, (a ? 0.72 : 0.95) * s, 0.16 * s), C('#a87a64'), ST); b.add(prim.sphere(9, 7), mat(...at0(0, 3.5, -0.2), 0, 0, 0, 0.5 * s, 0.7 * s, 0.5 * s), C('#7c5447'), ST); for (const k of [-1, 1]) b.add(prim.box(), mat(...at0(k * 1.32, 1.5, -0.15), 0, 0, k * 0.16, 0.24 * s, 2.3 * s, 0.1 * s), C('#a4745f'), ST); return; }
  const hair = C('#7c5447'), dk = C('#5c3c33'), at = (x, h, w) => V3(x * s, y + h * s, z + w * s); b.add(prim.sphere(22, 14), mat(0, y + 2.32 * s, z - 0.1 * s, 0, 0, 0, 1.06 * s, 1.22 * s, 1.04 * s), hair, { stroke: 0.45, snow: 0.7 }); b.add(prim.sphere(16, 12), mat(0, y + 3.62 * s, z - 0.14 * s, 0, 0, 0, 0.6 * s, 0.74 * s, 0.6 * s), hair, { stroke: 0.45, snow: 0.7 }); b.add(prim.cyl(14), mat(0, y + 3.28 * s, z - 0.14 * s, 0, 0, 0, 0.64 * s, 0.14 * s, 0.64 * s), dk, Z);
  if (cell < 0.12) { for (let j = 0; j < 5; j++) { const v = 0.42 + j * 0.2; let l = null; for (let i = 0; i <= 26; i++) { const a = (i / 26 - 0.5) * Math.PI * 1.15, q = v + 0.05 * Math.cos(a * 9 + j * 2), p = at(Math.sin(a) * Math.cos(q) * 1.08, 2.32 + Math.sin(q) * 1.24, -0.1 + Math.cos(a) * Math.cos(q) * 1.06); if (l) stick(b, l, p, 0.045 * s, 0.045 * s, hair, { n: 4, stroke: 0.2, snow: 0.6 }); l = p; } } // 水波纹的发
    for (const k of [-1, 1]) { let l = null; for (let i = 0; i <= 8; i++) { const u = i / 8, p = at(k * (0.17 + u * 0.52), 1.885 - 0.05 * Math.sin(u * Math.PI) + u * 0.035, 0.985 - u * u * 0.24); if (l) stick(b, l, p, 0.022 * s, 0.022 * s, dk, { n: 4, ...Z }); l = p; } l = null; for (let i = 0; i <= 6; i++) { const u = i / 6, p = at(k * u * 0.29, 1.115 + u * u * 0.085, 1.045 - u * u * 0.13); if (l) stick(b, l, p, 0.017 * s, 0.017 * s, dk, { n: 4, ...Z }); l = p; } } } // 眼线、唇线
}
/** 手：掌心朝前。up=1 举起（施无畏），-1 垂下（与愿） */
const hand = (x, y, z, up, sd) => { const o = [el(x, y, z, 0.36, 0.46, 0.17, 0.1)]; for (let i = 0; i < 4; i++) { const u = (i - 1.5) * 0.19, q = 0.78 - Math.abs(i - 1.4) * 0.09; o.push(limb([x + u, y + up * 0.34, z + 0.02], [x + u * 1.12, y + up * (0.34 + q), z + (up > 0 ? 0.04 : 0.2)], 0.092, 0.066, 0.03)); } o.push(limb([x + sd * 0.28, y - up * 0.1, z + 0.05], [x + sd * 0.5, y + up * 0.42, z + 0.16], 0.1, 0.07, 0.06)); return o; };
/** 宽大的袖：从小臂上垂下来的一片，边上细褶，尖尖地撇向外侧 */
function sleeve(b, k, el0, wr, len, n) {
  const pos = [], col = [], fx = [], idx = [], t = new THREE.Color(), M = n * 2; for (let j = 0; j <= n; j++) for (let i = 0; i <= M; i++) { const a = i / M * TAU, v = j / n, c = Math.cos(a), s = Math.sin(a), open = 0.5 + 0.5 * c, L = len * (0.72 + 0.28 * (1 - open)) , x0 = lerp(el0[0], wr[0], open), y0 = lerp(el0[1], wr[1], open), z0 = lerp(el0[2], wr[2], open), pl = step(a * 1.9 + v * 0.3), w = lerp(0.42, 0.62, v) + pl * 0.09 * smooth(0.1, 0.4, v);
    const x = x0 + k * (v * v * 0.95 * (1.15 - open * 0.55) + s * w * 0.62), y = y0 + 0.2 - v * L - 0.35 * v * (1 - open), z = z0 + s * 0.2 - v * 0.45 * open; pos.push(x, y, z); tone(t, x, y, z, 0.3 * (1 - pl) ** 3 + 0.25 * smooth(0.93, 1, v)); col.push(t.r, t.g, t.b); fx.push(0, 0, 0.5, 0.7); }
  for (let j = 0; j < n; j++) for (let i = 0; i < M; i++) { const p = j * (M + 1) + i, q = p + M + 1; if (k > 0) idx.push(p, q, p + 1, p + 1, q, q + 1); else idx.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(), S = (q, v, c) => g.setAttribute(q, new THREE.Float32BufferAttribute(v, c)); S('position', pos, 3); S('color', col, 3); S('aFx', fx, 4); S('aCenter', pos, 3); S('uv', new Array(pos.length / 3 * 2).fill(0), 2); g.setIndex(idx); g.computeVertexNormals(); b.add(g, mat(), C('#fff'), { stroke: 0.56, snow: 0.7 }); b.add(g, mat(0, 0, 0.0, 0, 0, 0, 1, 1, 1), C('#fff'), { stroke: 0.56, snow: 0.7 });
}
/* 大立佛分几块雕，一帧雕一块，走着船也不顿 */
const armsOf = c => paint(blob([limb([-2.0, 12.1, 0], [-2.2, 9.5, 0.35], 0.62, 0.55, 0.3), limb([-2.2, 9.5, 0.35], [-1.72, 10.75, 1.85], 0.55, 0.3, 0.3), limb([2.0, 12.1, 0], [2.2, 9.4, 0.3], 0.62, 0.55, 0.3), limb([2.2, 9.4, 0.3], [1.85, 8.35, 1.85], 0.55, 0.3, 0.3)], c, W1, ST), (t, x, y, z) => tone(t, x, y, z, 0.24 * (1 - step((y + x * 0.4) / 0.55)) ** 2)), headOf = (c, kd) => { const q = new GeoBuilder(); head(q, 0, 0, 1.08, c, ['ush', 'crown', 'bald'][kd]); return q.build(); };
const ROBE = () => once('robe', () => robe(132, 150)), ARMS = () => once('arms', () => armsOf(0.17)), HAND1 = fine => once('hand1' + fine, () => paint(blob([...hand(-1.68, 11.55, 1.95, 1, 1), limb([-1.7, 10.8, 1.88], [-1.68, 11.3, 1.95], 0.24, 0.25, 0.1)], fine ? 0.075 : 0.2, W1, ST), (t, x, y, z) => tone(t, x + 5, y, z))), HAND2 = fine => once('hand2' + fine, () => paint(blob([...hand(1.86, 7.6, 1.98, -1, -1), limb([1.86, 8.3, 1.9], [1.86, 7.9, 1.96], 0.24, 0.25, 0.1)], fine ? 0.075 : 0.2, W1, ST), (t, x, y, z) => tone(t, x + 5, y, z))), HEAD = () => once('head', () => headOf(0.08, 0));
/** 立佛，通高约 18.6 */
export function* standBuddha(fine = true, kd = 0) {
  const id = 'stand' + fine + kd; if (_c[id]) return _c[id];
  const b = new GeoBuilder(), W = C('#fff'), o = { stroke: 0.56, snow: 0.7 }; b.add(fine ? ROBE() : robe(44, 50), mat(), W, o); yield;
  if (kd) { /* 菩萨与弟子：双手合在胸前 */ for (const k of [-1, 1]) sleeve(b, k, [k * 2.05, 9.4, 0.2], [k * 0.7, 10.3, 1.7], kd === 1 ? 5.4 : 3.6, 9); const T = (t, x, y, z) => tone(t, x, y, z, 0.2 * (1 - step((y + x * 0.4) / 0.6)) ** 2); yield; b.add(paint(yield* blobs([...both(1, k => limb([k * 2.0, 12.1, 0], [k * 2.15, 9.6, 0.4], 0.62, 0.52, 0.3)), ...both(1, k => limb([k * 2.15, 9.6, 0.4], [k * 0.3, 10.6, 1.95], 0.5, 0.3, 0.3)), el(0, 11.3, 2.05, 0.3, 0.75, 0.24, 0.12)], 0.34, W1, ST), T), mat(), W, o);
    if (kd === 1) for (const k of [-1, 1]) { let l = null; for (let i = 0; i <= 16; i++) { const u = i / 16, p = V3(k * (1.7 - 1.5 * Math.sin(u * Math.PI * 0.5) + 2.6 * Math.max(0, u - 0.5)), 12.9 - u * 10.5, 1.25 + 0.55 * Math.sin(u * Math.PI)); if (l) stick(b, l, p, 0.2, 0.2, C('#cf9f84'), { n: 5, stroke: 0.3, snow: 0.5 }); l = p; } } } else { // 披帛在身前交叉
  sleeve(b, -1, [-2.05, 9.3, 0.2], [-1.75, 10.6, 1.75], 5.0, fine ? 26 : 9); sleeve(b, 1, [2.05, 9.1, 0.2], [1.85, 8.35, 1.75], 4.4, fine ? 26 : 9);
  yield; b.add(fine ? ARMS() : armsOf(0.4), mat(), W, o); yield;
  b.add(HAND1(fine), mat(), C('#fff').multiplyScalar(1.06), ST); b.add(HAND2(fine), mat(), C('#fff').multiplyScalar(1.06), ST);
  }
  yield; { b.add(fine && !kd ? HEAD() : headOf(0.24, kd), mat(0, 14.35, 0.12, 0.17, 0, 0), W, ST); } yield;
  if (!kd) {
  // 褒衣博带：斜襟两道宽边，胸前系结，两条带子垂到膝上
  const band = (P, w0, w1) => { for (let i = 1; i < P.length; i++) { const p = V3(...P[i - 1]), q = V3(...P[i]), d = q.clone().sub(p), L = d.length(), m = p.clone().add(q).multiplyScalar(0.5); b.add(prim.box(), mat(m.x, m.y, m.z, Math.atan2(-d.z, -d.y) * 0 , 0, Math.atan2(d.y, d.x) - Math.PI / 2, lerp(w0, w1, i / P.length), L * 1.06, 0.13), C('#b98a72').multiplyScalar(0.94 + (i % 2) * 0.05), { stroke: 0.3, snow: 0.6 }); } }, fz = (x, y) => key(DEP, y) * Math.max(0, 1 - (x / key(WID, y)) ** 2) ** 0.36 + 0.10;
  for (const k of [-1, 1]) { const P = []; for (let i = 0; i <= 14; i++) { const u = i / 14, y = lerp(13.45, 9.75, u), x = k * lerp(0.92, 0.10, u ** 0.85); P.push([x, y, fz(x, y)]); } band(P, 0.4, 0.34); const Q = []; for (let i = 0; i <= 12; i++) { const u = i / 12, y = lerp(9.7, 5.5, u), x = k * (0.12 + 0.42 * u + 0.09 * Math.sin(u * 7)); Q.push([x, y, fz(x, y) + 0.12]); } band(Q, 0.24, 0.42); }
  for (const k of [-1, 1]) b.add(prim.sphere(8, 6), mat(k * 0.36, 9.82, fz(0, 9.8) + 0.12, 0, 0, k * 0.35, 0.36, 0.2, 0.14), C('#b98a72'), ST); b.add(prim.sphere(8, 6), mat(0, 9.76, fz(0, 9.8) + 0.16, 0, 0, 0, 0.17, 0.2, 0.15), C('#a4745f'), ST);
  }
  for (const k of [-1, 1]) { b.add(prim.sphere(10, 7), mat(k * 0.85, 0.28, 1.75, 0, 0, 0, 0.55, 0.3, 0.95), C('#b4856e'), ST); } // 赤足
  // 覆莲座
  for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; b.add(prim.sphere(7, 5), mat(Math.sin(a) * 3.0, -0.1, Math.cos(a) * 2.2, 0.5 * Math.cos(a), 0, -0.5 * Math.sin(a), 0.46, 0.34, 0.42), C(i % 2 ? '#a87a64' : '#986a58'), ST); } b.add(prim.cyl(28), mat(0, -0.05, 0, 0, 0, 0, 3.0, 0.4, 2.2), C('#96685a'), ST);
  yield; return _c[id] = b.build(); }

/** 舟形背光：莲瓣一样尖起的一片，头光、连珠、忍冬，外圈火焰全向上卷 */
/** 坐佛：结跏趺坐，衣摆像水一样披下座来（裳悬座）。高约 2 */
export function* sitBuddha(kd = 0) {
  const id = 'sit' + kd; if (_c[id]) return _c[id];
  const b = new GeoBuilder(), T = (t, x, y, z) => tone(t, x * 4 + 3, y * 4 + 2, z * 4, 0); const lap = [el(0, 0.62, 0.1, 0.66, 0.17, 0.42, 0.14), ...both(0.42, x => limb([x * 0.5, 0.66, -0.05], [x * 1.4, 0.62, 0.3], 0.17, 0.13, 0.1))];
  const legs = kd === 2 /* 交脚 */ ? [el(0, 0.62, 0.02, 0.5, 0.16, 0.34, 0.14), ...both(1, k => limb([k * 0.24, 0.64, 0.1], [k * 0.5, 0.6, 0.42], 0.16, 0.13, 0.1)), ...both(1, k => limb([k * 0.5, 0.58, 0.42], [-k * 0.14, 0.1, 0.5], 0.13, 0.09, 0.07)), ...both(1, k => el(-k * 0.2, 0.06, 0.56, 0.1, 0.05, 0.14, 0.04))] : kd === 3 /* 半跏：左足垂下，右足搭在膝上 */ ? [el(0, 0.62, 0.02, 0.48, 0.16, 0.34, 0.14), limb([0.24, 0.64, 0.1], [0.3, 0.62, 0.46], 0.16, 0.13, 0.1), limb([0.3, 0.6, 0.46], [0.28, 0.1, 0.44], 0.13, 0.09, 0.07), el(0.28, 0.06, 0.54, 0.09, 0.05, 0.15, 0.04), limb([-0.22, 0.66, 0.1], [-0.5, 0.74, 0.44], 0.16, 0.12, 0.1), limb([-0.5, 0.72, 0.44], [0.2, 0.72, 0.54], 0.11, 0.08, 0.07)] : lap;
  const arms = kd === 1 ? [...both(1, k => limb([k * 0.45, 0.82, 0.06], [k * 0.1, 0.78, 0.4], 0.095, 0.07, 0.07)), el(0, 0.78, 0.42, 0.18, 0.05, 0.1, 0.05)] : kd === 2 ? [...both(1, k => limb([k * 0.45, 0.84, 0.06], [k * 0.1, 1.02, 0.27], 0.09, 0.055, 0.06)), el(0, 1.07, 0.29, 0.08, 0.1, 0.05, 0.05)] : kd === 3 ? [limb([-0.45, 0.84, 0.1], [-0.42, 0.9, 0.36], 0.09, 0.08, 0.06), limb([-0.42, 0.88, 0.38], [-0.13, 1.5, 0.2], 0.08, 0.045, 0.05), limb([0.45, 0.82, 0.06], [0.1, 0.78, 0.48], 0.09, 0.055, 0.06)] : [limb([-0.45, 0.82, 0.06], [-0.3, 1.02, 0.3], 0.09, 0.05, 0.06), el(-0.29, 1.13, 0.32, 0.055, 0.11, 0.03, 0.04), limb([0.45, 0.82, 0.06], [0.32, 0.72, 0.38], 0.09, 0.05, 0.06), el(0.32, 0.63, 0.44, 0.055, 0.1, 0.03, 0.04)];
  const body = yield* blobs([...legs, ...arms, limb([0, 0.7, -0.06], [0, 1.2, -0.06], 0.27, 0.27, 0.14), el(0, 1.22, -0.06, 0.4, 0.13, 0.18, 0.14), ...both(0.37, x => limb([x, 1.2, -0.04], [x * 1.22, 0.82, 0.06], 0.1, 0.1, 0.08)), limb([0, 1.26, -0.05], [0, 1.5, -0.03], 0.095, 0.085, 0.06)], 0.058, W1, { snow: 0.4, stroke: 0.35 });
  yield; { const P = body.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (z > 0 && y < 1.2 && y > 0.6) P.setZ(i, z + 0.022 * step((y - x * x * 1.1) / 0.105)); } body.computeVertexNormals(); } b.add(paint(body, T), mat(), C('#fff'), { snow: 0.4, stroke: 0.35 });
  if (kd === 1) { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; for (const [y, q, k] of [[0.34, 0.6, 1], [0.16, 0.56, -1]]) b.add(prim.sphere(6, 4), mat(Math.sin(a) * q, y, Math.cos(a) * q * 0.72 + 0.06, 0.4 * k * Math.cos(a), 0, -0.4 * k * Math.sin(a), 0.13, 0.12, 0.1), C(i % 2 ? '#a87a64' : '#986a58'), ST); } b.add(prim.cyl(16), mat(0, 0.24, 0.06, 0, 0, 0, 0.5, 0.48, 0.36), C('#96685a'), ST); }
  else if (kd > 1) { b.add(prim.cyl(14), mat(0, 0.27, -0.04, 0, 0, 0, 0.36, 0.54, 0.3), C('#96685a'), ST); b.add(prim.cyl(14), mat(0, 0.5, 0, 0, 0, 0, 0.48, 0.1, 0.4), C('#a87a64'), ST); b.add(prim.cyl(14), mat(0, 0.03, 0.08, 0, 0, 0, 0.62, 0.08, 0.6), C('#96685a'), ST); }
  else { // 裳悬：三层
    const pos = [], col = [], fx = [], idx = [], t = new THREE.Color(), nu = 46, nv = 20; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu * 2 - 1, v = j / nv, th = u * 1.45, tier = v * 2.6, q = frac(tier), pl = step(u * 7.5), W = 0.66 + 0.1 * v + 0.10 * q, x = Math.sin(th) * W, y = 0.68 - v * 0.66 - 0.05 * Math.abs(frac(u * 7.5) * 2 - 1) * q, z = 0.06 + Math.cos(th) * (0.44 + 0.05 * v + 0.07 * q) + pl * 0.035; pos.push(x, y, z); tone(t, x * 4, y * 4 + 3, z * 4, 0.34 * (1 - pl) ** 3 + 0.28 * smooth(0.12, 0, q)); col.push(t.r, t.g, t.b); fx.push(0, 0, 0.35, 0.4); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, c = a + nu + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    const g = new THREE.BufferGeometry(), S = (n, v, c) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, c)); S('position', pos, 3); S('color', col, 3); S('aFx', fx, 4); S('aCenter', pos, 3); S('uv', new Array(pos.length / 3 * 2).fill(0), 2); g.setIndex(idx); g.computeVertexNormals(); b.add(g, mat(), C('#fff'), { snow: 0.4, stroke: 0.35 }); }
  yield; if (kd === 3) { const q = new GeoBuilder(); head(q, 0, 0, 0.165, 0.2, 'crown'); b.add(q.build(), mat(0.0, 1.46, 0.02, 0.22, 0, 0.16), C('#fff'), ST); } else head(b, 1.46, 0, 0.165, 0.2, kd === 2 ? 'crown' : 'ush'); yield; return _c[id] = b.build(); }
