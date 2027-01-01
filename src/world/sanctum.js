import * as THREE from 'three';
import { GeoBuilder, prim, mat, stick, V3, C, TAU, rng } from '../core/util.js';
import { solidMaterial } from '../core/glsl.js';
import { Z0, TOP, GR, WOODS, box, sub, post, hip, gable, rail, lattice, dougong } from './timber.js';
import { hall, roof } from './buildings.js';

/**
 * 山里的寺与观。
 * 寺照唐代木构（佛光寺、南禅寺）：台基低，柱粗，斗拱疏朗硕大、两重下昂，补间只一朵人字拱，出檐极远，屋面平缓，脊端一对鸱尾；白壁、直棂窗、板门。
 * 观照武当、青城：石台一层层叠上山，正中一道长阶，木牌坊、配殿、八卦亭，最上是重檐歇山的三清殿，青瓦。
 */
const RED = '#8c5038', TIM = '#7f5a3e', TIM2 = '#a07852', PLA = '#d9cfb9', STN = '#8d8a82', STN2 = '#a29e94', TILE = '#3b4147', IN = '#ffb868';
const mesh = b => { const g = new THREE.Group(); g.add(new THREE.Mesh(b.ranked(), solidMaterial())); return g; };

/** 柱头铺作：栌斗上出两跳华拱、两重下昂，朝 +z 挑出约 1.5，高约 1.3 */
function puzuo(b, x, y, z, s, lite) {
  const q = (oy, oz, w, h, d, c, rx = 0, ox = 0) => box(b, x + ox * s, y + oy * s, z + oz * s, w * s, h * s, d * s, c, Z0, rx), ang = (y0, z0, y1, z1, c) => q((y0 + y1) / 2, (z0 + z1) / 2, 0.15, 0.17, Math.hypot(z1 - z0, y1 - y0), c, Math.atan2(y0 - y1, z1 - z0));
  q(0.11, 0, 0.38, 0.22, 0.38, TIM); q(0.31, 0, 0.95, 0.15, 0.14, TIM2); q(0.31, 0.2, 0.15, 0.16, 0.85, TIM2); q(0.55, 0, 1.3, 0.15, 0.14, TIM2); q(0.55, 0.38, 0.15, 0.16, 1.2, TIM2); q(0.43, 0.56, 0.2, 0.1, 0.2, TIM);
  ang(1.0, 0.05, 0.62, 1.28, TIM2); ang(1.25, 0.15, 0.86, 1.68, TIM2); q(0.67, 0.92, 0.2, 0.1, 0.2, TIM); q(0.8, 0.92, 0.95, 0.14, 0.13, TIM2); q(1.08, 1.38, 1.1, 0.14, 0.13, TIM2);
  if (!lite) for (const e of [-1, 0, 1]) { q(1.2, 1.38, 0.19, 0.1, 0.19, TIM, 0, e * 0.44); q(0.92, 0.92, 0.17, 0.1, 0.17, TIM, 0, e * 0.38); if (e) q(0.43, 0, 0.17, 0.1, 0.17, TIM, 0, e * 0.38); }
}
/** 补间：一朵人字拱 */
function renzi(b, x, y, z, s) { for (const e of [-1, 1]) { stick(b, V3(x + e * 0.62 * s, y + 0.02, z), V3(x + e * 0.3 * s, y + 0.2 * s, z), 0.06 * s, 0.07 * s, C(TIM2), { n: 4, ...Z0 }); stick(b, V3(x + e * 0.3 * s, y + 0.2 * s, z), V3(x, y + 0.5 * s, z), 0.07 * s, 0.07 * s, C(TIM2), { n: 4, ...Z0 }); } box(b, x, y + 0.56 * s, z, 0.24 * s, 0.14 * s, 0.24 * s, TIM, Z0); }

