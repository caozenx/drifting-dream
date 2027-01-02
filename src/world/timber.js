import * as THREE from 'three';
import { prim, mat, stick, V3, C, TAU } from '../core/util.js';
import { dougong } from './bracket.js';

/**
 * 木作：柱、枋、斗拱、隔扇、栏杆、飞檐。各处的亭台楼寺都从这里取料。
 * 立面一律在自己的 xy 平面里做，朝 +z，再用 sub() 摆到四面去。
 */
export const Z0 = { snow: 0, stroke: 0 }, dull = { snow: 3 }, GR = { stroke: 0.75, snow: 0 }, TOP = { stroke: 0.75, snow: 2.4 };
export const WOODS = [
  { col: '#94633f', beam: '#865838', board: '#ae7c54', lat: '#6e472a' }, // 栗
  { col: '#a6754a', beam: '#94663f', board: '#c4966a', lat: '#7c5434' }, // 蜜
  { col: '#7c5640', beam: '#6e4a36', board: '#987256', lat: '#583a28' }, // 乌
  { col: '#9a8770', beam: '#8a7760', board: '#b3a088', lat: '#6e5e4c' }, // 旧木发灰
];
const cc = c => c.isColor ? c : C(c);
export const box = (b, x, y, z, w, h, d, c, o = GR, rx = 0, ry = 0, rz = 0) => b.add(prim.box(), mat(x, y, z, rx, ry, rz, w, h, d), cc(c), o);
/** 换一个朝向、一个位置接着做 */
export const sub = (b, x = 0, y = 0, z = 0, ry = 0, s = 1) => { const M = mat(x, y, z, 0, ry, 0, s); return { M, W: b.W ? b.W.clone().multiply(M) : M, add(g, m, c, o) { b.add(g, M.clone().multiply(m), c, o); return this; } }; };
/** 造一座房子时顺手记下亮灯的窗：在哪、多大、几更熄灯（shades.js 用） */
export const WINS = [];
/** 每扇窗几更熄灯：1…9，0 是整夜亮着 */
export const bed = (x, y, z) => { const q = Math.abs(Math.sin(x * 12.9 + y * 7.3 + z * 31.7) * 4375.85) % 1; return q < 0.16 ? 0 : 1 + Math.floor((q - 0.16) / 0.84 * 8.99); };

/** 圆柱落在石础上，略有收分 */
export const post = (b, x, y, z, h, r, c, o = {}) => { b.add(prim.taper(9, 0.88), mat(x, y + h / 2, z, 0, 0, 0, r, h, r), cc(c), { ...GR, shade: v => 0.82 + 0.2 * Math.min(1, Math.max(0, (v.y - y) / 1.2)), ...o }); if (o.base !== false) { b.add(prim.cyl(9), mat(x, y + 0.07, z, 0, 0, 0, r * 1.55, 0.14, r * 1.55), C('#8c897f'), { stroke: 0.6, snow: 1 }); } };

/** 花格：0 方格 1 步步锦 2 菱花 3 直棂 4 灯笼框 */
export function lattice(b, x, y, z, w, h, c, k = 0) { const t = 0.026, p = (u, v, ww, hh, rz = 0) => box(b, x + u, y + v, z, ww, hh, 0.026, c, Z0, 0, 0, rz);
  if (k === 0) { const nx = Math.max(2, Math.round(w / 0.2)), ny = Math.max(2, Math.round(h / 0.22)); for (let i = 1; i < nx; i++) p(-w / 2 + w * i / nx, 0, t, h); for (let i = 1; i < ny; i++) p(0, -h / 2 + h * i / ny, w, t); }
  else if (k === 1) { const m = Math.min(w, h); for (const f of [0.3, 0.62]) { const a = w - m * f, e = h - m * f; for (const s of [-1, 1]) { p(s * a / 2, 0, t, e); p(0, s * e / 2, a, t); } } for (const s of [-1, 1]) { p(s * w * 0.0, s * (h / 2 - m * 0.08), t, m * 0.16); p(s * (w / 2 - m * 0.08), 0, m * 0.16, t); } }
  else if (k === 2) { const d = 0.27, L = Math.min(w, h) * 1.0, n = Math.round((w + h) / d / 1.42); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { /* 斜格裁到框里 */ const o = -(w + h) / 2 + (i + 0.5) * (w + h) / (n + 1), x0 = Math.max(-w / 2, o - h / 2), x1 = Math.min(w / 2, o + h / 2); if (x1 - x0 < 0.05) continue; const mx = (x0 + x1) / 2, my = mx - o; p(mx, s * my, (x1 - x0) * 1.414, t, s * Math.PI / 4); }  }
  else if (k === 3) { const n = Math.max(3, Math.round(w / 0.12)); for (let i = 1; i < n; i++) p(-w / 2 + w * i / n, 0, 0.034, h); for (const s of [-0.28, 0.28]) p(0, s * h, w, t); }
  else { const a = w * 0.56, e = h * 0.6; for (const s of [-1, 1]) { p(s * a / 2, 0, t, e); p(0, s * e / 2, a, t); p(s * w * 0.39, 0, w * 0.22, t); p(0, s * h * 0.4, t, h * 0.2); p(s * w * 0.39, h * 0.3, w * 0.22, t); p(s * w * 0.39, -h * 0.3, w * 0.22, t); } } }

