import { fbm, noise2, ridge, smooth, clamp, lerp, V3 } from '../core/util.js';

/**
 * 一条首尾相接的长河。s 是沿河的位置（0..L），z 可以无限向前，同一个 s 永远是同一处风景。
 *   0 晨雾 · 桃花 · 竹林 · 柳岸落日 · 荷塘夜雨 · 芦荡月出 · 水镇灯火 · 枫岸远钟 · 雪岭 · 流沙石窟 · 江堰 · 星湖 · 又是晨雾
 */
export const L = 2760, CELL = 60, NC = L / CELL;
/** 雪岭与江堰之间接进来的一段沙漠。老河道一点没动：L0 是它原来的长短，old() 换回原来的位置（沙漠里停在接口处） */
export const SAND = { s0: 1980, s1: 2340, D: 360 };
const L0 = L - SAND.D; export const old = s => s < SAND.s0 ? s : s < SAND.s1 ? SAND.s0 : s - SAND.D;
export const sOf = z => ((-z % L) + L) % L;
const TH = Math.PI * 2 / L0;
/** 环上的关键帧表：[[s, v], ...]，平滑插值，首尾自动相接 */
export const ring = (table, L1 = L) => { const T = [...table, [table[0][0] + L1, table[0][1]]]; return s => { if (s < T[0][0]) s += L1; let i = 0; while (i < T.length - 2 && s >= T[i + 1][0]) i++; const k = clamp((s - T[i][0]) / (T[i + 1][0] - T[i][0])); return lerp(T[i][1], T[i + 1][1], k * k * (3 - 2 * k)); }; };
/** 环上的一段：a..b 内为 1，两端以 f 米渐隐 */
/** 留白：两处热闹之间的空水。只有水、雾和一线远山 */
export const still = s => Math.max(band(s, 412, 452, 26), band(s, 1040, 1128, 26), band(s, 1512, 1560, 24), band(s, 2452, 2502, 28));
export const band = (s, a, b, f = 40) => { const m = (a + b) / 2, h = (b - a) / 2; let d = Math.abs(s - m); d = Math.min(d, L - d); return smooth(h + f, h, d); };

const HW0 = ring([[0, 25], [130, 20], [300, 17], [440, 13], [505, 11], [550, 7.8], [612, 7.8], [668, 16.5], [760, 23], [870, 29], [960, 25], [1000, 25], [1062, 28], [1120, 32], [1200, 42], [1300, 26], [1385, 17], [1450, 16], [1530, 20], [1610, 25], [1700, 19], [1860, 17], [1985, 22], [2030, 35], [2090, 39], [2210, 72], [2320, 46]], L0);
const HILL0 = ring([[0, 16], [250, 20], [540, 17], [760, 9], [900, 4], [1200, 1.5], [1350, 5], [1450, 6], [1600, 26], [1850, 32], [2020, 22], [2200, 5], [2330, 8]], L0);
const BANK0 = ring([[0, 1], [540, 1.2], [860, 0.7], [1180, 0.35], [1330, 0.8], [1440, 0.75], [1600, 1.1], [2200, 0.7]], L0);
/* 沙漠这段自己的宽窄：沙洲处开阔，石窟处收紧，出口又宽 */
const SW = ring([[1980, 22], [2040, 21], [2096, 15.5], [2196, 15], [2236, 22], [2290, 24], [2340, 22]]), edge = s => smooth(SAND.s0, SAND.s0 + 40, s) * smooth(SAND.s1, SAND.s1 - 40, s);
const HW = s => s > SAND.s0 && s < SAND.s1 ? lerp(HW0(SAND.s0), SW(s), smooth(0, 0.3, edge(s))) : HW0(old(s));
const HILL = s => HILL0(old(s)), BANK = s => BANK0(old(s));

