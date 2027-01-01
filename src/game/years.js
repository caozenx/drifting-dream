import * as THREE from 'three';
import { V3, C, TAU, clamp, damp, lerp, smooth, GeoBuilder, prim, mat, stick, R, pick, rr } from '../core/util.js';
import { G, solidMaterial } from '../core/glsl.js';
import { L } from '../world/river.js';
import { LIFE } from '../world/shore.js';
import { Shades, hush } from '../world/shades.js';

const soft = { stroke: 0.1, snow: 4 };

/* 猫叼回来的小东西：在哪段河上，就带那里的 */
const FIND = [['peach', 90, 430], ['bamboo', 440, 640], ['feather', 640, 800], ['pod', 800, 1020], ['reed', 1030, 1310], ['coin', 1340, 1490], ['maple', 1500, 1720], ['cone', 1750, 1985], ['shell', 2310, 2850]];
const blade = (b, L, w, c, y = 0) => { for (let i = 0; i < 6; i++) { const f = (i + 0.5) / 6; b.add(prim.sphere(6, 4), mat(0, 0.004, -L * f, 0, y, 0, w * Math.sin(Math.PI * (0.12 + 0.8 * f)), 0.003, L / 9), C(c), soft); } };
const THING = {
  peach: b => { stick(b, V3(-0.05, 0.01, 0.05), V3(0.05, 0.018, -0.06), 0.005, 0.003, C('#6a4632'), soft); for (const [x, z, s] of [[0.03, -0.035, 1], [-0.01, 0.0, 0.85], [0.055, -0.065, 0.6]]) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; b.add(prim.sphere(6, 4), mat(x + Math.cos(a) * 0.014 * s, 0.022, z + Math.sin(a) * 0.014 * s, 0, 0, 0, 0.012 * s, 0.005, 0.012 * s), C(i % 2 ? '#ffb4c8' : '#ffd0dc'), soft); } },
  bamboo: b => { for (const a of [-0.5, 0, 0.5]) { const g = new GeoBuilder(); blade(g, 0.09, 0.009, a ? '#7aa048' : '#93b85a'); b.add(g.build(), mat(0, 0.004, 0.035, 0, a, 0), C('#ffffff'), soft); } stick(b, V3(0, 0.006, 0.035), V3(0.005, 0.01, 0.075), 0.003, 0.003, C('#8a9a50'), soft); },
  feather: b => { stick(b, V3(0, 0.008, 0.07), V3(0.01, 0.012, -0.07), 0.003, 0.0015, C('#d8d0c0'), soft); for (let i = 0; i < 11; i++) { const f = i / 10, w = 0.024 * Math.sin(Math.PI * (0.15 + 0.8 * f)); for (const s of [-1, 1]) b.add(prim.sphere(6, 4), mat(s * w * 0.6 + 0.01 * f, 0.011, 0.04 - 0.115 * f, 0, s * 0.7, 0, w * 0.8, 0.0025, 0.008), C(i > 8 ? '#5a6470' : '#f4f1ea'), soft); } },
  pod: b => { b.add(prim.taper(12, 1.9), mat(0, 0.03, 0, 0, 0, 0, 0.024, 0.045, 0.024), C('#8a9a52'), soft); for (let i = 0; i < 7; i++) { const a = i / 6 * TAU, q = i === 6 ? 0 : 0.026; b.add(prim.sphere(6, 4), mat(Math.cos(a) * q, 0.054, Math.sin(a) * q, 0, 0, 0, 0.007), C('#4a4a2a'), soft); } },
  reed: b => { stick(b, V3(0, 0.008, 0.08), V3(0, 0.012, -0.02), 0.003, 0.002, C('#a89a60'), soft); for (let i = 0; i < 9; i++) b.add(prim.sphere(6, 4), mat(Math.sin(i * 2.1) * 0.008, 0.013, -0.01 - i * 0.009, 0, 0, 0, 0.012 * (1.1 - i * 0.08), 0.007, 0.013), C(i % 2 ? '#e8dcc0' : '#d6c49c'), soft); },
  coin: b => { b.add(new THREE.TorusGeometry(0.026, 0.008, 6, 22), mat(0, 0.008, 0, Math.PI / 2, 0, 0, 1, 1, 0.5), C('#b08a48'), soft); stick(b, V3(0.02, 0.008, 0.02), V3(0.045, 0.006, 0.06), 0.004, 0.003, C('#c83a2a'), soft); stick(b, V3(0.02, 0.008, 0.02), V3(0.03, 0.006, 0.066), 0.004, 0.003, C('#d8503a'), soft); },
  maple: b => { for (const [a, l] of [[0, 0.062], [0.75, 0.054], [-0.75, 0.054], [1.6, 0.036], [-1.6, 0.036]]) { const g = new GeoBuilder(); blade(g, l, 0.012, a ? '#d8502c' : '#e86a34'); b.add(g.build(), mat(0, 0.003, 0, 0, a, 0), C('#ffffff'), soft); } stick(b, V3(0, 0.005, 0), V3(0.012, 0.008, 0.045), 0.0025, 0.002, C('#8a3a24'), soft); },
  cone: b => { for (let k = 0; k < 6; k++) for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + k * 0.45, q = 0.024 * Math.sin(Math.PI * (0.25 + 0.72 * k / 6)); b.add(prim.sphere(5, 4), mat(Math.cos(a) * q, 0.01 + k * 0.009, Math.sin(a) * q, 0, 0, 0, 0.009, 0.005, 0.009), C(k % 2 ? '#8a6440' : '#74502f'), soft); } },
  shell: b => { for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.1; stick(b, V3(0, 0.008, 0.025), V3(Math.sin(a) * 0.045, 0.012, 0.025 - Math.cos(a) * 0.05), 0.004, 0.008, C(i % 2 ? '#f0dcd0' : '#e4c0b4'), soft); } },
};
const UP = 0.17; // 船尾的席子有一点高
const CELL9 = i => V3(0.36 + (i % 3) * 0.135, 0.105 + UP, 2.42 + (i / 3 | 0) * 0.135);