/** 一间的填充。k：door 隔扇 win 槛窗 wall 木板壁 plas 木框白壁 */
function bay(b, x, y0, w, H, k, o) { const { W, r, lit, glow, lat, lite } = o, frame = C(W.beam), g = lit(), paper = (cx, cy, ww, hh) => { if (k === 'win' && g && !glow && !lite) { const M = mat(x + cx, y0 + cy, 0.008); WINS.push({ M: b.W ? b.W.clone().multiply(M) : M, w: ww, h: hh, bed: bed(x + cx + (o.key || 0), y0 + cy, w) }); } const e = glow ? glow * (g ? r.range(0.8, 1.2) : 0.12) : g ? -r.range(0.6, 1.15) - 10 * bed(x + cx + (o.key || 0), y0 + cy, w) : 0; box(b, x + cx, y0 + cy, -0.012, ww, hh, 0.03, g || glow ? '#ffc680' : '#a59a86', { emis: e, ...Z0 }); };
  const boards = (cy, hh, ww = w, cx = 0, c = W.board) => { const n = Math.max(1, Math.round(ww / (lite ? 0.62 : 0.32))), base = C(c); for (let i = 0; i < n; i++) box(b, x + cx - ww / 2 + (i + 0.5) * ww / n, y0 + cy, -0.01 + (i % 2) * 0.008, ww / n - 0.012, hh, 0.05, base.clone().multiplyScalar(r.range(0.82, 1.12)), { stroke: 0.85, snow: 0, shade: v => 0.78 + 0.24 * Math.min(1, Math.max(0, v.y - o.wy) / 1.4) }); };
  if (k === 'wall') { boards(H / 2, H); box(b, x, y0 + H * 0.52, 0.03, w, 0.09, 0.05, frame); return; }
  if (k === 'plas') { box(b, x, y0 + H / 2, -0.01, w, H, 0.05, C(W.plas || '#d9cfba').multiplyScalar(r.range(0.92, 1.03)), { stroke: 0.4, snow: 0 }); box(b, x, y0 + H * 0.5, 0.03, w, 0.1, 0.06, frame); box(b, x, y0 + H / 2, 0.03, 0.1, H, 0.06, frame); return; }
  if (k === 'shop') { /* 敞开的铺面：卸了门板，里头一间亮堂堂，齐腰一张柜台 */ const D = 1.5, hh = H - 0.3, e = -r.range(0.55, 0.8) - 10 * bed(x + (o.key || 0), y0, w); box(b, x, y0 + hh / 2, -D, w, hh, 0.05, '#e0a868', { emis: e, ...Z0 }); for (const s of [-1, 1]) box(b, x + s * (w / 2 - 0.02), y0 + hh / 2, -D / 2, 0.05, hh, D, C(W.board).multiplyScalar(0.62), Z0); box(b, x, y0 + 0.02, -D / 2, w, 0.08, D, C(W.board).multiplyScalar(0.7), Z0); box(b, x, y0 + hh, -D / 2, w, 0.08, D, C(W.board).multiplyScalar(0.5), Z0); box(b, x, y0 + hh + 0.14, 0.03, w, 0.3, 0.07, frame, GR); for (const v of [0.95, 1.5]) box(b, x, y0 + v, -D + 0.2, w - 0.14, 0.05, 0.34, W.board, Z0); return; }
  if (k === 'door') { const n = Math.max(2, Math.round(w / 0.62)), lw = w / n, open = o.open ? (n >> 1) : -9, top = H - 0.34; paper(0, H / 2, w, H); lattice(b, x, y0 + H - 0.16, 0.03, w - 0.06, 0.26, W.lat, 3); box(b, x, y0 + top, 0.035, w, 0.07, 0.07, frame, Z0);
    for (let i = 0; i < n; i++) { const cx = x - w / 2 + (i + 0.5) * lw, swung = i === open || i === open - 1, q = swung ? sub(b, cx + (i === open ? 1 : -1) * lw / 2, 0, 0.04, (i === open ? 1 : -1) * 1.15) : b, ox = swung ? (i === open ? -lw / 2 : lw / 2) : cx, hh = top - 0.06, sk = hh * 0.34; for (const s of [-1, 1]) box(q, ox + s * (lw / 2 - 0.03), y0 + hh / 2 + 0.02, 0.045, 0.055, hh, 0.06, W.lat, Z0); for (const v of [0.03, sk, sk + 0.16, hh]) box(q, ox, y0 + v + 0.02, 0.045, lw, 0.055, 0.06, W.lat, Z0); box(q, ox, y0 + sk / 2 + 0.03, 0.035, lw - 0.08, sk - 0.03, 0.04, C(W.board).multiplyScalar(0.92 + (i % 2) * 0.1), GR); if (!lite) box(q, ox, y0 + sk / 2 + 0.03, 0.058, lw - 0.24, sk - 0.22, 0.02, W.board, Z0); box(q, ox, y0 + sk + 0.09, 0.035, lw - 0.08, 0.11, 0.04, W.board, Z0); lattice(q, ox, y0 + (sk + 0.2 + hh) / 2, 0.045, lw - 0.1, hh - sk - 0.22, W.lat, lite ? 0 : lat); } return; }
  const sill = Math.min(0.95, H * 0.36), hh = H - sill - 0.12; boards(sill / 2, sill); paper(0, sill + hh / 2 + 0.05, w - 0.06, hh); box(b, x, y0 + sill, 0.07, w, 0.08, 0.2, frame, TOP); const n = Math.max(1, Math.round(w / 0.85)); for (let i = 0; i < n; i++) { const lw = w / n, cx = x - w / 2 + (i + 0.5) * lw; for (const s of [-1, 1]) { box(b, cx + s * (lw / 2 - 0.03), y0 + sill + hh / 2 + 0.05, 0.04, 0.06, hh, 0.06, W.lat, Z0); box(b, cx, y0 + sill + 0.05 + hh / 2 + s * (hh / 2 - 0.03), 0.04, lw, 0.06, 0.06, W.lat, Z0); } lattice(b, cx, y0 + sill + hh / 2 + 0.05, 0.04, lw - 0.1, hh - 0.1, W.lat, lite ? 0 : lat); }
}
/** 竹帘：檐下卷起半截，底下露着一道竹轴。k 是放下来多少 */
export function blind(b, x, y, z, w, k = 0.5, h = 1.5) { const L = h * k, c = C('#b39a5e'), n = Math.max(3, Math.round(L / 0.11)); for (let i = 0; i < n; i++) box(b, x, y - (i + 0.5) * L / n, z, w, L / n - 0.012, 0.018, c.clone().multiplyScalar(0.86 + 0.16 * ((i * 7) % 3) / 2), Z0); for (const u of [-0.3, 0.3]) box(b, x + u * w, y - L / 2, z + 0.014, 0.025, L, 0.01, '#6a4a30', Z0); b.add(prim.cyl(8), mat(x, y - L - 0.05, z + 0.03, 0, 0, Math.PI / 2, 0.065 + 0.05 * (1 - k), w * 1.02, 0.065 + 0.05 * (1 - k)), C('#a08650'), Z0); }
/** 一面墙：柱分开间，上有额枋，间里是隔扇、槛窗或木板壁 */
export function facade(b, { w, H, bays, W, r, y = 0, lit = () => r() < 0.68, glow = 0, lat = 0, lite = false, cr = 0.12, br = 0, open = false, key = 0, ends = true }) {
  const n = bays.length, bw = w / n, o = { W, r, lit, glow, lat, lite, wy: 0, key }; if (b.M) o.wy = b.M.elements[13] + y;
  for (let i = 0; i < n; i++) bay(b, -w / 2 + (i + 0.5) * bw, y + 0.12, bw - cr * 1.7, H - 0.62, bays[i], { ...o, open: open && i === (n >> 1) });
  box(b, 0, y + 0.06, 0.02, w, 0.13, 0.16, W.beam); box(b, 0, y + H - 0.12, 0.03, w + (ends ? 0.34 : 0), 0.24, 0.17, W.beam); box(b, 0, y + H - 0.46, 0.02, w, 0.11, 0.12, W.beam); box(b, 0, y + H - 0.32, 0, w, 0.2, 0.05, C(W.board).multiplyScalar(0.8));
  for (let i = ends ? 0 : 1; i <= (ends ? n : n - 1); i++) { const x = -w / 2 + i * bw; post(b, x, y, 0.02, H, cr, W.col); if (!lite) { /* 雀替 */ for (const s of [-1, 1]) if (i + s >= 0 && i + s <= n) box(b, x + s * (cr + 0.13), y + H - 0.57, 0.02, 0.26, 0.12, 0.06, W.lat, Z0, 0, 0, s * -0.35); box(b, x, y + H - 0.12, 0.2, 0.12, 0.17, 0.34, W.beam, Z0); } }
  if (br) for (let i = 0; i <= n * 2; i++) dougong(b, -w / 2 + i * bw / 2, y + H, 0.02, br, i % 2 ? W.board : W.col, true);
}