/** 一面墙（朝 +z）：柱、重楣、间里的板门、直棂窗、白壁，再上是铺作层 */
function front(b, { w, H, kinds, y, cr, s, glow, r, lite = false, ends = true, open = false, eb = 2.6, pla = PLA }) {
  const n = kinds.length, bw = w / n;
  for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * bw, k = kinds[i], iw = bw - cr * 1.7, h = H - 0.55;
    const pl = (cy, hh, ww = iw, cx = 0) => box(b, x + cx, y + cy, -0.03, ww, hh, 0.14, C(pla).multiplyScalar(r.range(0.94, 1.03)), { stroke: 0.35, snow: 0, shade: v => 0.84 + 0.18 * Math.min(1, Math.max(0, v.y - y - 0.1) / 1.2) });
    if (k === 'wall') pl(h / 2, h);
    else if (k === 'win') { const sill = h * 0.4, wh = h - sill - 0.22, ww = iw * 0.84; pl(sill / 2, sill); pl(h - 0.1, 0.24); for (const e of [-1, 1]) pl(sill + wh / 2, wh, (iw - ww) / 2, e * (iw + ww) / 4); box(b, x, y + sill + wh / 2, -0.07, ww, wh, 0.04, IN, { emis: glow * r.range(0.75, 1.1), ...Z0 }); for (const e of [-1, 1]) { box(b, x, y + sill + wh / 2 + e * wh / 2, 0.05, ww + 0.2, 0.11, 0.16, RED, Z0); box(b, x + e * ww / 2, y + sill + wh / 2, 0.05, 0.1, wh, 0.16, RED, Z0); } const m = Math.max(5, Math.round(ww / (lite ? 0.26 : 0.17))); for (let j = 1; j < m; j++) box(b, x - ww / 2 + ww * j / m, y + sill + wh / 2, 0.03, 0.065, wh, 0.065, RED, Z0, 0, Math.PI / 4); }
    else { /* 板门：厚木两扇，几排门钉；正中那间敞着，里头有灯 */ const op = open && i === n >> 1, dw = iw * 0.86, dh = h - 0.16; box(b, x, y + h - 0.05, 0.04, iw, 0.16, 0.2, RED, Z0); for (const e of [-1, 1]) box(b, x + e * (iw + dw) / 4, y + dh / 2, 0.02, (iw - dw) / 2, dh, 0.16, RED, Z0); if (op) box(b, x, y + dh / 2, -0.5, dw, dh, 0.05, IN, { emis: glow * 1.15, ...Z0 }); box(b, x, y + 0.08, 0.06, iw, 0.16, 0.2, TIM, Z0);
      for (const e of [-1, 1]) { const q = op ? sub(b, x + e * dw / 2, 0, 0.05, e * 1.25) : b, cx = op ? -e * dw / 4 : x + e * dw / 4; box(q, cx, y + dh / 2 + 0.08, 0, dw / 2 - 0.02, dh - 0.16, 0.09, C(RED).multiplyScalar(0.94 + 0.08 * (e > 0)), GR); if (!lite) for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) box(q, cx + (u - 1.5) * dw * 0.11, y + dh * (0.2 + v * 0.2), 0.055, 0.06, 0.06, 0.05, '#b08a50', Z0); } }
  }
  /* 重楣 */ box(b, 0, y + H - 0.11, 0, w + (ends ? 0.5 : 0), 0.22, 0.2, RED, Z0); box(b, 0, y + H - 0.48, 0, w, 0.13, 0.17, RED, Z0); box(b, 0, y + H - 0.3, -0.02, w, 0.26, 0.1, pla, Z0); for (let i = 0; i < n * 3; i++) box(b, -w / 2 + (i + 0.5) * bw / 3, y + H - 0.3, 0.02, 0.1, 0.26, 0.13, RED, Z0);
  for (let i = ends ? 0 : 1; i <= (ends ? n : n - 1); i++) { const x = -w / 2 + i * bw, e = i === 0 || i === n; post(b, x, y, 0.02, H, cr, RED); if (!(ends && e)) puzuo(b, x, y + H, 0, s, lite); }
  /* 铺作层：白壁衬着，几道柱头枋 */ box(b, 0, y + H + 0.66 * s, -0.08, w, 1.32 * s, 0.1, pla, Z0); for (const v of [0.72, 1.02]) box(b, 0, y + H + v * s, 0, w, 0.13 * s, 0.15 * s, TIM2, Z0); box(b, 0, y + H + 1.34 * s, 1.38 * s, w + eb * s, 0.17 * s, 0.17 * s, TIM, Z0);
  for (let i = 0; i < n; i++) renzi(b, -w / 2 + (i + 0.5) * bw, y + H, 0.02, s);
}
/** 四面一圈 */
function ring(b, { w, d, H, y, f, bk, sd, cr, s, glow, r, lite, open }) {
  const o = { H, y, cr, s, glow, r, lite }; front(sub(b, 0, 0, d / 2), { w, kinds: f, open, ...o }); front(sub(b, 0, 0, -d / 2, Math.PI), { w, kinds: bk, ...o, lite: true }); for (const e of [-1, 1]) front(sub(b, e * w / 2, 0, 0, e * Math.PI / 2), { w: d, kinds: sd, ends: false, ...o, lite: true });
  for (const e of [-1, 1]) for (const f2 of [-1, 1]) { const q = sub(b, e * w / 2, 0, f2 * d / 2, Math.atan2(e, f2)); puzuo(q, 0, y + H, 0, s * 1.3, lite); }
}
/** 鸱尾：一片厚鳍，从脊端竖起，尖朝里弯 */
let _chi; function chi(b, x, y, z, e, s) {
  if (!_chi) { const h = new THREE.Shape(); h.moveTo(-0.95, 0); h.lineTo(0.14, 0); h.bezierCurveTo(0.34, 0.5, 0.3, 1.15, -0.02, 1.5); h.bezierCurveTo(-0.2, 1.68, -0.5, 1.72, -0.72, 1.56); h.bezierCurveTo(-0.45, 1.5, -0.26, 1.3, -0.26, 1.02); h.bezierCurveTo(-0.28, 0.72, -0.5, 0.52, -0.95, 0.46); _chi = new THREE.ExtrudeGeometry(h, { depth: 0.3, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 6 }); _chi.translate(0, 0, -0.15); _chi.deleteAttribute('uv'); }
  const q = sub(b, x, 0, z, e > 0 ? 0 : Math.PI); q.add(_chi, mat(0, y, 0, 0, 0, 0, s), C(TILE).multiplyScalar(0.72), { stroke: 0.5, snow: 2 }); for (let i = 0; i < 5; i++) { const a = 0.2 + i * 0.27; box(q, (0.21 - i * i * 0.012) * s, y + a * s, 0, 0.1 * s, 0.07 * s, 0.4 * s, C(TILE).multiplyScalar(0.6), Z0, 0, 0, 0.35); }
}
/** 庑殿顶：坡缓檐远 */
function wudian(b, { w, d, y, h, rd, curl = 0.5, big = 1, pitch = 0.42 }) { hip(b, { w, d, h, y, curl, c: TILE, rd, pitch, tip: false, wood: TIM, chi: true }); b.add(prim.box(), mat(0, y + 0.1, 0, 0, 0, 0, w * 0.66, 0.06, d * 0.6), C('#6a4c36'), Z0); for (const e of [-1, 1]) chi(b, e * (rd * w / 2 - 0.05), y + h + 0.02, 0, e, big); }
/** 石台与正面的踏道 */
function plinth(b, w, d, y, h, sw) { box(b, 0, y + h / 2 - 1, 0, w, h + 2, d, STN, { stroke: 0.9, snow: 1 }); box(b, 0, y + h - 0.06, 0, w + 0.24, 0.16, d + 0.24, STN2, { stroke: 0.6, snow: 1 }); if (sw) steps(b, 0, d / 2 + h * 1.7, y, d / 2, y + h, sw); }
/** 石阶：从 (z0,y0) 上到 (z1,y1)，两侧垂带 */
function steps(b, x, z0, y0, z1, y1, w) { const n = Math.max(2, Math.round((y1 - y0) / 0.19)), dz = (z1 - z0) / n, dy = (y1 - y0) / n; for (let i = 0; i < n; i++) box(b, x, y0 + (i + 1) * dy / 1 - 0.5 - dy * 0.1, z0 + (i + 0.5) * dz, w, 1, Math.abs(dz) + 0.05, C(STN2).multiplyScalar(0.92 + ((i * 7) % 5) * 0.035), { stroke: 0.7, snow: 0.9 }); const L = Math.hypot(z1 - z0, y1 - y0), a = Math.atan2(y1 - y0, z0 - z1); for (const e of [-1, 1]) box(b, x + e * (w / 2 + 0.2), (y0 + y1) / 2 - 0.1, (z0 + z1) / 2, 0.4, 0.5, L + 0.2, STN, { stroke: 0.7, snow: 1 }, a); }