const FOG = 185; // 一段雾有多少米
/** 一圈一圈积下来的事：雾、学会的琴声、长大的树和鸭、猫的小盒子、船尾的香。都不提示 */
/** 夜深时一盏灯也没有的那段河的中心：芦荡里 */
const DARK = 1180;
export class Years {
  constructor(g) {
    this.g = g; const s = g.save; s.gifts ??= []; s.fog ??= 0; s.fogIn ??= 0; s.noFog ??= 0; s.tree ??= s.loops; s.met ??= {}; s.giftAt ??= 0; LIFE.save = s; LIFE.boat = g.boat;
    this.shades = new Shades(g.scene); this.k = 0; this.go = 0; this.ps = null; this.echoT = 70; this.frogT = 3; this.bellT = 14; this.oarT = 4; this.sh = 6; this.lamp = V3(); this.inc = null; this.initBox(); this.initIncense();
  }
  clear() { const s = this.g.save; s.gifts = []; s.fog = 0; s.fogIn = 0; s.noFog = 0; s.tree = s.loops; s.met = {}; s.giftAt = 0; this.gifts.forEach(m => { m.visible = false; }); this.gift = null; if (this.g.boat.pet) this.g.boat.pet.carry = null; }

  // —— 小盒子 ——
  initBox() {
    const b = new GeoBuilder(), T = this.g.boat.tilt, add = g => { const m = new THREE.Mesh(g, solidMaterial()); m.renderOrder = 2; T.add(m); return m; }, w = (x, y, z, a, h, c, k = '#6a4128') => b.add(prim.box(), mat(x, y, z, 0, 0, 0, a, h, c), C(k), { stroke: 0.5, snow: 4 }), x = 0.495, z = 2.555;
    w(x, 0.088, z, 0.43, 0.022, 0.43, '#8a5c38'); for (const q of [-1, 1]) { w(x + q * 0.212, 0.115, z, 0.018, 0.062, 0.442); w(x, 0.115, z + q * 0.212, 0.442, 0.062, 0.018); w(x + q * 0.0675, 0.108, z, 0.01, 0.042, 0.41); w(x, 0.108, z + q * 0.0675, 0.41, 0.042, 0.01); } add(b.build()).position.y = UP;
    this.gifts = FIND.map(([k], i) => { const q = new GeoBuilder(); THING[k](q); const m = add(q.build()); m.scale.setScalar(1.25); m.position.copy(CELL9(i)); m.rotation.y = i * 1.9; m.visible = this.g.save.gifts.includes(k); return m; });
  }
  /** 猫睡在篷上，过一阵下来，把一样小东西放在船夫脚边；它走开以后，东西收进格子里 */
  bring(dt, s) {
    const g = this.g, S = g.save, cat = g.boat.pet, far = S.loops * L + s;
    if (!this.gift) { if (g.mode !== 'play' || cat.at !== 'roof' || cat.path || cat.st === 'pet' || g.mo.at || G.uSnow.value > 0.25 && s < 1750 || g.env.cur.rain > 0.15 || !(S.cnt.pet || S.loops) || Math.abs(far - S.giftAt) < 800 || R() > dt * 0.03) return; const i = FIND.findIndex(q => s >= q[1] && s <= q[2] || s + L <= q[2]); if (i < 0 || S.gifts.includes(FIND[i][0])) return; this.give(i); return; }
    const q = this.gift, m = this.gifts[q.i]; q.t += dt; if (q.st === 0) { if (cat.at === 'gift' && !cat.path) { q.st = 1; q.t = 0; } else if (q.t > 25) this.put(); /* 半路下雨躲进舱里了，便算带到 */ }
    else if (q.st === 1 && q.t > 0.9) { q.st = 2; q.t = 0; cat.carry = null; g.boat.tilt.add(m); m.position.set(0.09, 0.08 + UP, 2.4); m.rotation.set(0, 0.6, 0); m.scale.setScalar(1.25); g.audio.any('tap', 5, { v: 0.05, rate: 1.6 }); g.audio.inst('harp', g.audio.deg(8), { v: 0.1 }); cat.notice(V3(0, 9, 4).applyMatrix4(g.boat.tilt.matrixWorld), 5); }
    else if (q.st === 2 && q.t > 14 && cat.at !== 'gift') { q.st = 3; q.t = 0; q.a = m.position.clone(); }
    else if (q.st === 3) { const k = clamp(q.t / 1.6), e = k * k * (3 - 2 * k), b = CELL9(q.i); m.position.lerpVectors(q.a, b, e); m.position.y += Math.sin(k * Math.PI) * 0.16; if (k >= 1) { this.put(); g.audio.any('tap', 5, { v: 0.05, rate: 1.25 }); } }
  }
  give(i) { const m = this.gifts[i], cat = this.g.boat.pet; this.gift = { i, st: 0, t: 0 }; cat.head.add(m); m.position.set(0, -0.02, -0.076); m.rotation.set(0.1, 1.57, 0); m.scale.setScalar(1.15); m.visible = true; cat.carry = m; cat.go('gift'); }
  put() { const q = this.gift, m = this.gifts[q.i], S = this.g.save, k = FIND[q.i][0]; this.g.boat.tilt.add(m); m.scale.setScalar(1.25); m.position.copy(CELL9(q.i)); m.rotation.set(0, q.i * 1.9, 0); this.g.boat.pet.carry = null; if (!S.gifts.includes(k)) S.gifts.push(k); S.giftAt = S.loops * L + this.g.s; this.gift = null; this.g.persist(); }