/** 屋面片：F(t,s) 给出位置，一垄垄筒瓦顺坡而下；底下是望板，檐口一排椽子。t∈[-1,1] 顺檐，s 0 脊→1 檐 */
export function sheet(b, F, { rows, c, seg = 4, bump = 0.075, v0 = () => 0, wood = '#80583a', raf = 0, from = 0.5, y0 = 0 }) {
  const pos = [], idx = [], col = [], P = V3(), up = V3(), base = cc(c); let v = 0;
  const g = new THREE.BufferGeometry();
  for (let i = 0; i < rows; i++) { const tint = 0.86 + ((i * 7) % 5) * 0.055, q = v; for (let k = 0; k < 4; k++) { const t = -1 + 2 * (i + [0, 0.22, 0.5, 1][k] + (k === 2 ? 0.06 : 0)) / rows, tt = Math.max(-1, Math.min(1, t)), a = v0(tt); for (let j = 0; j <= seg; j++) { const s = a + (1 - a) * j / seg; F(tt, s, P); const h = k === 1 || k === 2 ? bump : 0; pos.push(P.x, P.y + h, P.z); const m = (k === 0 || k === 3 ? 0.62 : 1.08) * tint * (0.94 + 0.08 * ((j + i) % 2)); col.push(m, m, m); v++; } }
    for (let k = 0; k < 3; k++) for (let j = 0; j < seg; j++) { const A = q + k * (seg + 1) + j, B = A + seg + 1; idx.push(A, A + 1, B, B, A + 1, B + 1); } }
  const fix = (pos, idx, dn) => { /* 朝上/朝下理顺 */ for (let i = 0; i < idx.length; i += 3) { const [a, q, d] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], ux = pos[q] - pos[a], uz = pos[q + 2] - pos[a + 2], wx = pos[d] - pos[a], wz = pos[d + 2] - pos[a + 2], ny = uz * wx - ux * wz; if (dn ? ny > 0 : ny < 0) { const x = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = x; } } };
  fix(pos, idx, false); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); b.add(g, mat(), base, { stroke: 0.4, snow: 3 });
  // 望板与檐口
  /* 屋面是凹的，望板分得粗就会从瓦缝里拱出来：有椽子的近景屋顶多分两段，中间再往下让一点 */ const J = raf ? 5 : 3, n = Math.max(4, Math.min(14, rows >> 1)), p2 = [], i2 = []; for (let i = 0; i <= n; i++) { const t = -1 + 2 * i / n, a = v0(t); for (let j = 0; j <= J; j++) { F(t, a + (1 - a) * j / J, P); p2.push(P.x, P.y - (j < J ? 0.11 : 0.07), P.z); } F(t, 1, P); p2.push(P.x, P.y - 0.07, P.z, P.x, P.y + 0.035, P.z); } const g3i = []; for (let i = 0; i < n; i++) { const A = i * (J + 3), B = A + J + 3, K = A + J + 1, M = B + J + 1; for (let j = 0; j < J; j++) i2.push(A + j, B + j, A + j + 1, B + j, B + j + 1, A + j + 1); g3i.push(K, M, K + 1, M, M + 1, K + 1, K, K + 1, M, M, K + 1, M + 1); }
  fix(p2, i2, true); const mk = (p, i) => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setIndex(i); G.computeVertexNormals(); return G; }; b.add(mk(p2, i2), mat(), C(wood).multiplyScalar(0.95), { stroke: 0.6, snow: 0 }); { const e = mk(p2, g3i.filter((_, k) => k % 12 < 6)), f = mk(p2, g3i.filter((_, k) => k % 12 >= 6)); const o = { stroke: 0.3, snow: 1 }; b.add(e, mat(), base.clone().multiplyScalar(0.62), o); b.add(f, mat(), base.clone().multiplyScalar(0.62), o); }
  if (raf) { const A = V3(), B = V3(); for (let i = 0; i < raf; i++) { const t = -1 + 2 * (i + 0.5) / raf, a = Math.max(from, v0(t) + 0.02); if (a > 0.93) continue; F(t, a, A); F(t, 0.985, B); F(t, (a + 0.985) / 2, P); const dn = 0.115 + Math.max(0, (A.y + B.y) / 2 - P.y); A.y -= dn; B.y -= 0.115; stick(b, A, B, 0.036, 0.036, C(wood).multiplyScalar(1.15), { n: 4, ...Z0 }); } }
}