/** 条石护壁：沿台边一层层砌，长短错缝，深浅不一 */
function ashlar(b, x0, z0, x1, z1, top, h, seed = 3) { const L = Math.hypot(x1 - x0, z1 - z0), q = sub(b, (x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0)), k = rng(seed), H = 0.62; for (let v = 0; v * H < h; v++) for (let u = -L / 2 - (v % 2) * 0.5; u < L / 2;) { const l = k.range(1.1, 2.1), a = Math.max(-L / 2, u), e = Math.min(L / 2, u + l); u += l; if (e - a < 0.25) continue; box(q, (a + e) / 2, top - (v + 0.5) * H, 0.02, e - a - 0.05, H - 0.045, 0.12 + 0.05 * k(), C('#a19d93').multiplyScalar(k.range(0.8, 1.12)), { stroke: 0.9, snow: 0.5 }); } }

/** 唐殿。bays 面阔、side 进深的间数；ge 为两层楼阁 */
function* tang(b, { w, d, H = 3.6, bays = 5, side = 3, y = 0, base = 1, r, glow = 1, s = 1, rh = 3.4, ge = false, gate = false, lite = false, sw = 4 }) {
  plinth(b, w + 3, d + 3, y, base, sw); y += base; const f = Array.from({ length: bays }, (_, i) => Math.abs(i - (bays - 1) / 2) < (bays > 5 ? 2.1 : bays > 3 ? 1.1 : 0.6) ? 'door' : 'win'), bk = f.map((_, i) => gate && i === bays >> 1 ? 'door' : 'wall'), sd = Array.from({ length: side }, (_, i) => i === side - 1 && side > 2 ? 'win' : 'wall'), o = { r, glow, cr: 0.2 * (0.6 + 0.4 * s), s, lite, open: true };
  yield; ring(b, { w, d, H, y, f, bk, sd, ...o }); yield; let yy = y + H + 1.02 * s; const ov = 2.45 * s;
  if (ge) { /* 腰檐、平坐、上层 */ hip(b, { w: w + ov * 2, d: d + ov * 2, h: 2.1, y: yy, curl: 0.5, c: TILE, rd: 0.42, pitch: 0.42, tip: false, wood: TIM, chi: true }); const w2 = w * 0.86, d2 = d * 0.8, y2 = yy + 1.5, H2 = H * 0.78; box(b, 0, y2 - 0.35, 0, w2 + 0.4, 0.7, d2 + 0.4, TIM, GR); box(b, 0, y2 + 0.06, 0, w2 + 2.1, 0.16, d2 + 2.1, TIM2, TOP); for (const [ry, L, x, z] of [[0, w2 + 1.9, 0, d2 / 2 + 0.95], [Math.PI, w2 + 1.9, 0, -d2 / 2 - 0.95], [Math.PI / 2, d2 + 1.9, w2 / 2 + 0.95, 0], [-Math.PI / 2, d2 + 1.9, -w2 / 2 - 0.95, 0]]) { const q = sub(b, x, 0, z, ry), n = Math.round(L / 1.6); rail(q, -L / 2, L / 2, y2 + 0.14, 0, { col: RED, beam: RED, lat: RED }, 0.72, 1); for (let i = 0; i <= n; i++) { box(q, -L / 2 + i * L / n, y2 - 0.12, -0.35, 0.14, 0.16, 0.8, TIM2, Z0); box(q, -L / 2 + i * L / n, y2 - 0.3, -0.55, 0.14, 0.16, 0.5, TIM, Z0); } } ring(b, { w: w2, d: d2, H: H2, y: y2 + 0.14, f, bk, sd, ...o, open: false }); yy = y2 + 0.14 + H2 + 1.02 * s; yield; wudian(b, { w: w2 + ov * 2, d: d2 + ov * 2, y: yy, h: rh, rd: 0.44, curl: 0.55, big: 1.05 }); return; }
  wudian(b, { w: w + ov * 2, d: d + ov * 2, y: yy, h: rh, rd: Math.max(0.3, 1 - (d + ov * 2) / (w + ov * 2) + 0.07), curl: 0.5 + 0.1 * s, big: 0.5 + 0.55 * s }); if (bays > 4) { const q = sub(b, 0, 0, d / 2 + 0.5); box(q, 0, y + H + 0.35, 0, 1.0, 1.35, 0.1, '#33261e', Z0, 0.22); for (const e of [-1, 1]) { box(q, e * 0.53, y + H + 0.35, 0.02, 0.1, 1.5, 0.14, '#a8803e', Z0, 0.22); box(q, 0, y + H + 0.35 + e * 0.7, 0.02 + e * 0.15, 1.15, 0.1, 0.14, '#a8803e', Z0, 0.22); } }
}
/**
 * 八角木塔，照应县佛宫寺释迦塔：石台两层；底层外头一圈回廊，重檐；往上每层先出一圈平坐，再立柱起楼，一层比一层收一点；
 * 斗拱一朵挨着一朵，木色不上漆。每层楼板到檐枋 2.7 米，人站得直。w 为底层两对边的距离。
 */