  // —— 一炷香 ——
  initIncense() {
    const b = new GeoBuilder(), T = this.g.boat.tilt; this.ip = V3(-0.36, 0.475, 3.06); const p = this.ip; b.add(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.066, 0.02], [0.07, 0.05], [0.058, 0.066], [0.062, 0.074], [0.05, 0.074], [0.048, 0.055], [0, 0.055]].map(q => new THREE.Vector2(...q)), 18), mat(p.x, p.y, p.z), C('#6f8f86'), { stroke: 0.2, snow: 4 }); b.add(prim.cyl(14), mat(p.x, p.y + 0.056, p.z, 0, 0, 0, 0.047, 0.008, 0.047), C('#c8c0b0'), { stroke: 0.6, snow: 4 });
    const m = new THREE.Mesh(b.build(), solidMaterial()); m.renderOrder = 2; T.add(m); const q = new GeoBuilder(); q.add(prim.cyl(6), mat(0, 0.5, 0, 0, 0, 0, 1, 1, 1), C('#7a3a2a'), { stroke: 0, snow: 4 }); this.st = new THREE.Mesh(q.build(), solidMaterial()); this.st.renderOrder = 2; this.st.visible = false; this.st.position.copy(p).y += 0.05; T.add(this.st);
  }
  light() { const g = this.g; if (this.inc) return false; this.inc = { t0: performance.now(), L: 25 * 60, k: 0 }; this.st.visible = true; g.audio.keep('incense', true); g.audio.shot('tib_1', { v: 0.06, rate: 1.3 }); g.audio.inst('yin', g.audio.deg(2), { v: 0.25 }); this.iv = setInterval(() => this.incTick(), 1000); return true; }
  out() { if (!this.inc) return; this.inc = null; clearInterval(this.iv); this.st.visible = false; this.g.audio.keep('incense', false); }
  /** 用钟表算：切到别的窗口去做事，香也照样燃 */
  incTick() { const q = this.inc; if (!q) return; q.k = (performance.now() - q.t0) / 1000 / q.L; if (q.k >= 1) { const g = this.g; g.audio.bell(0.42); const p = this.st.localToWorld(V3(0, 0, 0)); if (!document.hidden) for (let i = 0; i < 6; i++) g.spark(p, { v: V3(rr(-0.06, 0.06), rr(0.2, 0.4), rr(-0.06, 0.06)), c: '#dfe4e8', s: 0.3, life: 5, a: 0.3, drag: 0.2 }); setTimeout(() => this.out(), 9000); this.inc.k = 1; clearInterval(this.iv); } }
  smoke(dt) {
    const q = this.inc; if (!q) return; const g = this.g, h = 0.3 * (1 - q.k) + 0.012, p = this._ip ??= V3(); this.st.scale.set(0.0048, h, 0.0048); if (q.k >= 1) return; p.set(0, 1, 0); this.st.localToWorld(p); g.aura.push([p.x, p.y, p.z, 0.075 + 0.012 * Math.sin(g.time * 2.3), '#ff6a2c', 0.95]);
  }

  // —— 雾天 ——
  /** 每走满一圈问一次：这一圈有没有雾。隔得太久就一定来。雾只起一小段（一分钟出头），在哪儿起不一定 */
  lap() { const s = this.g.save; if (s.fog > 0 || s.fogIn > 0) return; if (s.loops >= 2 && (R() < 0.14 || ++s.noFog > 7)) { s.fogIn = rr(120, 2460); s.noFog = 0; } }
  env(c) { c.fly *= 1 - 0.8 * hush(this.g.boat.pos.z);
    const k = this.k; if (k < 0.002) return; const e = smooth(0, 1, k); /* 夜雾灰蓝而暗，只剩灯；白天的雾是白的 */ c.low.lerp(this._fc ??= C('#2c3a4a'), 0.9 * e * clamp(c.night * 1.2)); c.amb.multiplyScalar(1 - 0.35 * e * clamp(c.night)); for (const n of ['top', 'mid']) c[n].lerp(c.low, 0.92 * e); c.sun.multiplyScalar(1 - 0.75 * e); c.fog = lerp(c.fog, 0.034, e); c.fogP = lerp(c.fogP, 1, e); c.fogN = lerp(c.fogN, 15, e); c.hill = lerp(c.hill, 0.85, e); c.mist = lerp(c.mist, 1, e); c.cloud *= 1 - 0.8 * e; c.stars *= 1 - e; c.galaxy *= 1 - e; c.aurora *= 1 - e; c.rainbow *= 1 - e; c.moonA *= 1 - 0.95 * e; c.glow *= 1 - 0.8 * e; c.ray *= 1 - e; c.shadow *= 1 - 0.8 * e; c.glit *= 1 - 0.8 * e; c.night = Math.max(c.night, 0.5 * e); c.rain *= 1 - 0.6 * e; c.bloom = lerp(c.bloom, Math.max(c.bloom, 0.5), e); c.wind *= 1 - 0.5 * e; }
  fog(dt, t, s) {
    const g = this.g, S = g.save, a = g.audio, b = g.boat; if (this.ps != null && g.mode === 'play') { let d = s - this.ps; if (d < -L / 2) d += L; if (S.fog > FOG) S.fog = FOG; if (d > 0 && d < 60) { if (S.fog > 0) S.fog = Math.max(0, S.fog - d); else if (S.fogIn > 0 && (S.fogIn -= d) <= 0) { S.fogIn = 0; S.fog = FOG; } } } this.ps = s;
    const on = S.fog > 0 && !g.alm.show ? 1 : 0; this.k += clamp(on - this.k, -dt / 20, dt / 20); g.stream.vis = this.k > 0.97 ? 165 : 1e9; if (this.k < 0.3) { if (a.B.b_frog && !on) delete a.B.b_frog; return; }
    if (!a.on || g.mode !== 'play') return; const cold = G.uSnow.value > 0.3;
    /* 靠声音认路：左边有蛙，右边有钟，前面有人摇橹，只听得见 */
    if (!this.fetching && !a.B.b_frog) { this.fetching = 1; a.decode('b_frog').then(q => { if (q) a.B.b_frog = q; this.fetching = 0; }).catch(() => { this.fetching = 0; }); }
    if ((this.frogT -= dt) < 0) { this.frogT = rr(3.5, 9); if (!cold) a.slice('b_frog', { v: rr(0.18, 0.34) * this.k, pan: -0.72 + rr(-0.12, 0.12), dur: rr(1.4, 3), lp: 3600 }); else a.shot(pick(['crane_1', 'crane_2']), { v: 0.05, pan: -0.7, lp: 1800, out: a.sfx }); }
    if ((this.bellT -= dt) < 0) { this.bellT = rr(34, 48); a.bell(0.16, 0.75); }
    if ((this.oarT -= dt) < 0) { this.oarT = rr(4.2, 5.4); a.oar(0.05 + 0.02 * Math.sin(t * 0.05), 0.12 * Math.sin(t * 0.07)); }
  }

  // —— 琴声留在河上 ——
  /** 弹过的一段，过上两圈，远处的箫、檐下的风铃、鸟叫里会偶尔冒出来。越往后越常 */
  learn(ph) { ph.l = this.g.save.loops; }
  echo(dt, s) {
    const g = this.g, a = g.audio, S = g.save; if ((this.echoT -= dt) > 0) return; this.echoT = rr(55, 120); if (!a.on || g.mode !== 'play' || a.energy > 0.3 || g.ui.qinOn || g.ui.zenOn || g.bot.p) return; const P = S.phrases.filter(p => S.loops - (p.l ?? 0) >= 2); if (!P.length || R() > 0.45 + 0.08 * S.loops) return; this.sing(pick(P), s);
  }
  sing(ph, s) {
    const g = this.g, a = g.audio, n = ph.p.map((d, i) => [d, i]).filter(q => q[0] != null).slice(0, 5); if (n.length < 3) return null; const i0 = n[0][1], sd = R() < 0.5 ? -1 : 1, T = a.ctx.currentTime + 0.2, b = g.boat.pos; let H = null; for (const c of g.stream.near()) for (const i of c.items) if (i.kind === 'house' && Math.abs(i.z - (b.z - 22)) < 26) H = i;
    if (H) { const pn = clamp((H.x - b.x) / 24, -0.75, 0.75); n.forEach(([d, i]) => a.chime(d < 100 ? a.deg(d + 5) : a.deg(124 + (d - 100) % 12, 1), rr(0.03, 0.045), pn, T + (i - i0) * 0.5 + rr(0, 0.05))); a.rustle(0.05, pn, 0.9); return 'chime'; }
    if (G.uNight.value > 0.45 || G.uSnow.value > 0.4) { n.forEach(([d, i], q) => a.inst('xiao', a.deg(d < 100 ? ((d % 7) + 7) % 7 + 4 : 124 + (d - 100) % 12), { t: T + (i - i0) * 0.62, v: 0.055, atk: 0.18, dur: q === n.length - 1 ? 2.4 : 1, pan: sd * 0.6 })); return 'xiao'; }
    const id = pick(['thrush_1', 'thrush_2']), m0 = a.deg(n[0][0]); n.slice(0, 4).forEach(([d, i]) => a.slice(id, { off: 0.2, dur: 0.34, v: 0.05, rate: clamp(Math.pow(2, (a.deg(d) - m0) / 12), 0.6, 1.7), t: T + (i - i0) * 0.4, pan: sd * 0.6, lp: 6000, out: a.sfx })); return 'bird';
  }

  update(dt, t, s) {
    const g = this.g; LIFE.laps = g.save.loops; LIFE.hour = g.env.hour; LIFE.rain = g.env.cur.rain; this.fog(dt, t, s); this.echo(dt, s); this.bring(dt, s); this.smoke(dt);
    { const q = G.uHush.value, d = ((DARK - s + L / 2) % L + L) % L - L / 2; q.set(g.boat.pos.z - d, 62, Math.abs(d) < 320 ? 0.97 * smooth(0.22, 0.5, G.uLate.value) : 0); } if (s > 1290 && s < 1580) { const H = this._H ??= []; H.length = 0; for (const c of g.stream.near()) if (c.homes) H.push(...c.homes); this.shades.update(dt, t, g.boat.pos, H, g.env.cur.night, G.uLate.value); } else this.shades.update(dt, t, g.boat.pos, [], 0, 0);
    /* 夜深了，水镇的窗一扇扇暗下去；过节的晚上不熄 */ const late = g.alm.year || g.alm.show ? 0 : (h => h > 21.5 ? clamp((h - 22.3) / 4.6) : h < 8 ? clamp((h + 1.7) / 4.6) : 0)(g.env.hour); G.uLate.value = Math.abs(late - G.uLate.value) > 0.3 ? late : damp(G.uLate.value, late, 2, dt); if (late > 0.06 && late < 0.95 && s > 1330 && s < 1560 && g.mode === 'play' && (this.sh -= dt) < 0) { this.sh = rr(6, 13); g.audio.clack(rr(0.012, 0.03), rr(-0.7, 0.7)); }
  }
}

