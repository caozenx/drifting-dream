import * as THREE from 'three';
import { V3, TAU, clamp, lerp, damp, smooth, noise2, R, rr } from '../core/util.js';
import { G } from '../core/glsl.js';
import { Birds, Drift } from '../world/life.js';
import { Floats, paperBoatGeo, lotusLampGeo, boxLampGeo } from '../world/things.js';
import { frogGeo } from '../world/critters.js';
import { solidMaterial } from '../core/glsl.js';
import { swayer } from '../world/flora.js';
import { hush } from '../world/shades.js';
import { AIR } from '../world/folk.js';
import { Falls } from './falls.js';
import { Plumes } from '../world/desert.js';
import { Rafts } from '../world/rafts.js';
import { lakeClear } from '../world/lake.js';
import { Swallows } from '../world/swallow.js';
import { SEA } from './weather.js';
import { terrain, L, sOf, band, still, cx, hw, way, height, BRIDGE } from '../world/river.js';

const PAPER = ['#fffaf0', '#fffaf0', '#fdf3e0', '#f7e4d8', '#e6eef4', '#f4d6d2', '#efe6c8', '#dbe6df'];

/** 沿途会遇见的一切：都由“舟在哪里”决定，没有剧本，也没有切换 */
export class Journey {
  constructor(g) {
    this.g = g; const S = g.scene, m = g.engine.mobile;
    this.lotusL = new Floats(46, lotusLampGeo()); this.boxL = new Floats(46, boxLampGeo()); this.papers = new Floats(m ? 90 : 150, paperBoatGeo()); for (const f of [this.lotusL, this.boxL, this.papers]) S.add(f.mesh);
    this.egret = new Birds(20, { color: '#f4f2ec', tip: '#b8b2a4', size: 0.6, kind: 'heron' }); this.geese = new Birds(13, { color: '#4a4640', tip: '#2a2826', size: 0.8, kind: 'goose' }); this.bfly = new Birds(9, { color: '#f6e0a0', tip: '#e8a860', size: 0.13 }); this.swal = new Swallows(); for (const b of [this.egret, this.geese, this.bfly, this.swal]) S.add(b.mesh);
    const D = (k, n, o) => { const d = new Drift(k, Math.round(n * (m ? 0.55 : 1)), o); d.mesh.visible = false; S.add(d.mesh); return d; };
    this.rafts = new Rafts(S); this.falls = new Falls(i => D('fall', 300, { box: [46, 14, 46], flow: [0.65, 0.2], seed: 7 + i * 5 }));
    this.dr = { flake: D('snow', 3600, { box: [60, 24, 60], c1: '#ffffff', size: 0.075, fall: 1.1, flow: [0.5, 0.3] }), fly: D('fly', 240, { box: [80, 7, 80], c1: '#d8ff80', c2: '#ffe888', size: 0.2 }), dust: D('dust', 260, { box: [40, 16, 40], c1: '#fff0c0', size: 0.05, fall: 0.05, flow: [0.15, 0.05] }) };
    this.frogs = []; this.lamps = []; this.L5 = Array.from({ length: 5 }, () => g.light(V3(0, -99, 0), '#ff9a48', 0, 4.5)); this.reset();
  }
  reset() { const z = this.g.boat.pos.z; for (const f of [this.lotusL, this.boxL, this.papers]) { f.b.forEach(b => { if (b.it) b.it.dead = true; }); f.b = []; } this.g.touch.sweep(); this.stars(false); this.spz = z + 24; this.flockAt = null; this.swal.reset(); this.gooseT = 6; this.fishT = 4; this.gustT = 6; this.gz = null; this.gA = 0; this.beam = null; this.beamT = undefined; G.uGust.value.y = 0; this.boltT = 8; this.metT = rr(30, 90); this.bellT = 6; this.bellN = -1; this.lanT = 2; this.dripT = 0; this.ds = 0; this.singT = 8; this.geese.b.forEach(b => { b.mode = 'off'; b.p.y = -50; }); this.egret.b.forEach(b => { b.mode = 'off'; b.p.y = -50; }); this.bfly.b.forEach(b => { b.mode = 'off'; b.p.y = -50; }); }

  // —— 与河段同来同去 ——
  adopt(c) {
    const pads = c.veg.find(v => v.userData.kind === 'pad'); if (!pads || c.s0 < 740) return; let n = 0;
    for (const h of pads.userData.handles) { if (n >= 3 || h.y > 0.3 || h.s < 0.75 || Math.abs(h.x - way(h.z)) < 3.6 || Math.abs(h.x - way(h.z)) > 11 || R() < 0.7) continue; n++; const m = new THREE.Mesh(frogGeo(), solidMaterial()); m.scale.setScalar(rr(0.7, 1)); m.position.set(h.x, 0.07, h.z); m.rotation.y = R() * TAU; c.group.add(m); const f = { m, c, h, st: 0, t: 0, v: V3() }; this.frogs.push(f); f.it = this.g.touch.add({ kind: 'frog', c, x: h.x, y: 0.2, z: h.z, r: 0.45, pri: 6, deg: 2 + n, on: (v, own) => this.hop(f, own) }); }
  }
  drop(c) { this.frogs = this.frogs.filter(f => f.c !== c); }
  hop(f, own) {
    if (f.st) return; f.st = 1; const g = this.g, a = g.audio, b = g.boat; f.it.dead = true; g.touch.sweep(); a.shot('tib_1', { v: 0.12, rate: 0.55 }); swayer.kick(f.h, 1); f.m.removeFromParent(); g.scene.add(f.m);
    const s = f.m.position.clone(), aboard = false, an = R() * TAU, e0 = V3(s.x + Math.cos(an) * 1.9, -0.15, s.z + Math.sin(an) * 1.9), dur = aboard ? 1 : 0.55, H = aboard ? 2.2 : 0.75;
    g.tween(dur, k => { const e = e0; f.m.position.lerpVectors(s, e, k); f.m.position.y += Math.sin(k * Math.PI) * H; f.m.rotation.set(0.9 * Math.cos(k * Math.PI), Math.atan2(-(e.x - s.x), -(e.z - s.z)), 0, 'YXZ'); }, x => x).then(() => { { g.plunge(e0.x, e0.z, { m: 0.06, h: 0.6, flat: 0.5 }); } }).catch(() => {}).finally(() => f.m.removeFromParent());
  }

