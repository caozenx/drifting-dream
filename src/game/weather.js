import * as THREE from 'three';
import { clamp, lerp, smooth, R, rr } from '../core/util.js';
import { L, band } from '../world/river.js';
import { HOLD } from './env.js';
import { G } from '../core/glsl.js';

const P = o => { for (const k in o) if (typeof o[k] === 'string') o[k] = new THREE.Color(o[k]); return o; };
/* 每种天气各有白天、夜里两副颜色；晨昏在两者之间，并留住自己的霞色 */
const LOOK = {
  over: [P({ top: '#8296b0', mid: '#b6c4cc', low: '#dcdfd8', light: '#dcdedb', amb: '#a2aebc', cloudCol: '#c6cdd2' }), P({ top: '#121a36', mid: '#2b3b60', low: '#66708e', light: '#8e9ec8', amb: '#4a5a88', cloudCol: '#5c6684' })],
  rain: [P({ top: '#647a8a', mid: '#8fa3a8', low: '#bcc8c2', light: '#bccaca', amb: '#8598a4', cloudCol: '#92a0a8', deep: '#28444a', shallow: '#5c8078' }), P({ top: '#152036', mid: '#30425c', low: '#64728a', light: '#8c9cc0', amb: '#4c5e84', cloudCol: '#56627c', deep: '#0f1e2c', shallow: '#2a4854' })],
  snow: [P({ top: '#a9b7c6', mid: '#d2d9df', low: '#ebeae5', light: '#dfe4ec', amb: '#a8b3c2', cloudCol: '#d4d9de', deep: '#566874', shallow: '#90a0a8' }), P({ top: '#1c2848', mid: '#40527a', low: '#8894b0', light: '#b2c0e0', amb: '#667aa4', cloudCol: '#78849f', deep: '#14233a', shallow: '#3c5870' })],
  mist: [P({ mid: '#c2cdd3', low: '#dbdbd4', cloudCol: '#d3d8d8' }), P({ mid: '#33456c', low: '#7482a2', cloudCol: '#66718e' })],
};
const KEEP = { top: 0.82, mid: 0.72, low: 0.6, light: 0.7, amb: 0.65, cloudCol: 0.8, deep: 0.55, shallow: 0.55 };
/** 哪里合适：荷塘和桃柳不落雪，雪岭不落雨，星湖难得有雨 */
const FIT = {
  rain: s => 1 - band(s, 1700, 2340, 50), snow: s => Math.max(0.55 * band(s, 470, 630, 30), 0.55 * band(s, 2020, 2590, 40), band(s, 1110, 2000, 60)), over: () => 1, mist: () => 1,
};
/* 各处偏爱什么：[晴, 云, 雨, 雪, 雾] */
const LIKE = s => s < 440 ? [4.4, 1.2, 2.2, 0, 1.2] : s < 640 ? [3.2, 0.9, 2.6, 0.8, 1.7] : s < 780 ? [4.4, 1.6, 1.6, 0, 0.8] : s < 1040 ? [2.6, 0.9, 4.2, 0, 0.8] : s < 1310 ? [4.4, 1.2, 1.4, 1.1, 1.1] : s < 1520 ? [3, 0.7, 2.8, 2.4, 0.8] : s < 1720 ? [3.7, 1, 1.4, 1.9, 1.6] : s < 1990 ? [3.2, 0.9, 0, 5, 0.8] : s < 2320 ? [6, 0.8, 0, 0.3, 0.9] : s < 2700 ? [6.4, 0.6, 0.3, 1, 0.5] : [3.4, 1, 1.1, 0, 2.2];
const BLUE = ['#6c8ccc', '#bcd0ff', '#3f5fa4'].map(c => new THREE.Color(c));
/* 无云无雾的深夜：头顶深蓝，往天边慢慢亮成青蓝 */
const DAYC = ['#3f86d2', '#93c3ea', '#dfeef2', '#ffffff', '#a4bede'].map(h => new THREE.Color(h));
const CLEAR = ['#051a44', '#154180', '#4c74ac', '#3e62a4'].map(c => new THREE.Color(c));
const KIND = ['', 'over', 'rain', 'snow', 'mist'];
/** 季节：k 为 -1 时随河段，0..3 是人挑的春夏秋冬；w 是各自淡入了多少，sum 是合起来盖住本来样子的多少 */
export const SEA = { k: -1, l: [0, 0, 0, 0], w: [0, 0, 0, 0], sum: 0, tick(dt) { let q = 0; for (let i = 0; i < 4; i++) { this.l[i] = clamp(this.l[i] + (i === this.k ? dt : -dt) / 9); q += this.w[i] = smooth(0, 1, this.l[i]); } if (q > 1) for (let i = 0; i < 4; i++) this.w[i] /= q; this.sum = Math.min(1, q); }, mix(v, a) { let r = v * (1 - this.sum); for (let i = 0; i < 4; i++) r += this.w[i] * a[i]; return r; } };
/** 时令：历书按节气改这几个数 */
export const BIAS = { rain: 1, snow: 1, mist: 1, light: 0 };
/** 每一场的大小：小的最多，大的难得。雨、雪、雾各三档 */
const SIZE = { rain: [[0.16, 0.27, 0.36], [0.42, 0.62, 0.36], [0.84, 1, 0.28]], snow: [[0.2, 0.34, 0.34], [0.5, 0.7, 0.38], [0.9, 1, 0.28]], mist: [[0.3, 0.45, 0.4], [0.58, 0.76, 0.4], [0.92, 1, 0.2]] };
const size = (k, last) => { const S = SIZE[k]; if (!S) return rr(0.65, 1); let q = R(); if (k === 'rain' && BIAS.light) q *= 0.8; for (let i = 0; i < 3; i++) if ((q -= S[i][2]) < 0 || i === 2) { const [a, b] = S[last != null && a0(S, last) === i ? (i + 1 + (R() * 2 | 0)) % 3 : i]; return rr(a, b); } }, a0 = (S, v) => v < S[0][1] + 0.05 ? 0 : v < S[1][1] + 0.05 ? 1 : 2;
/** 此刻这场有多大，给左下角那个词用；风：0 静，1 大风 */
export const NOW = { k: '', a: 0, air: 0.3 };
const roll = (s, last) => { const w = LIKE(s).map((v, i) => (i && KIND[i] === last ? v * 0.25 : v) * (SEA.k < 0 ? BIAS[KIND[i]] ?? 1 : 1)); if (SEA.k === 3) { w[2] = 0; w[3] = Math.max(3, w[3]); } else if (SEA.k >= 0) { w[3] = 0; w[2] = Math.max(2, w[2]); } let q = R() * w.reduce((a, b) => a + b); for (let i = 0; i < w.length; i++) if ((q -= w[i]) < 0) return KIND[i]; return ''; };