/** 双坡屋面：中间微微下凹，两头檐角扬起。与 under() 的弧度一致 */
export const sag = (s, rise) => rise * (1 - s) - Math.sin(s * Math.PI) * rise * 0.10;
export function slope(b, { x = 0, y, z = 0, w, run, rise, dir = 1, c, lift = 0.12, lite = false, wood, seg = 4, raf = true }) {
  const up = lift * 2.4, F = (t, s, P) => P.set(x + t * w / 2, y + sag(s, rise) + up * Math.pow(Math.abs(t), 8) * (0.25 + 0.75 * s * s) + up * 0.18 * s * s * s, z + dir * run * s);
  sheet(b, F, { rows: Math.max(4, Math.round(w / (lite ? 0.5 : 0.36))), c, seg: lite ? 3 : seg, raf: lite || !raf ? 0 : Math.round(w / 0.42), wood, from: 0.55 });
}
/** 双坡顶：正脊两端起翘，山面有博风板与悬鱼 */
export function gable(b, { x = 0, z = 0, y, w, d, rise, c, eave = 0.7, ridge = true, lite = false, wood = '#865838', lift = 0.14 }) {
  for (const dir of [1, -1]) slope(b, { x, y, z, w, run: d / 2 + eave, rise, dir, c, lite, wood, lift }); const up = lift * 2.4, dk = C(c).multiplyScalar(0.72), run = d / 2 + eave;
  if (ridge) { const n = 6; let p = null; for (let i = 0; i <= n; i++) { const t = -1 + 2 * i / n, q = V3(x + t * (w / 2), y + rise + 0.13 + up * 0.25 * Math.abs(t) ** 5, z); if (p) { const m = p.clone().add(q).multiplyScalar(0.5), a = Math.atan2(q.y - p.y, q.x - p.x), L = p.distanceTo(q); box(b, m.x, m.y, z, L * 1.03, 0.24, 0.17, dk, dull, 0, 0, a); box(b, m.x, m.y + 0.14, z, L * 1.03, 0.06, 0.25, dk, dull, 0, 0, a); } p = q; } for (const s of [-1, 1]) { const a = V3(x + s * (w / 2 - 0.12), y + rise + 0.24 + up * 0.25, z), e = a.clone().add(V3(s * 0.3, 0.2, 0)), f = e.clone().add(V3(s * 0.1, 0.26, 0)); stick(b, a, e, 0.1, 0.07, dk, { n: 5, snow: 3 }); stick(b, e, f, 0.07, 0.02, dk, { n: 5, snow: 3 }); } }
  for (const s of [-1, 1]) { for (const dir of [-1, 1]) for (let i = 0; i < 3; i++) { const H = k => y + sag(k, rise) + up * (0.25 + 0.75 * k * k) + up * 0.18 * k * k * k - 0.15, a = i / 3, e = (i + 1) / 3, z0 = dir * run * a, z1 = dir * run * e, L = Math.hypot(z1 - z0, H(e) - H(a)); box(b, x + s * (w / 2 - 0.05), (H(a) + H(e)) / 2, z + (z0 + z1) / 2, 0.055, 0.24, L * 1.03, wood, GR, -Math.atan2(H(e) - H(a), z1 - z0)); } if (!lite) { box(b, x + s * (w / 2 - 0.03), y + rise + up * 0.25 - 0.42, z, 0.05, 0.42, 0.24, wood, Z0); box(b, x + s * (w / 2 - 0.03), y + rise + up * 0.25 - 0.66, z, 0.05, 0.17, 0.17, wood, Z0, Math.PI / 4); } }
}