  /** 叶心那汪水顺着歪下去的叶缘倾进河里：一小股，末了还滴两三滴 */
  pour(h, lx, sy, cy, pn) {
    const g = this.g, sd = Math.sign(lx) || 1, x = h.x + sd * cy * (h.s * 0.75 + 0.25), z = h.z - sd * sy * (h.s * 0.75 + 0.25), y = Math.max(0.12, h.y * 0.82), n = 5 + Math.round(h.s * 6), on = g.mode === 'play'; let k = 0;
    const one = () => { if (k >= n) return; const late = k > n - 4; for (let i = 0; i < (late ? 1 : 2); i++) g.spark(V3(x + rr(-0.05, 0.05), y, z + rr(-0.05, 0.05)), { v: V3(sd * cy * rr(0.25, 0.5), rr(-0.3, 0.1), -sd * sy * rr(0.25, 0.5)), c: '#cfdde6', s: late ? 0.05 : 0.075, a: 0.5, life: Math.sqrt(y / 4.6) + 0.04, g: -9.2, drag: 0 }); if (k % 2 === 0) { g.water.drop(x + sd * cy * 0.2, z - sd * sy * 0.2, late ? 0.16 : 0.34, late ? 0.25 : 0.45); if (on && this.g.audio.on) g.audio.drop(late ? 0.05 : 0.08, pn, g.audio.ctx.currentTime + Math.sqrt(y / 4.6), late ? 0.25 : 0.5); } k++; g.wait(late ? rr(0.28, 0.5) : 0.07).then(one).catch(() => {}); };
    g.wait(0.35).then(one).catch(() => {});
  }

  // —— 水上漂的 ——
  spawn(z) {
    this.g.mem.spawn(z, 3.4); if (hush(z) > 0.3 && R() < 0.8) return; /* 熄灯的河段，水上也只剩零星几盏 */
    const s = sOf(z), g = this.g, w = hw(z) * 0.72, tight = this.lotusL.b.concat(this.boxL.b).filter(q => Math.abs(q.z - z) < 16).length > 3, put = (F, kind, o) => { const x = cx(z) + rr(-w, w); if (height(x, z) > -0.8 || lakeClear(x, z, s)) return; if (kind === 'float') for (const L of [this.lotusL, this.boxL]) for (const q of L.b) if (Math.hypot(q.x - x, q.z - z) < 4.2) return; const b = F.add(x, z + rr(-2, 2), o); if (b) b.it = g.touch.add({ kind, o: b, x: b.x, y: 0.3, z: b.z, r: 0.75 * b.s, pri: 3, deg: clamp(Math.round(9 - Math.abs(x - cx(z)) / w * 6 + rr(-1, 1)), 0, 11) }); return b; };
    const dusk = Math.max(G.uNight.value > 0.3 ? 1 : 0, g.env.hour > 16.5 ? 1 : 0), dl = (0.12 + 0.88 * dusk) * (0.95 * band(s, 1120, 1330, 50) + 0.75 * band(s, 1330, 1530, 30) + 0.25 * band(s, 2460, 2690, 40)) + dusk * (0.3 * band(s, 660, 790, 30) + 0.16 * band(s, 60, 420, 30) + 0.12 * band(s, 1540, 1700, 30)), dp = 0.11 * band(s, 2470, 2700, 40) + 0.28 * Math.max(band(s, 20, 330, 20), 0.6 * band(s, 440, 640, 30)) + 0.08 * band(s, 1330, 1500);
    /* 灯与纸船都是三五成群，群与群之间留出空水 */ const gp = smooth(0.44, 0.6, noise2(z * 0.031 + 9, 4.2)), em = 1 - still(s), lit = () => { const q = R(); return q < 0.24 ? rr(1.1, 1.3) : q < 0.6 ? rr(0.55, 0.75) : rr(0.28, 0.42); }; /* 四盏里只有一盏亮的，其余是将尽的微光 */ /* 群也收着：一群不过几盏 */ if (R() < 0.4 * em * dl * (0.04 + 0.8 * gp) && !tight) R() < 0.55 ? put(this.lotusL, 'float', { g: lit(), s: rr(0.8, 1.15), c: ['#ffffff', '#ffe8e0', '#fff0d0'][R() * 3 | 0] }) : put(this.boxL, 'float', { g: lit(), s: rr(0.75, 1), c: ['#ffffff', '#ffd8c8', '#fff4d8'][R() * 3 | 0] });
    if (R() < em * dp * 0.62 * smooth(0.46, 0.62, noise2(z * 0.027 + 3, 17.7))) { const P = g.save.phrases; put(this.papers, 'paper', { s: rr(0.34, 0.56), c: PAPER[R() * PAPER.length | 0], phrase: s > 2360 && P.length && R() < 0.5 ? P[R() * P.length | 0] : null, cand: s > 1300 && R() < 0.6 }); }
  }
  /** 你弹的那句，折成纸船放下去 */
  paper(phrase) { this.answer(phrase); this.g.mem.paper(phrase); const g = this.g, b = g.boat, f = b.fwd, sd = R() < 0.5 ? -1 : 1, x = b.pos.x + f.x * 1 - f.z * 2.3 * sd, z = b.pos.z + f.z * 1 + f.x * 2.3 * sd; const p = this.papers.add(x, z, { s: 0.42, c: PAPER[R() * PAPER.length | 0], phrase, cand: G.uNight.value > 0.5, yaw: b.yaw + rr(-0.6, 0.6), gl: 1, vx: -f.z * 0.8 * sd, vz: f.x * 0.8 * sd + f.z * b.speed * 0.7, sp: 0.5 }); if (!p) return; p.it = g.touch.add({ kind: 'paper', o: p, x, y: 0.3, z, r: 0.6, pri: 3 }); g.water.drop(x, z, 0.6, 0.5); g.audio.drop(0.12, sd * 0.2, 0, 0.5); }