export function* muta(b, { n = 5, w = 7.2, H = 2.7, y = 0, r, glow = 1, sw = 2.4, deep = 3 }) {
  const K8 = Math.cos(Math.PI / 8), T8 = Math.tan(Math.PI / 8), BD = '#8d6b4c', RW = '#a2674c', W = { col: TIM, beam: TIM2, lat: TIM }, oct = (R, h, yc, c, o = GR) => b.add(prim.cyl(8), mat(0, yc, 0, 0, Math.PI / 8, 0, R / K8, h, R / K8), C(c), o);
  const face = (q, R) => { const a = q * Math.PI / 4; return sub(b, Math.sin(a) * R, 0, Math.cos(a) * R, a); }, corner = (q, R) => { const a = (q + 0.5) * Math.PI / 4; return sub(b, Math.sin(a) * R / K8, 0, Math.cos(a) * R / K8, a); };
  const eave = (R, yy, h, far, top) => { hip(b, { w: R * 2, d: R * 2, n: 8, h, y: yy, curl: 0.3, c: TILE, pitch: 0.44, tip: false, wood: TIM, lite: far }); oct(R * 0.74, 0.06, yy + 0.05, '#5f4633', Z0); for (let q = 0; q < 8; q++) duo(corner(q, R * 0.985), yy + 0.24); };
  const B0 = w / 2 + 3.5; oct(B0 + 0.9, deep + 0.55, y + 0.55 - (deep + 0.55) / 2, STN, { stroke: 0.9, snow: 1 }); oct(B0 + 1.0, 0.14, y + 0.52, STN2, { stroke: 0.6, snow: 1 }); oct(B0 - 0.5, 0.6, y + 0.82, STN, { stroke: 0.9, snow: 1 }); oct(B0 - 0.42, 0.14, y + 1.08, STN2, { stroke: 0.6, snow: 1 }); steps(b, 0, B0 + 2.1, y, B0 - 0.6, y + 1.12, sw); y += 1.14;
  for (let i = 0; i < n; i++) { yield; const top = i === n - 1, D = w * (1 - i * 0.07), R = D / 2, s = 0.6 - i * 0.02, far = i > 2; let h = H;
    if (i) { /* 平坐：短短一圈斗拱托着外挑的楼板，四周勾栏 */ const A = R + 0.95; oct(R + 0.04, 0.8, y + 0.36, TIM); for (let q = 0; q < 8; q++) { puzuo(corner(q, R), 0, y, 0, 0.5, true); puzuo(face(q, R), 0, y, 0, 0.46, true); rail(face(q, A - 0.08), -(A - 0.08) * T8, (A - 0.08) * T8, y + 0.78, 0, W, 0.82, 1); } oct(A, 0.13, y + 0.72, TIM2, TOP); y += 0.79; }
    for (let q = 0; q < 8; q++) { const F = face(q, R); front(F, { w: D * T8, kinds: q % 2 ? ['win'] : ['win', 'door', 'win'], H: h, y, cr: 0.13, s: i ? s : 0.3, glow, r, lite: true, ends: false, open: !i && !q, eb: 1.14, pla: i ? BD : RW }); post(corner(q, R), 0, y, 0.02, h, 0.19, RED); }
    if (!i) { /* 回廊与下层檐，上面再露一截墙，托起第二重檐 */ const G = R + 1.75; for (let q = 0; q < 8; q++) { const c = corner(q, G), F = face(q, G), L = 2 * G * T8; post(c, 0, y, 0, 2.75, 0.17, RED); puzuo(c, 0, y + 2.75, 0, 0.34, true); for (const u of [-1 / 6, 1 / 6]) { post(F, u * L, y, 0, 2.75, 0.13, RED); puzuo(F, u * L, y + 2.75, 0, 0.32, true); } box(F, 0, y + 2.64, 0, L, 0.22, 0.16, TIM2, Z0); box(F, 0, y + 2.3, 0, L, 0.1, 0.1, TIM2, Z0); } eave(G + 1.15, y + 3.12, 3.1, false); oct(R + 0.02, 1.9, y + 3.6, RW, { stroke: 0.5, snow: 0 }); h = 4.55; }
    const yb = y + h; for (let q = 0; q < 8; q++) { const c = corner(q, R), F = face(q, R); puzuo(c, 0, yb, 0, s * 1.16, far); if (!i || q % 2) puzuo(F, 0, yb, 0, s, true); if (!i) { box(F, 0, yb - 0.12, 0.05, D * T8, 0.22, 0.2, TIM2, Z0); post(c, 0, yb - 0.9, 0.02, 0.9, 0.19, RED, { base: false }); box(F, 0, yb + 1.34 * s, 1.38 * s, D * T8 + 1.14 * s, 0.17 * s, 0.17 * s, TIM, Z0); for (const v of [0.72, 1.02]) box(F, 0, yb + v * s, 0, D * T8, 0.13 * s, 0.15 * s, TIM2, Z0); } } if (!i) oct(R - 0.02, 1.4 * s, yb + 0.66 * s, BD, Z0);
    /* 第三层正面挂一块匾 */ if (i === 2) { const q = face(0, R + 0.95); box(q, 0, yb + 0.1, 0.1, 0.85, 1.15, 0.09, '#33261e', Z0, 0.2); for (const e of [-1, 1]) { box(q, e * 0.45, yb + 0.1, 0.12, 0.09, 1.28, 0.13, '#a8803e', Z0, 0.2); box(q, 0, yb + 0.1 + e * 0.6, 0.12 + e * 0.12, 0.98, 0.09, 0.13, '#a8803e', Z0, 0.2); } }
    const Ro = R + 2.0 - i * 0.05; y = yb + 1.22 * s; eave(Ro, y, top ? 3.3 : 2.5, far, top); y += top ? 3.25 : 0.5; }
  /* 塔刹：砖座、仰莲、相轮、宝珠 */ const br = C('#6f6044'); oct(0.72, 0.75, y + 0.05, '#85735c', { stroke: 0.7, snow: 1 }); b.add(new THREE.LatheGeometry([[0.5, 0], [0.86, 0.34], [0.7, 0.44], [0.9, 0.78], [0.3, 0.86], [0, 0.9]].map(p => new THREE.Vector2(...p)), 16), mat(0, y + 0.42, 0), br, { stroke: 0.5, snow: 1 }); stick(b, V3(0, y + 1, 0), V3(0, y + 5.1, 0), 0.075, 0.03, br); for (let i = 0; i < 6; i++) b.add(new THREE.TorusGeometry(0.56 - i * 0.055, 0.055, 5, 16), mat(0, y + 1.65 + i * 0.36, 0, Math.PI / 2), br); b.add(prim.sphere(8, 6), mat(0, y + 4.1, 0, 0, 0, 0, 0.2, 0.13, 0.2), br); b.add(prim.sphere(9, 7), mat(0, y + 4.85, 0, 0, 0, 0, 0.16, 0.22, 0.16), C('#9a8048'));
  return y + 5.1;
}
/** 檐角的铜铎：一只敞口小铜钟，铃舌下坠一片迎风的铜叶 */
function duo(q, y) {
  const sw = v => 10 + Math.max(0, y - v.y), o = { sway: sw, stroke: 0.35, snow: 0 }, br = C('#6b6a4a'), G = duo.g ??= new THREE.LatheGeometry([[0.02, 0], [0.085, -0.02], [0.115, -0.1], [0.125, -0.24], [0.175, -0.36]].map(p => new THREE.Vector2(...p)), 9);
  stick(q, V3(0, y + 0.02, 0), V3(0, y - 0.15, 0), 0.014, 0.014, br, { n: 4, ...o }); q.add(G, mat(0, y - 0.14, 0), br, o); q.add(G, mat(0, y - 0.145, 0, 0, 0, 0, -0.93, 0.97, 0.93), C('#34342a'), o);
  stick(q, V3(0, y - 0.3, 0), V3(0, y - 0.68, 0), 0.01, 0.01, br, { n: 4, ...o }); q.add(prim.sphere(7, 5), mat(0, y - 0.79, 0, 0, 0, 0, 0.1, 0.14, 0.012), C('#7d7448'), o);
}
/** 回廊：一面白壁开直棂窗，一面敞着立柱，双坡瓦顶 */
function lang(b, x0, z0, x1, z1, y, { r, glow }) { const L = Math.hypot(x1 - x0, z1 - z0), q = sub(b, (x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0)), n = Math.max(2, Math.round(L / 3)), bw = L / n; box(q, 0, y - 0.7, 0, L + 0.8, 1.9, 3.4, STN, { stroke: 0.9, snow: 1 }); y += 0.25; for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * bw; if (i % 2) { box(q, x, y + 1.25, 1.1, bw, 2.5, 0.16, PLA, { stroke: 0.35, snow: 0 }); continue; } box(q, x, y + 0.5, 1.1, bw, 1, 0.16, PLA, { stroke: 0.35, snow: 0 }); box(q, x, y + 2.3, 1.1, bw, 0.4, 0.16, PLA, Z0); box(q, x, y + 1.55, 1.04, bw, 1.1, 0.05, IN, { emis: glow * 0.5, ...Z0 }); for (let j = 1; j < 11; j++) box(q, x - bw / 2 + bw * j / 11, y + 1.55, 1.12, 0.07, 1.1, 0.07, RED, Z0); } for (let i = 0; i <= n; i++) { const x = -L / 2 + i * bw; for (const e of [-1, 1]) { post(q, x, y, e * 1.1, 2.55, 0.11, RED, { base: e < 0 }); box(q, x, y + 2.64, e * 1.1, 0.7, 0.13, 0.13, TIM2, Z0); } } for (const e of [-1, 1]) box(q, 0, y + 2.5, e * 1.1, L, 0.16, 0.14, RED, Z0); gable(q, { y: y + 2.72, w: L + 0.5, d: 2.4, rise: 0.95, c: TILE, eave: 0.75, lite: true, wood: TIM, lift: 0.05 }); }
const urn = (b, x, y, z, s = 1, c = '#5c5a4a') => { b.add(new THREE.LatheGeometry([[0.4, 0], [0.75, 0.3], [0.8, 0.75], [0.62, 0.95], [0.7, 1.05]].map(p => new THREE.Vector2(...p)), 14), mat(x, y + 0.25 * s, z, 0, 0, 0, s), C(c), { stroke: 0.4 }); for (let i = 0; i < 3; i++) stick(b, V3(x + Math.sin(i * 2.1) * 0.45 * s, y, z + Math.cos(i * 2.1) * 0.45 * s), V3(x + Math.sin(i * 2.1) * 0.5 * s, y + 0.4 * s, z + Math.cos(i * 2.1) * 0.5 * s), 0.09 * s, 0.11 * s, C(c), { n: 5 }); };