const cx0 = s => 26 * Math.sin(3 * TH * s) + 11 * Math.sin(7 * TH * s + 1) + 5 * Math.sin(13 * TH * s + 2), MS = (cx0(SAND.s0 + 1) - cx0(SAND.s0 - 1)) / 2;
/* 接进来的一段：两头的位置和走向都对得上，中间自己弯一道 S */
const cxs = s => { s = ((s % L) + L) % L; if (s < SAND.s0 || s > SAND.s1) return cx0(old(s)); const a = s - SAND.s0, b = s - SAND.s1, u = a / SAND.D; return cx0(SAND.s0) + MS * (a * smooth(70, 0, a) + b * smooth(-70, 0, b)) + 25 * Math.sin(u * Math.PI * 2) * Math.sin(u * Math.PI) ** 2; };
const X0 = cxs(0);
export const cx = z => cxs(-z) - X0, hw = z => HW(sOf(z));
export const heading = z => Math.atan2(-(cx(z - 2) - cx(z + 2)), 4);
export const BRIDGE = 1421;
/** 放手时的航线：把河道的小弯拉直，水面越宽越直；窄处与桥洞才贴着河心走。整圈先算好，每 4 米一点 */
const RAIL = (() => { const N = L / 4, D = 4, o = new Float32Array(N); for (let i = 0; i < N; i++) { const s = i * D, W = 12 + 108 * smooth(15, 30, HW(s)) * (1 - band(s, BRIDGE - 20, BRIDGE + 20, 60)); let v = 0, w = 0; for (let k = -30; k <= 30; k++) { const q = 1 - Math.abs(k) / 31; v += q * cxs(s + k / 30 * W); w += q; } const m = Math.max(1.5, HW(s) - 9); o[i] = clamp(v / w - cxs(s), -m, m); } for (let i = 0; i < N; i++) o[i] = lerp(o[i], -13, band(i * D, 2356, 2446, 34)); /* 江心有堤，船走左边的外江 */ for (let n = 0; n < 3; n++) { const p = o.slice(); for (let i = 0; i < N; i++) { let v = 0; for (let k = -5; k <= 5; k++) v += p[(i + k + N) % N]; o[i] = v / 11; } } return o; })();
export const way = z => { const f = sOf(z) / L * RAIL.length, i = Math.floor(f), t = f - i, n = RAIL.length; return cx(z) + RAIL[i % n] * (1 - t) + RAIL[(i + 1) % n] * t; };

/** 这里有几分是沙：戈壁起，绿洲止 */
export const sand = s => smooth(1990, 2062, s) * smooth(2336, 2288, s);
/** 月牙泉：沙山脚下一弯水，和河隔着一道沙堤 */
export const MOON = { s: 2252, sd: 1, d: 27, r: 17, w: 4.6 };
/* 沙丘：迎风一面长长地缓上去，背风一面陡陡地滑下来，当中一道刀刃似的脊 */
const blade = p => { p -= Math.floor(p); const b = p < 0.64 ? p / 0.64 : (1 - p) / 0.36; /* 谷底是圆的，只有脊是尖的 */ return b < 0.4 ? b * b * 1.25 + 0.05 : b * 0.917 - 0.117 + 0.0; };
const dunes = (sd, d, s, x) => {
  const t = s + sd * 37, wind = 13 * Math.sin(t * 0.046 + 1) + 6 * Math.sin(t * 0.101 + 2), D0 = (sd > 0 ? 58 : 70) + wind, H = (sd > 0 ? 24 : 17) + 7 * Math.sin(t * 0.031 + 2) + 3.5 * Math.sin(t * 0.083);
  /* 大沙山：一道脊线蛇行着过去，近河一面陡直，背后缓缓落下 */ const e = d - D0, A = H * Math.max(0, e < 0 ? 1 + e / Math.max(18, D0 - 17) : 1 - e / 84);
  /* 从主脊上斜斜分下来的支脊，一面亮一面暗，一直伸到水边不远 */ const q = (s + sd * 20) * 0.0262 + 0.011 * d + 0.35 * Math.sin(d * 0.045 + sd), b = blade(q), a = (6.2 + 3.6 * noise2(Math.floor(q) * 3.1 + 2, sd * 5)) * smooth(13, 34, d) * smooth(D0 + 6, D0 - 16, d) * (0.55 + 0.45 * smooth(50, 20, d));
  /* 山后还有一重更远的 */ const f = d - 112 - 9 * Math.sin(t * 0.037), B = (H + 5) * Math.max(0, 1 - Math.abs(f) / 46);
  let h = Math.max(A * smooth(13, 24, d), B) + a * b + 0.5 * smooth(14, 26, d) * noise2(s * 0.09, d * 0.09);
  if (sd === MOON.sd) { const q = s - MOON.s, n = smooth(46, 24, Math.abs(q)) * smooth(52, 40, d); h *= 1 - 0.9 * n; const u = Math.hypot(q * 0.72, d - MOON.d + 9), v = Math.hypot(q * 0.72, d - MOON.d + 17), c = Math.min(MOON.r - u, v - (MOON.r - MOON.w)); if (c > -5) h = lerp(h, -4.6, smooth(-4, 2.4, c)); }
  return h; };