  stars(on) { if (on === !!this.st) return; const g = this.g; if (on) { this.st = []; for (let i = 0; i < 26; i++) this.st.push(g.touch.add({ kind: 'star', az: rr(-0.95, 0.95), el: rr(0.16, 0.62), x: 0, y: 0, z: 0, r: 3.4, deg: i % 8, lit: 0 })); } else { this.st.forEach(i => i.dead = true); this.st = null; g.touch.sweep(); } }

  /** 瀑布的水声：远远先听见一点，越近越满 */
  roar() { let k = 0; const b = this.g.boat.pos; for (const c of this.g.stream.near()) if (c.fall) { const d = Math.hypot(c.fall.x - b.x, c.fall.z - b.z); k = Math.max(k, 0.62 / (1 + (d / 19) ** 2) * smooth(125, 60, d)); if (d < 70 && Math.random() < 0.1) this.g.water.drop(c.fall.x + (Math.random() - 0.5) * 3, c.fall.z + (Math.random() - 0.5) * 3, 0.5, 0.5); } return k; }
  /** 一阵风：先在河的远处起一片细纹，走近了，草木一排排伏下去，到了船上，灯歪一歪，花叶落几片；过去以后，水慢慢平下来 */
  wind(dt, t, c, play, bz, B) {
    const g = this.g, a = g.audio, sn = 1 - 0.6 * c.snow; this.gustT -= dt;
    if (this.gustT < 0 && this.gz == null) { this.gs = G.uAir.value.y >= 0 ? 1 : -1; /* 风从哪头来 */ this.gz = bz - this.gs * 128; this.gk = rr(0.5, 0.75) + 0.55 * g.env.wx.air; this.gl = 0; this.gt = 0; this.gpan = rr(-0.4, 0.4); if (play) a.rustle(0.05 * sn, this.gpan, 1); }
    let here = 0;
    if (this.gz != null) {
      this.gt += dt; this.gz += this.gs * dt * 12.5; const d = this.gs * (this.gz - bz), A = this.gk * smooth(0, 2.4, this.gt) * smooth(46, 20, d) * sn; here = A * Math.exp(-((d / 13) ** 2)); G.uGust.value.set(this.gz, A * 1.55);
      if (!this.gl && d > -26) { this.gl = 1; if (play) { const k = Math.max(B(450, 640), B(1050, 1300)); a.rustle((0.16 + 0.26 * k) * sn, this.gpan, 0.75); if (a.on) a.rustle(0.15 * sn, -this.gpan * 0.6, 0.95, a.ctx.currentTime + 1.5); } }
      if (d > 48) { this.gz = null; this.gustT = lerp(rr(22, 42), rr(5, 11), g.env.wx.air); G.uGust.value.y = 0; }
    }
    this.gA = here; g.boat.gust = here; g.env.breeze = damp(g.env.breeze || 0, here, here > (g.env.breeze || 0) ? 2.5 : 0.35, dt); g.env.lull = damp(g.env.lull || 0, this.gz == null && this.gustT < 24 ? 1 : 0, 0.16, dt);
  }
  /** 云影与漏光：白天才有。阴云越厚影子越淡，漏下来的那一线光反而越显 */
  clouds(dt, t, s, c, play) {
    const g = this.g, day = smooth(0.35, 0.05, c.night), ov = g.env.wx.v.over, wet = Math.max(c.rain, c.flake || 0), C0 = G.uCloudS.value, B0 = G.uBeam.value;
    { const A = G.uAir.value, k = dt * 0.0105 * (1.4 + 4 * G.uAirK.value); C0.x -= A.x * k; C0.y -= A.y * k; } C0.z = damp(C0.z, day * (0.46 * smooth(0.12, 0.45, c.cloud) * (1 - 0.55 * ov)) * (1 - wet) * (1 - g.env.wx.v.mist) * (1 - g.cave.deep), 0.4, dt);
    const q = this.beam; if (!q) { this.beamT = (this.beamT ?? rr(18, 40)) - dt; if (this.beamT < 0) { this.beamT = rr(40, 85); if (play && day > 0.6 && wet < 0.3 && c.cloud > 0.25 && !g.cave.on) { const bz = g.boat.pos.z, z = bz - rr(55, 105), sd = R() < 0.5 ? -1 : 1; this.beam = { x: cx(z) + sd * (hw(z) + rr(0, 20)), z, r: rr(13, 21), t: 0, T: rr(15, 23) }; } } B0.w = 0; return; }
    q.t += dt; B0.set(q.x + q.t * 0.35, q.z, q.r, (1 + 0.7 * ov) * day * smooth(0, 4.5, q.t) * smooth(q.T, q.T - 5.5, q.t) * (1 - wet)); if (q.t > q.T) this.beam = null;
  }
  update(dt, t, s) {
    const g = this.g, a = g.audio, b = g.boat, bz = b.pos.z, c = g.env.cur, play = g.mode === 'play', cur = b.pos;
    while (this.spz > bz - 135) { this.spz -= 3.4; for (let i = 0, n = Math.max(1, Math.round(hw(this.spz) / 11)); i < n; i++) this.spawn(this.spz); }
    for (const f of [this.lotusL, this.boxL, this.papers]) { const n0 = f.b.length; for (const p of f.b) if (p.z > bz + 58 && p.it) p.it.dead = true; f.update(dt, t, b, terrain, g.blk); if (f.b.length !== n0) g.touch.sweep(); }
    (this.plume ??= new Plumes(this.g.scene)).update(cur.z, s, this.g.env.wx.air, c); { const k = band(s, 2020, 2320, 30); if (k > 0.3 && play && (this.sandT = (this.sandT ?? 9) - dt) < 0) { this.sandT = rr(22, 40); a.dune(0.16 * k * (0.35 + this.g.env.wx.air), rr(-0.5, 0.5)); } }
    this.rafts.update(dt, cur, c); { const S = 0.75 + 0.35 * c.wind + 2.4 * (this.gA || 0), sn = this.fs0 == null || Math.abs(s - this.fs0) > 20 && Math.abs(s - this.fs0) < L - 20; this.fs0 = s; this.falls.update(dt, s, c, G.uQtr.value, SEA.sum, V3(cur.x + b.fwd.x * 12, 0, cur.z + b.fwd.z * 12), S, sn); }
    for (const k in this.dr) { const d = this.dr[k], v = c[k]; d.mesh.visible = v > 0.02; if (!d.mesh.visible) continue; d.u.uAmt.value = v; if (k === 'flake') d.u.uSize.value = (d.s0 ??= d.u.uSize.value) * 1.25; if (k === 'flake') { /* 起雪是细冰粒，正下着是晶花，紧的时候成团成团，将停时疏疏几片大的 */ const was = this.flV ?? v; this.flV = damp(was, v, 0.25, dt); const end = clamp((this.flV - v) * 6); d.u.uBig.value = damp(d.u.uBig.value, clamp(0.06 + 0.9 * smooth(0.12, 0.85, v) + 0.6 * end), 0.5, dt); d.u.uPxH.value = g.engine.renderer.domElement.height / 2; } d.speed = 0.75 + 0.35 * c.wind + 2.4 * (this.gA || 0); d.update(dt, V3(cur.x + b.fwd.x * 12, 0, cur.z + b.fwd.z * 12)); }

    this.quiet(dt, c, play);
    // 声景：每一层随位置起落
    const B = (x, y, f = 50) => band(s, x, y, f), rain = c.rain; if ((this.ambT = (this.ambT || 0) - dt) < 0) { this.ambT = 0.4; this.sound(s, c); }
    /* 桥洞里回声最重，石窟和江崖下也有一点 */ a.setEcho(Math.max(0.9 * this.g.cave.deep, smooth(17, 5, Math.abs(((s - BRIDGE + L / 2) % L + L) % L - L / 2)), 0.34 * B(2132, 2172, 16), 0.26 * B(640, 676, 16))); /* 雪把声音吸走，竹林把外头隔开 */ a.setMuffle(Math.max(0.34 * clamp(c.snow * 1.15), 0.8 * this.hushS, 0.2 * B(485, 600, 30)), 2);
      /* 风过竹林，竹竿轻轻碰一下 */ if (play && B(485, 600, 20) > 0.4 && (this.knT = (this.knT ?? 6) - dt * (1 + 3 * (this.gA || 0))) < 0) { this.knT = rr(7, 17); const pn = rr(-0.8, 0.8); a.shot('clack', { v: rr(0.025, 0.05), rate: rr(0.42, 0.62), lp: 1900, pan: pn, out: a.sfx }); }

    { const A = AIR; A.rain = c.rain; A.flake = c.flake || 0; A.cold = c.snow; A.night = c.night; A.hour = g.env.hour; A.gust = Math.max(this.gA || 0, 0.45 * smooth(0.6, 1, g.env.wx.air)); A.hurry = 1 + 0.7 * smooth(0.45, 0.85, c.rain); A.boat = b; A.sound ??= (n, p, d) => { if (g.mode === 'play') g.audio.shot(n, { v: 0.11 / (1 + d * 0.045), rate: 0.8, lp: 2600, pan: clamp((p.x - g.boat.pos.x) / 22, -0.7, 0.7), out: g.audio.sfx }); }; }
    this.wind(dt, t, c, play, bz, B); this.clouds(dt, t, s, c, play);

    // 花随舟开
    for (const k of g.stream.near()) for (let i = k.fresh.length - 1; i >= 0; i--) { const h = k.fresh[i], d = bz - h.z; if (d > (h.to ? 62 : 135)) continue; k.fresh.splice(i, 1); const to = h.to ?? 1; if (h.bloom < to - 0.05 && (h.key ?? R()) < 0.92) { const b0 = h.bloom; g.wait(R() * 9).then(() => g.tween(h.to ? rr(20, 36) : rr(7, 14), q => { h.bloom = Math.max(h.bloom, lerp(b0, to, q)); })).catch(() => {}); } }

    // 鱼
    this.fishT -= dt; if (this.fishT < 0) { this.fishT = rr(5, 13) * (1 + 3 * c.snow); const d = rr(9, 24), x = way(bz - d) + rr(-0.6, 0.6) * hw(bz - d); if (play && c.snow < 0.3) { g.fish(x, bz - d, 0); if (R() < 0.3) g.wait(rr(0.3, 0.9)).then(() => g.fish(x + rr(-2, 2), bz - d + rr(-2, 2), 0)).catch(() => {}); } }

    // 鹭：歇在浅滩，舟近了便起飞
    if (!this.flockAt) for (const q of [772, 985, 1128, 1196, 1268]) { const d = ((q - s) % L + L) % L; if (d < 95 && d > 25) { const z0 = bz - d, sd = R() < 0.5 ? -1 : 1, P = []; for (let i = 0; i < 20; i++) { let x, z, k = 0; do { z = z0 + rr(-9, 9); x = cx(z) + sd * (hw(z) + rr(-7, 1)); } while ((height(x, z) > 0.5 || height(x, z) < -1.6) && k++ < 12); if (i < (q === 772 ? 7 : 20)) this.egret.perch(i, x, Math.max(height(x, z), 0) + 0.34, z, R() * TAU); else { this.egret.b[i].mode = 'off'; this.egret.b[i].p.y = -50; } P.push([x, z]); } this.flockAt = { q, x: cx(z0) + sd * hw(z0), z: z0, sd }; this.flockAt.it = g.touch.add({ kind: 'bird', x: this.flockAt.x, y: 0.5, z: z0, r: 5, deg: 6, on: () => { if (this.flockAt) this.flockAt.go = true; } }); break; } }
    if (this.flockAt) { const f = this.flockAt, d = Math.hypot(f.x - cur.x, f.z - bz); if (!f.gone && (f.go || d < 21)) { f.gone = true; f.it.dead = true; g.touch.sweep(); this.egret.b.forEach((q, i) => { if (q.mode === 'perch') { this.egret.takeoff(i, V3(-f.sd * rr(0.3, 0.9), 0, -rr(0.5, 1)).normalize(), R() * 1.6); g.wait(R() * 1.2).then(() => g.water.drop(q.p.x, q.p.z, 0.5, 0.4)).catch(() => {}); } }); if (play) { a.wings(9, 0.3, f.sd * 0.4); a.any('crane', 2, { v: 0.13, pan: f.sd * 0.4, out: a.sfx }); } } if (f.z > bz + 70) { f.it.dead = true; g.touch.sweep(); this.flockAt = null; } }
    // 春夏的燕子，秋天的雁
    { this.swal.update(dt, t, cur, play && Math.max(B(60, 420, 30), 0.8 * B(1335, 1500, 20)) > 0.5 && c.night < 0.35 && c.rain < 0.35 && c.snow < 0.15 && c.leaf < 0.4 && !g.cave.on, (x, z) => { g.water.drop(x, z, 0.22, 0.4); a.drop(0.05, clamp((x - cur.x) / 16, -0.6, 0.6), 0, 0.3); }); }
    const ge = Math.max(B(1130, 1290, 30), B(1560, 1680, 30)); this.gooseT -= dt;
    if (ge > 0.5 && this.gooseT < 0) { this.gooseT = rr(38, 60); const sd = R() < 0.5 ? -1 : 1, v = V3(-sd * 5.5, 0, -3.4), n = v.clone().normalize(), o = V3(cur.x + sd * 60, 30, bz - 55); this.geese.b.forEach((q, i) => { const r = (i + 1) >> 1, e = i % 2 ? 1 : -1; q.s = 0.66 + 0.04 * (i % 3); q.mode = 'line'; q.v.copy(v); q.p.copy(o).addScaledVector(n, -r * 2.3).add(V3(-n.z * e * r * 1.7, r * 0.1, n.x * e * r * 1.7)); q.life = 34; }); if (play) { a.shot('crane_2', { v: 0.07, lp: 1800, pan: sd * 0.5, out: a.sfx }); } }
    // 蝶
    const bf = B(70, 400, 25); this.bfly.b.forEach((q, i) => { if (bf > 0.5 && (q.mode === 'off' || q.p.z > bz + 22)) { const z = bz - rr(6, 30), sd = i % 2 ? 1 : -1; q.mode = 'flit'; q.o = V3(cx(z) + sd * (hw(z) - rr(1, 7)), rr(1, 2.4), z); q.p.copy(q.o); } else if (bf <= 0.5 && q.mode === 'flit') { q.mode = 'off'; q.p.y = -50; } });
    this.egret.update(dt, t); this.geese.update(dt, t); this.bfly.update(dt, t);

    // 雨、雷
    // 船穿过荷丛：叶子擦着船舷让开，沙沙地响，花苞一路跟着开
    if (play && B(820, 935, 10) > 0.02 && b.lift < 0.5) { this.brT = (this.brT || 0) - dt; this.brN = (this.brN || 0) - dt; const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw), act = clamp(Math.abs(b.speed) / 2.5); for (const k of g.stream.near()) if (Math.abs(k.z0 - 30 - bz) < 50) for (const v of k.veg) { const kd = v.userData.kind; if (kd !== 'pad' && kd !== 'lotus') continue; for (const h of v.userData.handles) { const dx = h.x - cur.x, dz = h.z - bz; if (dx * dx + dz * dz > 80) continue; const lz = -dx * sy - dz * cy, lx = dx * cy - dz * sy, al = Math.abs(lx);
      if (h.br || lz > 4.2 || lz < 0 || al > 1.3 + (h.s || 0.3) * 0.75) continue; h.br = 1; const pn = clamp(lx * 0.3, -0.6, 0.6), sz = clamp(h.k || h.s || 0.6); swayer.kick(h, 0.3 * act); if (this.brT < 0) { this.brT = rr(0.16, 0.42); a.rustle(0.05 + 0.07 * sz * act, pn, 0.6); if (h.y > 0.3 && R() < 0.5) a.leafDrop(sz, 0.06, pn, 0); } if (kd === 'pad' && G.uWet.value > 0.3 && h.k > 0.45) this.pour(h, lx, sy, cy, pn); if (this.brN < 0 && (kd === 'lotus' || sz > 0.7)) { this.brN = rr(0.9, 1.9); a.inst(kd === 'lotus' ? 'zheng' : 'harp', a.deg(clamp(Math.round(9.5 - sz * 6), 0, 10)), { v: 0.13, pan: pn }); } } } }
    if (rain > 0.12) { this.dripT -= dt; if (this.dripT < 0) { this.dripT = 0.05 + (1 - rain) * 0.2; const P = g.touch.items.filter(i => i.kind === 'pad' && Math.abs(i.z - bz) < 26); if (P.length) { const p = P[R() * P.length | 0]; swayer.kick(p.h, 0.12); const pn = clamp((p.x - cur.x) / 24, -0.8, 0.8); if (R() < 0.6) a.leafDrop(p.h.k * 0.85, rr(0.05, 0.13), pn); if (play && R() < 0.045) a.inst('harp', a.deg(p.deg), { v: 0.13, pan: pn }); } } }
    this.boltT -= dt; if (this.boltT < 0) { this.boltT = rr(13, 26); if (rain > (g.alm.q.storm ? 0.25 : 0.6)) { const k = R(); g.flash(0.25 + 0.5 * (1 - k)); g.wait(0.6 + k * 2.2).then(() => a.thunder(0.5 - 0.25 * k, k, rr(-0.5, 0.5))).catch(() => {}); } }