/** 枫山寺：山门、回廊、塔院，七间大殿坐在高一层的石台上，背靠着山 */
export function* temple() {
  const b = new GeoBuilder(), r = rng(41), g = { r, glow: 1 };
  box(b, 0, -4.4, 0.5, 46, 10, 31, STN, { stroke: 0.95, snow: 1 }); box(b, 0, 0.62, 0.5, 46.3, 0.16, 31.3, STN2, { stroke: 0.7, snow: 1 }); box(b, 0, 0.2, -13, 34, 5.6, 20, STN, { stroke: 0.95, snow: 1 }); box(b, 0, 3.0, -13, 34.3, 0.16, 20.3, STN2, { stroke: 0.7, snow: 1 });
  ashlar(b, -23, 16, 23, 16, 0.55, 5, 3); ashlar(b, -23, -12, -23, 16, 0.55, 5, 4); ashlar(b, 23, 16, 23, -12, 0.55, 3, 5); ashlar(b, -17, -3, 17, -3, 2.9, 2.2, 6);
  steps(b, 0, 2, 0.65, -3, 3.05, 5); steps(b, 0, 25, -3.4, 16, 0.65, 4.4); yield* tang(sub(b, 0, 0, -12.5), { w: 20, d: 10.4, H: 3.7, bays: 7, side: 4, y: 3.05, base: 0.9, rh: 3.9, s: 1.05, ...g, sw: 5 }); yield;
  yield* tang(sub(b, 0, 0, 11), { w: 9, d: 5, H: 3, bays: 3, side: 2, y: 0.65, base: 0.5, rh: 2.3, s: 0.7, gate: true, ...g, sw: 3.4 }); for (const e of [-1, 1]) { yield; lang(b, e * 5.6, 11, e * 21, 11, 0.65, g); } yield; lang(b, 21, 10, 21, -6, 0.65, g); lang(b, -21, -6, -21, 10, 0.65, g); yield;
  yield* muta(sub(b, -13.4, 0, 2.2), { n: 3, w: 5.8, y: 0.65, deep: 0.6, sw: 2, ...g }); yield; urn(b, 0, 0.7, 4.6, 1.1); yield; return mesh(b);
}
/** 雪岭古寺：正中一座两层楼阁，两厢相对，一角钟楼，一角木塔，窗里总有灯 */
export function* snowTemple() {
  const b = new GeoBuilder(), r = rng(77), g = { r, glow: 0.8 }, W = WOODS[0];
  b.add(prim.box(), mat(0, -3.4, -2, 0, 0, 0, 44, 8, 38), C('#7c7a74'), { stroke: 0.95, snow: 1 }); ashlar(b, -22, 17, 22, 17, 0.5, 1.9, 7); ashlar(b, -22, -6, -22, 17, 0.5, 1.9, 8); ashlar(b, 22, 17, 22, -6, 0.5, 1.9, 9); yield; yield* tang(sub(b, 0, 0, -9), { w: 15, d: 9.4, H: 3.6, bays: 5, side: 3, y: 0.6, base: 1.3, rh: 3.6, s: 1, ge: true, ...g, sw: 4.4 }); yield;
  yield* tang(sub(b, 0, 0, 11.6), { w: 8.6, d: 4.6, H: 3, bays: 3, side: 2, y: 0.6, base: 0.45, rh: 2.2, s: 0.68, gate: true, ...g, sw: 3.2 }); for (const e of [-1, 1]) { yield* tang(sub(b, e * 15.2, 0, 1.6, -e * Math.PI / 2), { w: 9, d: 4.8, H: 2.8, bays: 3, side: 2, y: 0.6, base: 0.5, rh: 2.1, s: 0.66, lite: true, ...g, sw: 2.4 }); lang(b, e * 5.4, 11.6, e * 20, 11.6, 0.6, g); } yield;
  { /* 钟楼：下层木屋，上层敞着，挂一口铜钟 */ const x = 15, z = -12, q = sub(b, x, 0, z); for (let k = 0; k < 4; k++) front(sub(b, x + Math.sin(k * Math.PI / 2) * 2.3, 0, z + Math.cos(k * Math.PI / 2) * 2.3, k * Math.PI / 2), { w: 4.6, H: 2.5, y: 0.6, kinds: k ? ['wall', 'wall', 'wall'] : ['wall', 'door', 'wall'], r, glow: 0.7, cr: 0.15, s: 0.5, lite: true, ends: !(k % 2) }); box(q, 0, 3.72, 0, 5.9, 0.16, 5.9, TIM2, TOP); for (let k = 0; k < 4; k++) { const p = sub(b, x + Math.sin(k * Math.PI / 2) * 2.7, 0, z + Math.cos(k * Math.PI / 2) * 2.7, k * Math.PI / 2); rail(p, -2.7, 2.7, 3.8, 0, { col: RED, beam: RED, lat: RED }, 0.66, 1); box(p, 0, 6.5, -0.7, 4.5, 0.24, 0.18, RED, Z0); for (const u of [-2, 0, 2]) puzuo(p, u, 6.6, -0.7, 0.6, true); } for (const p of [-1, 1]) for (const u of [-1, 1]) post(b, x + p * 2, 3.8, z + u * 2, 2.8, 0.17, RED, { base: false }); b.add(new THREE.LatheGeometry([[0.86, -1.9], [0.8, -1.4], [0.7, -0.5], [0.45, -0.1], [0, 0]].map(p => new THREE.Vector2(...p)), 18), mat(x, 6.4, z), C('#7e7a50'), { stroke: 0.4, snow: 0 }); hip(sub(b, x, 0, z), { w: 8.2, d: 8.2, h: 2.4, y: 7.2, curl: 0.5, c: TILE, pitch: 0.42, tip: false, wood: TIM }); } yield;
  yield* muta(sub(b, -14.6, 0, -12), { n: 5, w: 6, y: 0.6, deep: 0.6, sw: 2, ...g }); urn(b, 0, 0.65, 4, 1); yield;  return mesh(b);
}