const H1 = (x, z, s, nz = z) => { // 单点高度（nz 是噪声用的 z，老河道照旧，形状才一点不变）
  const c = cx(z), w = HW(s), wob = (fbm(x * 0.045, nz * 0.045, 3) - 0.45) * 13 * smooth(9, 17, w) * (1 - 0.75 * band(s, 1360, 1480, 20)) * (1 - 0.85 * Math.max(band(s, 628, 704, 14), band(s, 2102, 2200, 12), band(s, 2356, 2452, 14)));
  const d = Math.abs(x - c) - w + wob, bk = BANK(s); let h = -3.4 + smooth(-9, 3.5, d) * (3.4 + 0.9 * bk);
  if (d > 0) { const e = sand(s); h += smooth(0, 30, d) * fbm(x * 0.03, nz * 0.03 + 5, 3) * 4 * bk * (1 - 0.8 * e); const k = smooth(14, 90, d); if (k > 0 && e < 1) h += (1 - e) * k * HILL(s) * (0.25 + 1.25 * ridge(x * 0.012, nz * 0.012 + 2, 4)); if (e > 0) h += e * dunes(x - c > 0 ? 1 : -1, d, s, x); }
  return h; };
const SEAM = 60;
/* 雪岭古寺的台地：山坡在这里自己平出一块 */
export const TEMPLE = { s: 1908, off: 46, h: 10.5 };
/** 木塔的塔基：山脚下整出一块圆平地 */
const MUTA = { s: 1664, off: 31, h: 3.6 };
const plot = (h, x, z0, s) => { const e = s - MUTA.s; if (e > 42 || e < -42) return h; const d = Math.hypot(e, x - cx(-MUTA.s) - hw(-MUTA.s) - MUTA.off); return d > 42 ? h : lerp(h, MUTA.h, smooth(42, 15, d)); };
const terrace = (h, x, z0, s) => { const e = Math.abs(s - TEMPLE.s) - 19; if (e > 16) return h; const d = Math.abs(x - cx(z0) - hw(z0) - TEMPLE.off - 1) - 20; if (d > 15) return h; const k = smooth(15, 0, Math.hypot(Math.max(0, e), Math.max(0, d))); return lerp(h, TEMPLE.h, k); };
/* 枫山尽头的瀑布：岸边让出一汪潭，潭后陡然立起一面石壁 */
export const FALL = { s: 1710, sd: -1, d: 11, h: 15, turn: 0.38 /* 石壁略朝上游，船没到就望得见 */ };
/* 山腹水道的出口：下游一处崖口，朝着下游斜斜开出来 */
export const OUT = { s: 1884, sd: -1, d: 6, h: 13, turn: -0.12, rot: true };
const gorge = (h, x, z0, s, FALL) => { const e0 = s - FALL.s; if (Math.abs(e0) > 40) return h; const d = FALL.sd * (x - cx(z0)) - hw(z0); if (d < -8) return h; const a = Math.abs(FALL.rot ? e0 * Math.cos(FALL.turn) - (d - FALL.d) * Math.sin(FALL.turn) : e0); if (a > 34) return h; const k = smooth(31, 17, a), q = FALL.d + e0 * Math.sin(FALL.turn) + (d - FALL.d) * Math.cos(FALL.turn); h = lerp(h, Math.max(h, (FALL.h - 0.6) * smooth(FALL.d + 2.5, FALL.d + 8, q) - (q < FALL.d + 2 ? 9 : 0)), k); if (q < FALL.d + 2.5) { h = lerp(h, Math.min(h, 0.75 + 0.05 * d), smooth(24, 14, a)); h = lerp(-1.7, h, smooth(4.6, 8.2, a + (noise2(x * 0.4, z0 * 0.4) - 0.5) * 2 - 0.12 * Math.max(0, d))); } return h; };
/* 石壁：大佛的一面红砂岩，石窟的两岸夹壁。d 壁脚离水，h 壁高，half 半长 */
export const CLIFF = [{ k: 'buddha', s: 672, sd: 1, up: 50, half: 30, d: 13, h: 24, turn: 0.42, shelf: 0.95 }, { k: 'cave', s: 2150, sd: -1, up: 50, half: 46, d: 2.6, h: 15.5, turn: 0, shelf: 0.45 }, { k: 'cave2', s: 2156, sd: 1, up: 44, half: 38, d: 6.4, h: 13, turn: 0, shelf: 0.45 }];
/** 沙崖的两头不是一刀切断：崖面往山里弯进去，一道道沟把它割成几堵墩子，前后参差 */
export const bowOf = (c, a) => { if (c.k === 'buddha') return 0; const e = a < 0 ? c.up : c.half, m = Math.abs(a), t = smooth(e * 0.56, e + 3, m), o = c.sd > 0 ? 9 : 2, g = noise2(a * 0.17 + o, 5.3), v = Math.abs(noise2(a * 0.12 + o * 3, 1.9) - 0.5) * 2; /* v 近零处是一道冲沟 */ return 24 * t ** 1.5 + (8 * (g - 0.5) + 5.5 * smooth(0.3, 0, v)) * smooth(0, 0.16, t) * (1 - 0.3 * t); };
/** 崖顶高低：中间高，往两头缓缓落到岸边，和山坡接上。up 上游那头多长，half 下游那头多长 */
export const lipOf = (c, a) => { const e = a < 0 ? c.up : c.half, b = c.k === 'buddha', t0 = smooth(e * (b ? 0.36 : 0.46), e + 1, Math.abs(a)) ** 1.15, k = t0 * 4.2 + 1.1 * noise2(a * 0.19 + 4, c.sd * 3 + 7) - 0.55, t = b ? t0 : clamp(lerp(t0, (Math.floor(k) + smooth(0.55, 1, k - Math.floor(k))) / 4.2, 0.6 * smooth(0, 0.12, t0) * smooth(1, 0.86, t0))); /* 沙崖一级一级崩下来 */ return Math.max(0.7, c.h + (b ? 1.2 * Math.cos(a * 0.22) : 0) + (fbm(a * (b ? 0.16 : 0.1) + (c.k === 'cave2' ? 40 : 3), 1.7, 3) - 0.45) * 5 * (1 - 0.7 * t) - (c.h - 0.6) * t); };
const inCliff = (c, x, z0, s) => { const e = s - c.s, d = c.sd * (x - cx(z0)) - hw(z0), C = Math.cos(c.turn), S = Math.sin(c.turn), a = e * C - (d - c.d) * S, h = a < 0 ? c.up : c.half; return { d, a, m: Math.abs(a), h, q: c.d + e * S + (d - c.d) * C, st: c.d + bowOf(c, a) + (c.k === 'buddha' ? 14 : 2.5) + 15 * smooth(h - 4, h + 34, Math.abs(a)) }; };
/* 石壁只是一座小山朝河的那一面：山从两头远远地起坡，过了崖顶再往里缓缓地高、慢慢地落 */
const cliffs = (h, x, z0, s) => { for (const c of CLIFF) { if (Math.abs(s - c.s) > 140) continue; const { d, a, m, h: e, q, st } = inCliff(c, x, z0, s); if (d < -6) continue; if (q > st) { const n = fbm(x * 0.028 + 7, z0 * 0.028, 3), dome = c.h * (0.95 + 0.75 * n) * Math.exp(-((m / (e * 1.2 + 12)) ** 2)) * smooth(112, 34, q), roof = lipOf(c, a) - 0.8 + (q - st) * 0.4 + (fbm(x * 0.07, z0 * 0.07, 3) - 0.45) * 4 * smooth(3, 16, q - st); h = Math.max(h, Math.min(dome, roof) * smooth(st, st + 5.5, q)); } else if (d > 0) h = lerp(h, Math.min(h, c.shelf * smooth(0, 1.6, d) - 0.25 + (c.k === 'buddha' ? 0 : 0.16 * Math.max(0, d - c.d - 1.5) * (0.6 + 0.8 * noise2(x * 0.12, z0 * 0.12)) + 4.2 * smooth(0.3, 0.75, noise2(x * 0.1 + 3, z0 * 0.1)) * smooth(7.5, -0.5, c.d + bowOf(c, a) - d) * smooth(e * 0.58, e * 0.72, m) /* 崖脚堆着塌下来的沙土，一扇一扇 */)), smooth(e + 2, e - 8, m)); } return h; };
/** 这一处是不是石壁的陡面（不长草木） */
export const onCliff = (x, z) => { const s = sOf(z); return CLIFF.some(c => { if (Math.abs(s - c.s) > 70) return false; const { m, h, q, st } = inCliff(c, x, -s, s); return m < h + 3 && q > c.d - 1 && q < st + 5; }); };
/* 江心分水的长堤：鱼嘴朝上游，把江水一分为二 */
export const WEIR = { s0: 2358, s1: 2448, off: 10, w: 5.6, h: 1.5, bridge: 2414 };
export const weirW = s => WEIR.w * Math.sqrt(smooth(WEIR.s0, WEIR.s0 + 26, s)) * smooth(WEIR.s1, WEIR.s1 - 30, s);
const weir = (h, x, z0, s) => { if (s < WEIR.s0 - 4 || s > WEIR.s1 + 4) return h; const w = weirW(s), u = Math.abs(x - cx(z0) - WEIR.off); if (u > w + 7) return h; return Math.max(h, lerp(-3.4, WEIR.h - 0.3, smooth(w + 2.6, w - 1.2, u) * smooth(0, 1.6, w))); };
/**
 * 山腹水道：从瀑布后面进山，绕一道弯，再从下游的崖口回到大河。它就在这片山里，和河是同一个天地。
 * u 沿水道往里走的米数（0 = 瀑布后的洞口，GROT.len = 崖口），lat 左右；x 与 s 都是真实的位置
 */