/** 攒尖/庑殿：n 边。rd 为正脊占面阔的比例（只在四边时用），檐角高高扬起 */
export function hip(b, { w, d = w, h, y, x = 0, z = 0, curl = 0.5, c = '#363c44', n = 4, rd = 0, wood = '#80583a', lite = false, pitch = 0.36, tip = true, chi = false }) {
  const T = Math.tan(Math.PI / n), HY = v => h * Math.pow(Math.max(0, 1 - v), 1.45), dk = C(c).multiplyScalar(0.7);
  for (let s = 0; s < n; s++) { const a = s / n * TAU, sn = Math.sin(a), cs = Math.cos(a), four = n === 4, side = four && s % 2 === 1, half = v => four ? (side ? v : rd + (1 - rd) * v) : v * T, dep = v => four && side ? rd + (1 - rd) * v : v, H1 = half(1), W = H1 * (side ? d : w);
    const F = (t, v, P) => { const l = t * H1, u = Math.min(1, Math.abs(l) / Math.max(1e-4, half(v))), e = Math.pow(u, 3.2) * curl * v * v * v, k = 1 + e * 0.11, D = dep(v) * k, Lx = l * (1 + e * 0.11); P.set(x + (sn * D + cs * Lx) * w / 2, y + HY(v) + e, z + (cs * D - sn * Lx) * d / 2); }, v0 = t => { const l = Math.abs(t) * H1; return four && !side ? Math.max(0, (l - rd) / (1 - rd)) : Math.min(1, l / H1); };
    sheet(b, F, { rows: Math.max(3, Math.round(W / pitch)), c, seg: lite ? 3 : 5, v0, wood, raf: lite ? 0 : Math.max(3, Math.round(W / 0.4)), from: 0.6 });
    // 垂脊与翘角
    const P = V3(), pts = []; for (let j = 0; j <= 6; j++) { F(1, v0(1) >= 1 ? 1 : 1, P); const v = j / 6, l = half(v) / H1; F(l, v, P); pts.push(P.clone().add(V3(0, 0.07, 0))); } const r0 = Math.min(0.1, w * 0.02 + 0.02); for (let j = 0; j < 6; j++) stick(b, pts[j], pts[j + 1], r0, r0, dk, { n: 5, snow: 3 }); if (tip) { const e = pts[6].clone().sub(pts[5]).normalize(), q = pts[6].clone().addScaledVector(e, w * 0.022).add(V3(0, w * 0.018, 0)), q2 = q.clone().addScaledVector(e, w * 0.008).add(V3(0, w * 0.026, 0)); stick(b, pts[6], q, r0, r0 * 0.7, dk, { n: 5, snow: 3 }); stick(b, q, q2, r0 * 0.7, r0 * 0.2, dk, { n: 5, snow: 3 }); for (const [p, k] of [[pts[6], 1.02], [q, 0.74]]) b.add(prim.sphere(6, 4), mat(p.x, p.y, p.z, 0, 0, 0, r0 * k, r0 * k, r0 * k), dk, { snow: 3 }); /* 接头处补圆，不露豁口 */ } }
  if (rd) { const L = rd * w; box(b, x, y + h + 0.12, z, L + 0.2, 0.34, 0.24, dk, dull); box(b, x, y + h + 0.31, z, L + 0.3, 0.07, 0.34, dk, dull); if (!chi) for (const s of [-1, 1]) { const p = V3(x + s * (L / 2 + 0.02), y + h + 0.2, z), q = p.clone().add(V3(s * 0.16, 0.45, 0)), e = q.clone().add(V3(-s * 0.2, 0.24, 0)); stick(b, p, q, 0.17, 0.12, dk, { n: 6, snow: 3 }); stick(b, q, e, 0.12, 0.03, dk, { n: 6, snow: 3 }); } }
}