/** 木牌坊：四柱三间，中间高两边低，各压一道小瓦檐 */
function paifang(b, y, z, W, T) { const q = sub(b, 0, 0, z), X = [-5.4, -2.3, 2.3, 5.4], H = [4.3, 5.6, 5.6, 4.3]; X.forEach((x, i) => { box(q, x, y + 0.35, 0, 0.7, 0.9, 1.5, STN2, { stroke: 0.7, snow: 1 }); post(q, x, y, 0, H[i], 0.2, W.col, { base: false }); for (const e of [-1, 1]) stick(q, V3(x, y + 2, 0), V3(x, y + 0.4, e * 1.05), 0.08, 0.1, C(W.beam), { n: 5, ...Z0 }); }); for (const [x, w, h] of [[0, 4.6, 5.6], [-3.85, 3.1, 4.3], [3.85, 3.1, 4.3]]) { box(q, x, y + h - 0.2, 0, w + 0.5, 0.28, 0.24, W.beam, Z0); box(q, x, y + h - 1.15, 0, w, 0.2, 0.2, W.beam, Z0); if (x) lattice(q, x, y + h - 0.68, 0, w - 0.4, 0.66, W.lat, 1); else { box(q, 0, y + h - 0.68, 0, 2.2, 0.72, 0.1, '#33281f', Z0); for (const e of [-1, 1]) box(q, 0, y + h - 0.68, e * 0.06, 1.3, 0.36, 0.02, '#a8894e', Z0); lattice(q, -1.65, y + h - 0.68, 0, 0.95, 0.66, W.lat, 1); lattice(q, 1.65, y + h - 0.68, 0, 0.95, 0.66, W.lat, 1); } const n = x ? 3 : 5; for (let i = 0; i < n; i++) for (const e of [0, Math.PI]) dougong(sub(q, x + (i / (n - 1) - 0.5) * (w - 0.3), 0, 0, e), 0, y + h - 0.02, 0, 0.72, i % 2 ? W.board : W.col, true); gable(q, { x, y: y + h + 0.32, w: w + 1.1, d: 0.9, rise: 0.8, c: T, eave: 0.8, lift: 0.2, wood: W.beam }); } }
/** 八卦亭：八角石台两层，木柱两圈，重檐攒尖，顶上一只葫芦 */
function bagua(b, y, W, T) { for (const [R, h, v] of [[4.9, 1.0, 0.1], [4.1, 0.6, 0.7]]) { b.add(prim.cyl(8), mat(0, y + v - 0.5, 0, 0, Math.PI / 8, 0, R, h + 1.4, R), C(STN), { stroke: 0.8, snow: 1 }); b.add(prim.cyl(8), mat(0, y + v + h / 2 + 0.2, 0, 0, Math.PI / 8, 0, R + 0.1, 0.14, R + 0.1), C(STN2), { stroke: 0.6, snow: 1 }); } y += 1.25; const H = 3.1, R = 3.1, A = R * Math.cos(Math.PI / 8), S = 2 * R * Math.sin(Math.PI / 8);
  for (let k = 0; k < 8; k++) { const a = k * TAU / 8, c = a + Math.PI / 8, q = sub(b, Math.sin(a) * A, 0, Math.cos(a) * A, a); post(b, Math.sin(c) * R, y, Math.cos(c) * R, H, 0.15, W.col); box(q, 0, y + H - 0.14, 0, S, 0.24, 0.16, W.beam, Z0); lattice(q, 0, y + H - 0.5, 0, S - 0.3, 0.36, W.lat, 1); dougong(q, 0, y + H, 0, 0.62, W.board); dougong(sub(b, Math.sin(c) * R, 0, Math.cos(c) * R, c), 0, y + H, 0, 0.68, W.col); if (k % 2) rail(q, -S / 2 + 0.1, S / 2 - 0.1, y, 0, W, 0.6, 1);
    const r2 = 1.85, a2 = r2 * Math.cos(Math.PI / 8), s2 = 2 * r2 * Math.sin(Math.PI / 8), p = sub(b, Math.sin(a) * a2, 0, Math.cos(a) * a2, a), y2 = y + H + 1.35; box(p, 0, y2 + 0.6, -0.02, s2, 1.2, 0.04, IN, { emis: 0.75, ...Z0 }); lattice(p, 0, y2 + 0.6, 0.03, s2, 1.15, W.lat, 2); box(p, 0, y2 + 1.15, 0.03, s2 + 0.05, 0.18, 0.13, W.beam, Z0); b.add(prim.cyl(6), mat(Math.sin(c) * r2, y2 + 0.6, Math.cos(c) * r2, 0, 0, 0, 0.1, 1.3, 0.1), C(W.col), Z0); dougong(p, 0, y2 + 1.24, 0, 0.5, W.board, false); }
  roof(b, { w: 9.2, d: 9.2, h: 1.9, y: y + H + 0.32, curl: 0.75, n: 8, color: T }); roof(b, { w: 6.6, d: 6.6, h: 2.5, y: y + H + 2.82, curl: 0.7, n: 8, color: T }); const t = y + H + 5.25, c = C('#a08250'); b.add(prim.sphere(10, 8), mat(0, t + 0.1, 0, 0, 0, 0, 0.36, 0.34, 0.36), c); b.add(prim.sphere(10, 8), mat(0, t + 0.56, 0, 0, 0, 0, 0.23, 0.25, 0.23), c); stick(b, V3(0, t + 0.7, 0), V3(0, t + 1.25, 0), 0.07, 0.015, c, { n: 5 }); }