export const GROT = (() => {
  const at = (F, d) => { const z = -F.s, c = Math.cos(F.turn), t = Math.sin(F.turn); return [cx(z) + F.sd * (hw(z) + F.d + (d - F.d) * c), F.s + (d - F.d) * t]; }, q = (s, o) => [cx(-s) - o, s];
  const K = [at(FALL, -8), at(FALL, 2), at(FALL, 12), at(FALL, 24), q(1742, 60), q(1752, 92), q(1772, 112), q(1796, 105), q(1806, 78), q(1824, 58), q(1842, 76), q(1851, 104), q(1874, 113), q(1893, 95), q(1892, 64), at(OUT, 23), at(OUT, 7), at(OUT, -3), at(OUT, -12)], X = [], S = [], I = K.length, cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const raw = [], mk = []; for (let i = 1; i < I - 2; i++) for (let k = 0; k < 60; k++) { const f = k / 60; if (!k) mk[i] = raw.length; raw.push([0, 1].map(n => cr(K[i - 1][n], K[i][n], K[i + 1][n], K[i + 2][n], f))); }
  let acc = 0, nx = 0; const cum = raw.map((p, i) => i ? (acc += Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1])) : 0); for (let i = 0; i < raw.length; i++) while (nx <= cum[i]) { const f = i ? (nx - cum[i - 1]) / (cum[i] - cum[i - 1]) : 0, a = raw[Math.max(0, i - 1)], b = raw[i]; X.push(lerp(a[0], b[0], f)); S.push(lerp(a[1], b[1], f)); nx++; }
  const u0 = cum[mk[2]], len = cum[mk[I - 3]] - u0, N = X.length, x0 = Math.min(...X) - 30, x1 = Math.max(...X) + 30, s0 = Math.min(...S) - 24, s1 = Math.max(...S) + 24;
  const A = 62, G1 = 97, C = 133, D1 = 203, D2 = 252, D3 = 307, bell = (u, c, w) => Math.exp(-(((u - c) / w) ** 2));
  const wide = u => 5.4 + 0.7 * Math.sin(u * 0.19 + 2) * smooth(4, 20, u) * smooth(len - 4, len - 20, u) + 4.6 * bell(u, A, 17) - 0.9 * bell(u, G1, 7) + 7.6 * bell(u, C, 20) + 4.4 * bell(u, D1, 15) + 4.6 * bell(u, D2, 19) + 6.4 * bell(u, D3, 15) - 0.7 * smooth(len - 14, len, u);
  const tall = u => 6.2 + 4.2 * smooth(3, 26, u) + 5.6 * bell(u, A, 18) + 2.2 * bell(u, G1, 9) + 7.4 * bell(u, C, 21) + 3.6 * bell(u, D1, 15) + 2.2 * bell(u, D2, 20) + 8.4 * bell(u, D3, 14) - 1.6 * smooth(len - 26, len - 4, u);
  /** 离水 y 高处，洞有多宽：下宽上窄，窄处像一滴竖着的水 */
  const arch = (u, y) => { const k = clamp(y / tall(u)), s = Math.pow(k, 1.18); return wide(u) * Math.pow(Math.max(0, 1 - s * s), 0.375) * (1 - 0.34 * k * k); };