    this.mood(dt, t, s, c, play);

    // 灯火：天灯、远钟、流星
    this.lanT -= dt; if (this.lanT < 0) { const fest = g.alm.year || g.alm.moon; this.lanT = rr(6, 13) * (fest ? 0.5 : 1); const k = (g.skyList.length < (fest ? 12 : 6) ? 1 - Math.min(1, c.rain * 4) : 0) * ( g.alm.year || g.alm.moon ? B(1120, 1540, 40) * c.night : B(1350, 1500, 20) * smooth(0.5, 0.9, c.night)); if (R() < k) { const d = rr(16, 70), sd = R() < 0.5 ? -1 : 1, z = bz - d; g.skyLamp(cx(z) + sd * (hw(z) + rr(2, 14)), 3.5, z); } }
    /* 近寺：一轮三声，一声比一声轻远，再静上半分钟 */ this.bellT -= dt; if (this.bellT < 0) { const n = this.bellN = ((this.bellN ?? -1) + 1) % 3; this.bellT = n < 2 ? rr(6.5, 8) : rr(24, 30); if (!(B(1530, 1650, 20) > 0.4 || B(1840, 1970, 20) > 0.4)) { this.bellT = 1.5; this.bellN = -1; } else if (play) { a.bell([0.5, 0.36, 0.24][n] * Math.max(B(1500, 1690, 60), 0.6 * B(1830, 1980, 40)), 0.35); } }
    this.metT -= dt; const clear = clamp(c.stars * 1.2) * smooth(0.7, 1, c.night), sk = Math.max(B(2470, 2690, 30) * clear, 0.35 * B(1190, 1260, 20) * clear, 0.14 * clear, g.alm.star ? 0.9 * c.night : 0); if (this.metT < 0) { this.metT = g.alm.star ? rr(25, 60) : rr(55, 130); /* 偶尔才有一颗 */ if (R() < sk) { g.meteor(); if (s > 2510 && !b.guests.star.on) g.wait(1.5).then(() => g.welcome('star')).catch(() => {}); } }
    this.stars(B(2470, 2690, 20) * clear > 0.3); if (this.st) for (const q of this.st) { const y = q.az, Rr = 165; q.x = cur.x + Math.sin(y) * Math.cos(q.el) * Rr; q.y = Math.sin(q.el) * Rr; q.z = bz - Math.cos(y) * Math.cos(q.el) * Rr; q.lit *= Math.exp(-dt * 0.5); g.aura.push([q.x, q.y, q.z, 2.2 + q.lit * 3, '#cfe0ff', (0.42 + 0.2 * Math.sin(t * 1.7 + q.az * 40) + q.lit * 0.5) * sk]); }