/** 石台：条石护壁，台边一圈石栏；gap 正中留出台阶口 */
function terrace(b, x, w, z0, z1, y, h, gap) { box(b, x, y - h / 2, (z0 + z1) / 2, w, h, z0 - z1, '#85837c', { stroke: 0.95, snow: 1 }); box(b, x, y - 0.05, (z0 + z1) / 2, w + 0.3, 0.18, z0 - z1 + 0.3, STN2, { stroke: 0.7, snow: 1 }); const n0 = Math.round(y * 10) + 20; ashlar(b, x - w / 2, z0, x + w / 2, z0, y - 0.14, 4.4, n0); ashlar(b, x - w / 2, Math.max(z1, z0 - 11), x - w / 2, z0, y - 0.14, 3.8, n0 + 1); ashlar(b, x + w / 2, z0, x + w / 2, Math.max(z1, z0 - 11), y - 0.14, 3.8, n0 + 2);
  const side = (X0, X1) => { const n = Math.max(1, Math.round((X1 - X0) / 1.9)), bw = (X1 - X0) / n; for (let i = 0; i <= n; i++) { box(b, X0 + i * bw, y + 0.55, z0 - 0.15, 0.2, 1.1, 0.2, STN2, { stroke: 0.6, snow: 1.5 }); b.add(prim.sphere(6, 5), mat(X0 + i * bw, y + 1.18, z0 - 0.15, 0, 0, 0, 0.13, 0.15, 0.13), C(STN2), { snow: 2 }); if (i < n) { box(b, X0 + (i + 0.5) * bw, y + 0.38, z0 - 0.15, bw - 0.16, 0.5, 0.1, STN, { stroke: 0.6, snow: 1 }); box(b, X0 + (i + 0.5) * bw, y + 0.82, z0 - 0.15, bw - 0.16, 0.12, 0.13, STN2, { stroke: 0.5, snow: 1.5 }); } } }; side(x - w / 2 + 0.2, x - gap / 2 - 0.3); side(x + gap / 2 + 0.3, x + w / 2 - 0.2); }