const SLOW = 1.45; // 天气来去放慢几成
/** 天气一阵一阵地来：云先起，雨雪后到；雨雪先歇，云再散。每一步都要半分多钟 */
export class Weather {
  constructor() { this.v = { over: 0, rain: 0, snow: 0, mist: 0 }; this.acc = 0; this.wet = 0; this.bow = 0; this.pre = 0; this.gap = 90; this.steam = 0; this.sp = null; this.last = ''; this.hand = null; this.fr = { rain: 0, snow: 0 }; this.wk = 0; this.T = R() * 900; this.air = 0.3; this.airTo = 0.3; this.airT = 20; this.dir = R() * 6.283; this.dirTo = this.dir; }
  /** 此刻算哪种天气 */
  kind() { return this.hand ? this.hand.k : this.sp?.k || ''; }
  /** 人挑的天气：原来的慢慢歇，新的慢慢来，留五分钟，之后又随它自己 */
  pick(k) { if (this.kind() === 'rain' && k !== 'rain') { this.after = 1; this.aft = 0; } this.hand = { k, t: 0, a: k ? size(k, this.was?.[k]) : 0 }; if (k) (this.was ??= {})[k] = this.hand.a; this.sp = null; this.gap = rr(70, 140); this.last = k; }
  fit(k, s) { return Math.max(FIT[k](s), smooth(0, 1, this.fr[k])); }
  natural(s) { if (this.hand) return; const v = this.v; v.over = v.rain = v.snow = v.mist = 0; this.acc = this.wet = this.bow = this.pre = 0; this.sp = null; this.last = ''; this.gap = rr(25, 60); const k = s >= 790 && s < 960 ? 'rain' : s >= 1740 && s < 1930 ? 'snow' : ''; if (k) { this.start(k); this.sp.t = 70; this.sp.d = rr(160, 200); this.tick(0, s); if (k === 'rain') this.wet = 0.8; } }
  start(k) { this.last = k; this.sp = { k, t: 0, d: k === 'mist' || k === 'over' ? rr(70, 110) : rr(90, 135), a: size(k, this.was?.[k]), bow: R() < 0.6, sun: k === 'rain' && R() < 0.3, far: k === 'rain' && R() < 0.6 ? (R() < 0.5 ? -1 : 1) * rr(0.15, 0.5) : null }; if (this.sp.a < 0.4) this.sp.far = null; (this.was ??= {})[k] = this.sp.a; if (this.sp.sun) { this.sp.a = rr(0.28, 0.42); this.sp.bow = true; this.sp.d = rr(90, 130); } }
  /** 紧一阵、松一阵：几道长短不一的慢波叠着，大约十几秒到一分钟一个来回 */
  swell(o, k) { const t = this.T + o; return 1 + k * (0.5 * Math.sin(t * 0.097) + 0.34 * Math.sin(t * 0.231 + 1.7) + 0.16 * Math.sin(t * 0.53 + 0.6)); }
  /** 风自己也有大小：静一阵、起一阵，大雨大雪常带着风 */
  breeze(dt) { const v = this.v; if ((this.airT -= dt) < 0) { const q = R(); this.airTo = q < 0.42 ? rr(0, 0.2) : q < 0.8 ? rr(0.35, 0.6) : rr(0.82, 1); this.airT = this.airTo > 0.8 ? rr(22, 40) : rr(28, 65); if (R() < 0.6) this.dirTo = this.dir + (R() < 0.5 ? -1 : 1) * rr(0.5, 2); } const to = clamp(Math.max(this.airTo, 0.95 * smooth(0.5, 0.95, v.rain), 0.6 * smooth(0.6, 1, v.snow)) * (1 - 0.85 * v.mist)); this.air += clamp(to - this.air, -dt / 24, dt / 15); /* 风向慢慢转，转一大圈要一分来钟 */ this.dir += clamp((this.dirTo - this.dir) * 0.06, -0.045, 0.045) * dt; if (HOLD.air != null) this.air = HOLD.air; if (HOLD.dir != null) this.dir = HOLD.dir; NOW.air = this.air; const A = G.uAir.value, x = Math.sin(this.dir), z = -Math.cos(this.dir), v0 = (0.9 + 6.5 * this.air) * dt; A.set(x, z, A.z + x * v0, A.w + z * v0); G.uAirK.value = this.air; }
  tick(dt, s, env) { this.T += dt; this.beat(dt, s, env); this.breeze(dt); const k = this.kind(), q = HOLD.w != null ? { a: Math.max(this.v.rain, this.v.snow, this.v.mist) } : this.hand || this.sp; NOW.k = k; NOW.a = q?.a || 0; }
  beat(dt, s, env) {
    const v = this.v; let q = this.sp; if (HOLD.w != null) { const k = HOLD.w; v.over = k && k !== 'mist' && k !== 'fair' ? 1 : 0; v.rain = k === 'rain' ? HOLD.k ?? 0.85 : 0; v.snow = k === 'snow' ? HOLD.k ?? 1 : 0; v.mist = k === 'mist' ? HOLD.k ?? 1 : 0; this.acc = k === 'snow' ? Math.min(1, 0.25 + (HOLD.k ?? 1)) : k === 'clear' ? 1 : 0; this.wet = k === 'rain' || k === 'sun' || k === 'after' ? 1 : 0; if (HOLD.k != null && v.over) v.over = lerp(0.62, 1, smooth(0.25, 0.7, HOLD.k)); if (k === 'clear' || k === 'after') v.over = 0; if (k === 'sun') { v.over = 0.3; v.rain = 0.4; } if (k === 'far') v.over = 0.5; this.sunny = k === 'sun' ? 1 : 0; this.bow = k === 'sun' || k === 'after' ? 0.8 : 0; this.steam = k === 'after' ? 1 : 0; this.cur = k === 'far' ? [0.9, 0.25, 0.3] : null; return; }
    { const h = this.hand?.k, f = this.fr, go = (o, on, sec) => { f[o] = clamp(f[o] + (on ? dt : -dt) / sec); }; go('rain', h === 'rain' || SEA.k >= 0 && SEA.k < 3, 8); go('snow', h === 'snow' || SEA.k === 3, 8); const wet = h ? h === 'rain' || h === 'snow' : q?.k === 'rain' || q?.k === 'snow'; this.wk = clamp(this.wk + (wet ? dt : -dt) / 6); }
    if (this.hand) {
      const h = this.hand, k = h.k, to = (n, a, sec) => { v[n] += clamp(a - v[n], -dt / sec, dt / sec); }; h.t += dt; const wet = k === 'rain' || k === 'snow'; to('mist', k === 'mist' ? h.a * this.swell(0, 0.3) : 0, 10); /* 云先聚拢，雨雪才落；雨雪停了，云才散 */ to('rain', k === 'rain' && v.over > 0.5 ? Math.min(1, h.a * this.swell(0, 0.42)) : 0, 9); to('snow', k === 'snow' && v.over > 0.5 ? Math.min(1, h.a * this.swell(40, 0.38)) : 0, 9); if (wet || k === 'over' || Math.max(v.rain, v.snow) < 0.35) to('over', wet ? 1 : k === 'over' ? 0.85 : 0, 9);
      this.pre = k === 'rain' ? smooth(1, 4, h.t) * smooth(14, 9, h.t) : 0; this.sunny = 0; if (this.cur) { this.cur[0] -= dt / 6; if (this.cur[0] <= 0) this.cur = null; }
      if (h.t > 300) { this.hand = null; if (k) { this.start(k); this.sp = { ...this.sp, t: 70, d: 135, a: h.a || 1, sun: false, far: null }; } }
    } else if (!q) { v.over = v.rain = v.snow = v.mist = this.pre = 0; if ((this.gap -= dt / SLOW) < 0) { const k = roll((s + 90) % L, this.last); if (k) { this.start(k); q = this.sp; } else { this.last = ''; this.gap = rr(25, 65); } } }
    if (q) {
      q.t += dt / SLOW; const { t, d, k, a } = q, open = smooth(0, 30, t) * smooth(0, 34, d - t), fall = smooth(20, 48, t) * smooth(15, 42, d - t); v.over = k === 'mist' ? 0 : open * (k === 'over' ? 0.85 * a : q.sun ? 0.3 : lerp(0.62, 1, smooth(0.25, 0.7, a))); this.sunny = q.sun ? 1 : 0; /* 雨幕从天边过来：先窄后宽，到了跟前就化进雨里 */ this.cur = q.far != null && !q.sun ? [0.9 * smooth(3, 17, t) * smooth(46, 30, t), q.far * (1 - 0.5 * smooth(8, 38, t)), 0.2 + 0.5 * smooth(8, 42, t)] : null; v.rain = k === 'rain' ? Math.min(1, fall * a * this.swell(0, 0.42)) : 0; v.snow = k === 'snow' ? Math.min(1, fall * a * this.swell(40, 0.38)) : 0; v.mist = k === 'mist' ? Math.min(1, open * a * this.swell(0, 0.3)) : 0; this.pre = k === 'rain' ? smooth(5, 18, t) * smooth(38, 28, t) : 0;
      if (t >= d) { this.sp = null; this.gap = rr(25, 75); this.after = k === 'rain' && q.bow ? 1 : 0; }
    }
    const sn = v.snow * this.fit('snow', s), rn = v.rain * this.fit('rain', s); { /* 小雪只薄薄盖一层，下得大、下得久才厚 */ const cap = 0.22 + 0.95 * sn; this.acc = clamp(this.acc + dt * (sn > 0.05 && this.acc < cap ? sn / 45 : sn > 0.05 ? -1 / 260 : -1 / 60)); } this.wet = clamp(this.wet + dt * (rn > 0.05 ? rn / 14 : -1 / 55)); /* 云气等雨小了才起，两三分钟才散 */ this.soaked = Math.max(rn > 0.3 ? 1 : 0, (this.soaked || 0) - dt / 150); this.steam += clamp((rn < 0.2 ? smooth(0, 0.5, this.soaked) : 0) - this.steam, -dt / 25, dt / 25);
    const sun = env ? smooth(0.25, 0.05, env.cur.night) : 0, on = q?.k === 'rain' && q.bow && q.t > q.d - 34 || this.after && this.gap > 0 && (this.aft = (this.aft || 0) + dt) < 45; if (!on) { this.after = 0; this.aft = 0; } this.bow = clamp(this.bow + dt * (on && sun > 0.5 ? 1 / 14 : -1 / 18));
  }
  paint(c, s, env) {
    const kd = HOLD.w, FS = this.fit('snow', s), FR = this.fit('rain', s), wk = kd != null ? +(kd === 'rain' || kd === 'snow') : smooth(0, 1, this.wk), v = this.v, N = clamp(c.night), rain = v.rain * FR, snow = v.snow * FS, over = Math.max(v.over * (this.sunny ? 0.6 : lerp(1, Math.max(0.7, rain, snow), wk)), 0), wash = (L, k) => { if (k < 0.002) return; for (const n in KEEP) { const a = L[0][n]; if (a) c[n].lerp((this._c ??= new THREE.Color()).lerpColors(a, L[1][n], N), k * KEEP[n]); } };
    const wr = clamp(rain * 1.3) * (this.sunny ? 0.25 : 1), ws = clamp(snow * 1.25), big = smooth(0.5, 1, rain), bigS = smooth(0.5, 1, snow); wash(LOOK.over, over * (1 - Math.max(wr, ws))); wash(LOOK.rain, wr); wash(LOOK.snow, ws); wash(LOOK.mist, v.mist * 0.75);
    const g = Math.max(over, v.mist * 0.6); c.stars *= 1 - 0.95 * g; c.galaxy *= 1 - g; c.aurora *= 1 - g; c.moonA *= (1 - lerp(0.3, 0.72, Math.max(rain, snow)) * over) * (1 - 0.7 * Math.max(rain, snow * 0.6)) * (1 - 0.3 * v.mist); c.glow *= 1 - 0.55 * g; c.ray *= 1 - 0.9 * over; c.shadow = lerp(c.shadow, 0.42, over); c.glit *= 1 - 0.85 * over; c.cloud = lerp(c.cloud, 0.95, over); c.fog += 0.0012 * rain + 0.0045 * big + 0.0014 * snow + 0.0075 * bigS + 0.0035 * v.mist + 0.0095 * v.mist * v.mist; /* 越大越看不远 */ c.exposure *= 1 - 0.17 * big - 0.07 * bigS; c.mist = lerp(c.mist, 0.96, Math.max(v.mist, 0.5 * rain, 0.6 * snow)); c.mistH += 3 * v.mist; c.fogP = Math.max(0.55 + 0.3 * Math.max(rain, snow), 0.95 * v.mist); c.fogN = 16 * v.mist + 10 * rain; c.hill = Math.max(c.hill, 0.86 * smooth(0, 0.5, rain), 0.7 * snow, 0.8 * v.mist); { const w = this.air; c.wind *= 0.55 + 1.25 * w; c.wave *= 0.82 + 0.55 * w; c.mirror *= 1 - 0.35 * smooth(0.3, 1, w); } c.wave *= 1 - 0.35 * v.mist; c.mirror *= 1 - 0.6 * rain;
    { const veil = lerp(1, 0.6, wk) * v.over * N * (1 - Math.max(wr, ws)); c.halo = veil * c.moonA * 1.6 * Math.max(0, 1 - 2.2 * Math.abs(c.moonP - 0.5)); c.steam = 0.9 * this.steam * FR; const q = this.cur; c.curt = q ? q[0] * FR : 0; if (q) { c.curtAz = q[1]; c.curtW = q[2]; } }
    if (this.sunny) { /* 太阳雨：天是亮的，雨丝带着金 */ c.glow = Math.max(c.glow, 0.7 * (1 - N)); c.wet = 1; }
    { /* 大佛跟前：雾只在脚下和山头绕一绕，脸和身子要看得清 */ const k = band(s, 560, 690, 50); if (k > 0.002) { c.fog *= 1 - 0.6 * k; c.mist *= 1 - 0.45 * k; c.mistH *= 1 - 0.55 * k; c.fogN += 26 * k; } }
    { /* 雪停后的晴夜：雪地泛着淡淡的蓝光 */ const k = clamp(c.snow * 1.4 + this.acc * FS) * N * (1 - clamp(over + snow + v.mist)); if (k > 0.01) { c.amb.lerp(BLUE[0], 0.55 * k); c.light.lerp(BLUE[1], 0.5 * k); c.mid.lerp(BLUE[2], 0.35 * k);  c.stars *= 1 + 0.35 * k; c.sat = lerp(c.sat, 1.08, k); c.mist *= 1 - 0.3 * k; } }
    { const k = smooth(0.78, 1, N) * (1 - clamp(1.5 * (over + rain + snow) + 1.6 * v.mist)); if (k > 0.002) { c.top.lerp(CLEAR[0], 0.8 * k); c.mid.lerp(CLEAR[1], 0.72 * k); c.low.lerp(CLEAR[2], 0.66 * k); c.cloudCol.lerp(CLEAR[3], 0.5 * k); c.midH = lerp(c.midH, 0.24, 0.7 * k); c.hill *= 1 - 0.45 * k; c.mist *= 1 - 0.4 * k; c.fog *= 1 - 0.22 * k; c.cloud *= 1 - 0.35 * k; c.glow *= 1 - 0.4 * k; c.sat = lerp(c.sat, Math.max(c.sat, 1.1), k); } }
    { /* 晴天就要有晴天的样子：天是蓝的，远山看得清，颜色不往灰里压。清晨只留薄薄一层雾，黄昏只留一点暖意 */
      const h = env?.hour ?? 10, fair = (1 - smooth(0.5, 0.95, N)) * (1 - clamp(1.5 * (over + rain + snow) + 1.6 * v.mist)), dawn = Math.exp(-((h - 5.8) ** 2) / 1.6), k = fair * (1 - 0.22 * dawn), noon = k * smooth(6.8, 8.8, h) * smooth(17, 15.2, h); this.fair = k;
      if (k > 0.002) { c.top.lerp(DAYC[0], 0.85 * noon); c.mid.lerp(DAYC[1], 0.85 * noon); c.low.lerp(DAYC[2], 0.6 * noon); c.cloudCol.lerp(DAYC[3], 0.6 * noon); c.amb.lerp(DAYC[4], 0.3 * noon); { const pm = k * Math.exp(-((h - 16.4) ** 2) / 2.2); c.top.lerp(DAYC[0], 0.6 * pm); c.mid.lerp(DAYC[1], 0.6 * pm); } c.vig *= 1 - 0.35 * k; c.fog *= 1 - 0.5 * k; c.mist *= 1 - 0.55 * k; c.hill *= 1 - 0.55 * k; c.sat = lerp(c.sat, Math.max(c.sat, 1.1), k); c.paper *= 1 - 0.3 * k; } }
    c.rain = rain; c.wet = Math.max(rain, this.wet); c.flake = Math.max(c.flake, snow); c.snow = Math.max(c.snow, 0.62 * smooth(0, 1, this.acc) * FS); c.frost = Math.max(c.frost, 0.5 * this.acc * FS); c.petal *= 1 - 0.5 * rain; c.fly *= (1 - clamp(rain * 2)) * (1 - clamp(c.snow * 3)); c.rainbow = Math.max(0, this.bow) * (1 - N) * (1 - clamp(c.snow * 3)); c.sat = lerp(c.sat, Math.min(c.sat, 1), 0.6 * snow);
  }
}