/** 栏杆：望柱、寻杖、花格 */
export function rail(b, x0, x1, y, z, W, h = 0.85, k = 1) { const w = x1 - x0, n = Math.max(1, Math.round(w / 1.5)), bw = w / n; for (let i = 0; i <= n; i++) { box(b, x0 + i * bw, y + h / 2 + 0.05, z, 0.09, h + 0.12, 0.09, W.col, Z0); b.add(prim.sphere(6, 5), mat(x0 + i * bw, y + h + 0.14, z, 0, 0, 0, 0.055, 0.065, 0.055), C(W.col), TOP); } box(b, (x0 + x1) / 2, y + h, z, w, 0.07, 0.09, W.beam, TOP); for (const v of [0.1, h - 0.2]) box(b, (x0 + x1) / 2, y + v, z, w, 0.05, 0.05, W.beam, Z0); for (let i = 0; i < n; i++) lattice(b, x0 + (i + 0.5) * bw, y + (h - 0.1) / 2, z, bw - 0.09, h - 0.3, W.lat, k); }
/** 美人靠：临水的靠背长椅，靠背向外弯出去 */
export function bench(b, x0, x1, y, z, W) { const w = x1 - x0, m = (x0 + x1) / 2, n = Math.round(w / 0.15); box(b, m, y + 0.44, z - 0.12, w, 0.06, 0.42, W.board, TOP); box(b, m, y + 0.22, z, w, 0.4, 0.04, W.board, GR); for (let i = 0; i <= n; i++) { const x = x0 + w * i / n; stick(b, V3(x, y + 0.46, z + 0.06), V3(x, y + 0.72, z + 0.2), 0.016, 0.016, C(W.lat), { n: 4, ...Z0 }); stick(b, V3(x, y + 0.72, z + 0.2), V3(x, y + 0.95, z + 0.23), 0.016, 0.014, C(W.lat), { n: 4, ...Z0 }); } stick(b, V3(x0, y + 0.96, z + 0.23), V3(x1, y + 0.96, z + 0.23), 0.036, 0.036, C(W.beam), { n: 6, ...TOP }); }
/** 挂落：檐枋下一溜透空花牙 */
export const fringe = (b, w, y, W, h = 0.32) => { lattice(b, 0, y - h / 2, 0, w, h - 0.05, W.lat, 1); box(b, 0, y - h, 0, w, 0.035, 0.04, W.lat, Z0); for (const s of [-1, 1]) { box(b, s * (w / 2 - 0.12), y - h - 0.12, 0, 0.03, 0.26, 0.035, W.lat, Z0); box(b, s * (w / 2 - 0.12), y - h - 0.24, 0, 0.26, 0.03, 0.035, W.lat, Z0); } };
/** 红纱灯笼 */
export const lantern = (b, x, y, z, s = 1, emis = -1.15, c = '#e84a22') => { stick(b, V3(x, y, z), V3(x, y - 0.22 * s, z), 0.008, 0.008, C('#2a2018'), { n: 3, ...Z0 }); b.add(prim.sphere(12, 8), mat(x, y - 0.44 * s, z, 0, 0, 0, 0.21 * s, 0.235 * s, 0.21 * s), C(c), { emis, ...Z0 }); for (const k of [-1, 1]) b.add(prim.cyl(8), mat(x, y - 0.44 * s + k * 0.22 * s, z, 0, 0, 0, 0.1 * s, 0.05 * s, 0.1 * s), C('#8a6a34'), Z0); stick(b, V3(x, y - 0.68 * s, z), V3(x, y - 0.95 * s, z), 0.022 * s, 0.03 * s, C('#c83a1c'), { n: 4, ...Z0 }); };