/** 青城观：三层石台叠上山，长阶正中；牌坊、配殿、八卦亭，最高处三清殿 */
export function* daoist() {
  const b = new GeoBuilder(), r = rng(63), W = { col: '#6a4c38', beam: '#5c4232', board: '#8a6a4c', lat: '#4c3628' }, T = '#33484a', o = { W, r, T, glow: 0.8 };
  terrace(b, 0, 22, 19, 8, -1.2, 7, 4.6); terrace(b, 0, 34, 9, -4, 2.2, 9, 4.6); terrace(b, -1, 30, -4, -24, 6.4, 11, 4.6); steps(b, 0, 27, -4.6, 19, -1.2, 4.2); steps(b, 0, 14.6, -1.2, 9, 2.2, 4.2); steps(b, 0, 3, 2.2, -4, 6.4, 4.2); paifang(b, -1.2, 16.4, W, T); yield;
  yield* hall(b, 0, -14.5, 14.5, 8.4, 4.1, { two: true, xs: true, rh: 3.6, base: 1.1, y: 6.4, ...o, br: 0.8 }); yield;
  for (const e of [-1, 1]) yield* hall(sub(b, e * 12.4, 0, 2.6, -e * Math.PI / 2), 0, 0, 6.8, 4.4, 2.9, { xs: true, rh: 2.2, base: 0.5, y: 2.2, ...o, br: 0.55 }); yield; bagua(sub(b, 11.6, 0, -11.4), 5.2, W, T); box(b, 13.5, 0, -11.4, 12, 10.6, 12, '#85837c', { stroke: 0.95, snow: 1 });
  urn(b, 0, 6.45, -6.2, 1.15, '#57604e'); /* 院里一方太极石 */ b.add(prim.cyl(28), mat(0, 2.22, 5.9, 0, 0, 0, 1.9, 0.1, 1.9), C('#b8b4a8'), { stroke: 0.5, snow: 1 }); for (const e of [-1, 1]) b.add(prim.cyl(18), mat(0, 2.28, 5.9 + e * 0.9, 0, 0, 0, 0.3, 0.06, 0.3), C(e > 0 ? '#5c5c5a' : '#d0ccc0'), { stroke: 0.3, snow: 1 }); yield;  return mesh(b);
}