/* 每个点的走向先算好，中间按比例过渡：走向若一米一折，贴着石壁的镜头就会一跳一跳 */ const TX = new Float64Array(N), TS = new Float64Array(N); for (let i = 0; i < N; i++) { let x = 0, q = 0; for (let k = -2; k <= 2; k++) { const a = clamp(i + k - 1, 0, N - 1), b = clamp(i + k + 1, 0, N - 1), w = 3 - Math.abs(k); x += (X[b] - X[a]) * w; q += (S[b] - S[a]) * w; } const l = Math.hypot(x, q) || 1; TX[i] = x / l; TS[i] = q / l; }
  const pos = (u, lat = 0) => { const f = clamp(u + u0, 0, N - 1.001), i = Math.floor(f), t = f - i; let tx = lerp(TX[i], TX[i + 1], t), ts = lerp(TS[i], TS[i + 1], t); const l = Math.hypot(tx, ts); tx /= l; ts /= l; /* 右手边为正 */ return { x: lerp(X[i], X[i + 1], t) + ts * lat, s: lerp(S[i], S[i + 1], t) - tx * lat, tx, ts }; };
  const o = { u: 0, lat: 0 }; const find = (x, s) => { if (s < s0 || s > s1 || x < x0 || x > x1) return null; let m = 1e9, n = 0; for (let i = 0; i < N; i += 6) { const d = (X[i] - x) ** 2 + (S[i] - s) ** 2; if (d < m) { m = d; n = i; } } if (m > 1600) return null; for (let i = Math.max(0, n - 5); i <= Math.min(N - 1, n + 5); i++) { const d = (X[i] - x) ** 2 + (S[i] - s) ** 2; if (d < m) { m = d; n = i; } } let f = n; /* 从最近的点起，挪到正对着的那一处：来回换算才对得上，也没有台阶 */ for (let k = 0; k < 4; k++) { const g = clamp(f, 0, N - 1.001), i = Math.floor(g), t = g - i, tx = lerp(TX[i], TX[i + 1], t), ts = lerp(TS[i], TS[i + 1], t), l = Math.hypot(tx, ts), ex = x - lerp(X[i], X[i + 1], t) - (f - g) * tx, es = s - lerp(S[i], S[i + 1], t) - (f - g) * ts, al = (ex * tx + es * ts) / l; o.lat = (ex * ts - es * tx) / l; f = clamp(f + clamp(al, -2, 2) * 0.9, n - 6, n + 6); if (Math.abs(al) < 0.002) break; } o.u = f - u0; return o; };
  const isle = { u: C + 2, lat: -7.2, r: 3.4 }, I0 = pos(isle.u, isle.lat);
  const floor = (u, lat, x, s) => Math.max(-3 + 4 * smooth(-2.4, 0.3, Math.abs(lat) - wide(u) + 1.7 * bell(u, D1, 9)), -3 + 3.75 * smooth(isle.r + 2, isle.r - 1.4, Math.hypot(x - I0.x, s - I0.s)));
  return { len, A, G1, C, D1, D2, D3, wide, tall, arch, pos, find, isle, floor, box: [x0, s0, x1, s1] };
})();
/* 水道顶上的山：盖得住洞，也就是一座寻常的小山 */
const mound = (h, x, z0, s) => { if (s < GROT.box[1] || s > GROT.box[3]) return h; const t = GROT.find(x, s); if (!t || t.u < 6 || t.u > GROT.len - 5) return h; const w = GROT.wide(t.u), a = Math.abs(t.lat); if (a > w + 24) return h; const k = smooth(w + 23, w + 3, a) * smooth(6, 16, t.u) * smooth(GROT.len - 5, GROT.len - 14, t.u); return Math.max(h, lerp(h, GROT.tall(t.u) + lerp(3.6, -0.2, Math.max(smooth(12, 6, Math.abs(t.u - GROT.A - 1)), smooth(16, 9, Math.abs(t.u - GROT.C + 2)), smooth(18, 11, Math.abs(t.u - GROT.D3)))) + 4 * (fbm(x * 0.09, s * 0.09, 3) - 0.3), k)); };
/** 船能走的水深：山腹里的水道也算 */
export const height = (x, z) => { const s = sOf(z), t = GROT.find(x, s); if (t && t.u > -9 && t.u < GROT.len + 9) { if (t.u > 0.5 && t.u < GROT.len - 0.5) { if (Math.abs(t.lat) < GROT.wide(t.u) + 4) return GROT.floor(t.u, t.lat, x, s); } else if (Math.abs(t.lat) < 5) return Math.min(land(x, z), lerp(-2.2, 1, smooth(3.6, 5, Math.abs(t.lat)))); } return land(x, z); };
/** 河岸本来的高低：造岸景时只认它 */
export const land = (x, z) => { const s = sOf(z), z0 = -s, nz = s > SAND.s0 && s < SAND.s1 ? -SAND.s0 - 170 * Math.sin((s - SAND.s0) / SAND.D * Math.PI) : -old(s); /* 噪声在接口处也对得上 */ if (s < L - SEAM) return weir(cliffs(mound(gorge(gorge(plot(terrace(H1(x, z0, s, nz), x, z0, s), x, z0, s), x, z0, s, FALL), x, z0, s, OUT), x, z0, s), x, z0, s), x, z0, s); const k = smooth(L - SEAM, L, s); return lerp(H1(x, z0, s, nz), H1(x, z0 + L, s, nz + L0), k); };
export const normal = (x, z, e = 1) => V3(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize();
export const terrain = { o: { cx, hw }, height, normal };
export { noise2 };