    // 住下来的客人
    if (play) { const W = id => { if (!b.guests[id].on) g.welcome(id); }; const S = (id, on) => { const q = b.guests[id]; q.want = on ? 1 : 0; }; /* 应时的客人：季节过了就走，雪人是自己化掉的 */ S('snowman', c.snow > 0.35); S('leaf', s > 760 && s < 1320); { const u = b.guests.umbrella; u.want = rain > (u.want ? 0.07 : 0.17) ? 1 : 0; } S('petals', s < 640 || s > 2660); if (s > 1000 && s < 1040) W('leaf'); if (s > 1930 && s < 1960) W('snowman'); const wantCape = c.snow > 0.5; b.cape.visible = wantCape; }
    // 有旧句子的纸船，靠近了会自己哼出来
    this.singT -= dt; if (this.singT < 0 && play) { this.singT = rr(10, 20); const o = this.papers.b.filter(p => p.phrase && Math.abs(p.z - bz) < 32); if (o.length) { const p = o[R() * o.length | 0]; p.gl = 1; g.touch.play(p.phrase, 0.24).catch(() => {}); } }

    // 最近的五盏灯真的照亮四周
    const N = c.night, all = []; if (N > 0.02) { for (const f of [this.lotusL, this.boxL]) for (const p of f.b) all.push([p.x, 0.45, p.z, (0.42 * p.g + p.gl + (p.keep ? 0.5 : 0)) * p.k, 3, p]); if (g.cave.on) for (const p of g.cave.lamps.b) all.push([p.x, 0.5, p.z, (0.85 + p.gl) * p.k, 4.2, p]); for (const p of this.papers.b) if (p.cand) all.push([p.x, 0.5, p.z, 0.25 + p.gl * 0.6, 2.4, p]); for (const k of g.stream.near()) for (const l of k.lamps) { l.gl = (l.gl || 0) * Math.exp(-dt); all.push([l.x, l.y, l.z, ((l.lit ? 1.55 : 0.85) + l.gl * 1.5) * (l.bed && !l.lit ? 1 - 0.94 * smooth(l.bed * 0.1 - 0.012, l.bed * 0.1 + 0.012, G.uLate.value) : 1), 6, l]); } } else for (const k of g.stream.near()) for (const l of k.lamps) if (l.lit) all.push([l.x, l.y, l.z, 1.55, 6, l]);
    if (g.co?.on) all.push([g.co.p.x, 0.9, g.co.p.z, 0.9 + g.co.gl, 5, g.co]); for (const m of g.tog?.m.values() || []) if (m.o.visible) all.push([m.p.x, 0.9, m.p.z, 0.9 + m.gl, 5, m]); /* 熄了灯的那段河：只剩自己点过的灯 */ if (G.uHush.value.z > 0.001) for (const l of all) if (!l[5]?.lit && !l[5]?.keep) l[3] *= 1 - hush(l[2]); this.lamps = all; const w = all.map(l => [(l[0] - cur.x) ** 2 + (l[2] - bz + 8) ** 2, l]).sort((p, q) => p[0] - q[0]); /* 每盏光跟定一盏灯：换灯时旧的先慢慢暗下去，新的再慢慢亮起来，水里的倒影不会一下子跳出来 */ const top = w.slice(0, 9);
    for (const q of this.L5) { const m = q.key && top.find(e => e[1][5] === q.key), l = m?.[1]; if (l) { q.p.set(l[0], l[1], l[2]); q.r = l[4]; } q.k = damp(q.k, l ? l[3] * N * smooth(46, 26, Math.sqrt(m[0])) : 0, l ? 1.3 : 2, dt); if (!l && q.k < 0.012) { q.k = 0; q.key = null; const n = w.slice(0, 5).find(e => !this.L5.some(o => o.key === e[1][5])); if (n) { q.key = n[1][5]; q.p.set(n[1][0], n[1][1], n[1][2]); q.r = n[1][4]; } } }
  }
  /** 雪下大了，远处一层层闷下去，只剩桨声和篷上细细的雪声；雪一停，远远传来一声钟 */
  quiet(dt, c, play) {
    const a = this.g.audio, f = this.g.cave.on ? 0 : smooth(0.3, 0.85, c.flake || 0); this.hushS = damp(this.hushS || 0, f, 0.35, dt); if (!play) return;
    if (f > 0.05 && (this.flT = (this.flT || 0) - dt) < 0) { this.flT = rr(0.05, 0.28) / (0.3 + f); a.flake(rr(0.006, 0.02) * (0.5 + 0.5 * f)); }
    if (f > 0.4) this.snowed = Math.min(30, (this.snowed || 0) + dt); else if ((c.flake || 0) < 0.16 && this.snowed > 0) { if (this.snowed > 10) { const pn = R() < 0.5 ? -0.45 : 0.45; this.g.wait(rr(3, 5)).then(() => { a.bell(0.34, pn); this.rang = (this.rang || 0) + 1; }).catch(() => {}); this.bellT = Math.max(this.bellT, 20); } this.snowed = 0; }
  }
  /** 河上 s 处此刻该有的声音 */
  sound(s, c) {
    const a = this.g.audio; const B = (x, y, f = 50) => band(s, x, y, f), rain = c.rain, zone = s < 60 || s > 2720 ? 'mist' : s < 440 ? 'peach' : s < 645 ? 'bamboo' : s < 1050 ? 'lotus' : s < 1325 ? 'reed' : s < 1530 ? 'town' : s < 1715 ? 'maple' : s < 2005 ? 'snow' : s < 2330 ? 'sand' : 'star'; a.setKey(zone); /* 琴随景疏密：空水处几乎不响，水镇最满，雪里只剩很远的箫 */ a.dens = { mist: 0.4, peach: 0.7, bamboo: 0.55, lotus: 0.7, reed: 0.5, town: 1, maple: 0.55, snow: 0.2, sand: 0.3, star: 0.42 }[zone] * (1 - still(s)); a.away = Math.max(still(s) * 0.7, zone === 'snow' ? 1 : 0);
    const N = c.night, day = 1 - N, cold = 1 - clamp(c.snow * 2.5); a.setAmb({ lap: (0.31 - 0.12 * rain) * (1 + 0.18 * Math.sin(this.g.time * 0.21)), fall: this.roar(), brook: (0.125 + 0.15 * B(440, 640) + 0.05 * B(1700, 1760) - 0.07 * B(2340, 2640) - 0.05 * B(1080, 1290)) * (1 - 0.35 * rain) * (1 + 0.22 * Math.sin(this.g.time * 0.13) + 0.12 * Math.sin(this.g.time * 0.31 + 1)) /* 潺潺的水一路都有，慢慢近、慢慢远；湖上淡些 */, woods: (0.28 * B(40, 420) * (1 - rain) + 0.2 * B(1560, 1660)) * day, dawn: 0.5 * (1 - rain) * (1 - 0.7 * c.snow) * Math.exp(-((this.g.env.hour - 5.6) ** 2) / 1.6), wind: 0.02 + 0.07 * B(1060, 1290) + 0.16 * B(1690, 1970) + 0.1 * B(2020, 2320) + 0.11 * (this.gA || 0) + 0.08 * smooth(0.35, 1, this.g.env.wx.air), rain: rain * (0.3 + 0.42 * rain), leafrain: rain * 0.5 * Math.max(B(700, 1010), B(400, 480)), frog: 0.34 * Math.max(B(840, 1110), 0.6 * rain * B(80, 1100)) * (0.25 + 0.75 * N) * (1 - 0.4 * rain) * cold, cricket: 0.24 * Math.max(B(1010, 1500, 60), 0.6 * B(40, 1010, 60)) * N * (1 - rain) * cold, night: 0.22 * Math.max(B(1080, 1540, 60), 0.6 * B(40, 1080, 60)) * N * cold, cicada: 0.16 * B(560, 1000, 40) * day * (1 - rain), birds: day * (0.75 * B(0, 640, 60) + 0.3 * B(1560, 1680) + 0.4 * B(2710, 2760)) * (1 - rain), owl: N * (1 - rain) * Math.max(0.5 * B(1500, 1700), 0.4 * B(1100, 1290), 0.35 * B(440, 640)), crane: 0.6 * B(1090, 1290) + 0.25 * B(700, 800), gust: B(460, 640) * 0.7 + B(1060, 1290) * 0.7 + 0.2 });
    if (this.hushS > 0.01) { const q = 1 - 0.62 * this.hushS; for (const k of ['lap', 'brook', 'wind', 'gust', 'owl', 'crane', 'night', 'birds', 'dawn', 'woods']) a.ambP[k] *= q; a.dens *= q; }
    this.g.cave.amb(a.ambP);
  }
  /** 天气的前后脚、桥洞里、放手发呆的时候：都不提示，留意了才觉得到 */
  mood(dt, t, s, c, play) {
    const g = this.g, a = g.audio, b = g.boat, P = b.pos, rain = c.rain, W = (x, y, z) => V3(x, y, z).applyMatrix4(b.tilt.matrixWorld);
    // 雨前：天先压暗一层，零星几颗大的先落下来
    const pre = this.pre = damp(this.pre || 0, clamp((g.env.rainAt(s + 55) - rain) * 1.6) * smooth(0.5, 0.15, rain), 0.8, dt); if (pre > 0.01) g.engine.post.uExposure.value *= 1 - 0.13 * pre;
    this.preT = (this.preT ?? 1) - dt; if (this.preT < 0) { this.preT = rr(0.25, 1.1) / (0.4 + pre); if (play && pre > 0.18 && rain < 0.25) { const x = P.x + rr(-9, 9), z = P.z - rr(-2, 16), pn = clamp((x - P.x) / 14); g.water.drop(x, z, 0.2, 0.24); if (R() < 0.6) a.drop(rr(0.05, 0.11), pn, 0, rr(0.3, 0.8)); else a.leafDrop(rr(0.3, 0.9), 0.09, pn); } }
    // 雨后：篷檐还滴着水，一滴比一滴慢
    this.soak = clamp((this.soak || 0) + dt * (rain > 0.15 ? rain * 0.12 : -0.022)); this.eaveT = (this.eaveT ?? 0) - dt;
    if (play && this.soak > 0.04 && rain < 0.3 && c.snow < 0.3 && this.eaveT < 0) { this.eaveT = rr(0.35, 1) / (0.25 + this.soak); const sd = R() < 0.5 ? -1 : 1, p = W(sd * 1.02, 0.95, rr(-0.7, 1.7)); g.spark(p, { v: V3(0, -0.4, 0), g: -8, s: 0.07, life: 0.5, a: 0.8, c: '#e4f0f6', drag: 0 }); g.wait(0.42).then(() => { g.water.drop(p.x + sd * 0.25, p.z, 0.18, 0.2); a.drop(0.05 + 0.05 * R(), sd * 0.35, 0, 0.25 + 0.4 * R()); }).catch(() => {}); }
    // 桥洞：石缝里渗下来的水，一声一声带着回响
    const br = smooth(8, 4, Math.abs(((s - BRIDGE + L / 2) % L + L) % L - L / 2)); this.arT = (this.arT ?? 0) - dt; if (play && br > 0.3 && this.arT < 0) { this.arT = rr(0.7, 1.8); const x = P.x + rr(-4, 4), z = P.z - rr(-1, 5); g.water.drop(x, z, 0.2, 0.26); a.drop(0.13, clamp((x - P.x) / 6), 0, rr(0.2, 0.6)); }
    // 放手发了会儿呆：流萤聚到灯边，蝴蝶绕着船头
    const idle = play && g.away > 14 && g.away < 9000; this.calm = damp(this.calm || 0, idle ? 1 : 0, idle ? 0.35 : 1.2, dt); const ff = this.calm * c.night * (1 - clamp(c.snow * 2)) * (1 - clamp(rain * 2));
    if (ff > 0.02) { const l = b.lampPos; for (let i = 0; i < 9; i++) { const h = i * 2.4, w = 0.16 + 0.03 * (i % 4), q = 0.7 + 0.5 * (i % 3) + (1 - this.calm) * 7; const k = smooth(0.1, 0.8, Math.sin(t * (0.9 + 0.13 * i) + h)); g.aura.push([l.x + Math.sin(t * w * 2.1 + h) * q, l.y - 0.1 + Math.sin(t * w * 3.3 + h * 2) * 0.5, l.z + Math.cos(t * w * 1.7 + h * 1.3) * q, 0.3, i % 3 ? '#d8ff88' : '#ffe890', ff * (0.12 + 0.8 * k)]); } }
    if (this.calm > 0.3 && this.bfly.b[0].mode === 'flit') for (let i = 0; i < 3; i++) { const q = this.bfly.b[i]; if (q.mode === 'flit') { const w = W(Math.sin(t * 0.21 + i * 2) * 1.3, 1.25 + 0.3 * i, -2.6 + Math.cos(t * 0.17 + i) * 1.2); q.o.lerp(w, 1 - Math.exp(-0.9 * dt)); } }
  }
  /** 夜里你弹了一句，远处有人用箫应一声，岸上一盏灯跟着亮了亮 */
  answer(ph) {
    const g = this.g, a = g.audio; if (G.uNight.value < 0.5 || G.uSnow.value > 0.5 || !a.on || g.time < (this.ansT || 0)) return; const n = ph.p.filter(d => d != null).slice(-4); if (n.length < 3) return; this.ansT = g.time + 45;
    const sd = R() < 0.5 ? -1 : 1, z0 = g.boat.pos.z, all = []; for (const k of g.stream.near()) for (const l of k.lamps) if (l.z < z0 - 14 && l.z > z0 - 70) all.push(l); const l = all[R() * all.length | 0], pn = l ? clamp((l.x - g.boat.pos.x) / 22, -0.7, 0.7) : sd * 0.6;
    g.wait(rr(5, 7)).then(() => { let q = a.ctx.currentTime + 0.1; n.forEach((d, i) => { const len = i === n.length - 1 ? 2.6 : rr(0.8, 1.25); a.inst('xiao', a.deg(((d % 5) + 5) % 5 + 5), { t: q, v: 0.085, atk: 0.2, dur: len + 0.4, pan: pn, bend: i && R() < 0.3 ? -0.7 : 0 }); q += len; }); if (l) return g.tween(4.5, k => { l.gl = Math.max(l.gl || 0, 2.2 * Math.sin(k * Math.PI)); }); }).catch(() => {});
  }
  /** 雪岸上的鹿：先站着看你，再沿岸陪你走一段 */
  halo(G2, t) {
    const N = this.g.env.cur.night, z0 = this.g.boat.pos.z; const f = 0.92 + 0.08 * Math.sin(t * 5.1);
    for (const [x, y, z, k, r, o] of this.lamps) { const n = o?.lit ? Math.max(N, 0.5) : N; /* 点过的灯，白天也还亮着 */ if (n < 0.02) continue; const far = smooth(118, 78, Math.abs(z - z0)); if (far <= 0) continue; const big = r > 5; G2.put(x, y, z, big ? 2.6 : 1.7, big ? 2.6 : 1.7, 0, 1, 0.56, 0.22, (big ? 0.24 : 0.2) * k * n * f * far); }
  }
}

