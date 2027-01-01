import * as THREE from 'three';
import { V3, clamp, lerp, smooth, damp, angDiff, R, rr } from '../core/util.js';
import { LEG, SIZE, wingPose } from '../world/pelican.js';
import { cx, hw, height } from '../world/river.js';

/**
 * 有个歇脚处的鹈鹕：平日理毛、打盹、伸喉囊、张翅，隔一阵下水去兜鱼，吃完踩着水面跑起来，再飞回去。
 * 歇脚处（host）可以是船头，也可以是水里的木桩台。沿河那几只由 Pelicans 管；船头的鸬鹚（cormorant.js）也从这里长出来。
 * 姿势是一组数，朝目标一点点靠过去，所以哪个动作接哪个动作都不跳。
 */
export const N = {}; const S = Math.sin; ['bp', 'br', 'n1', 'n2', 'n3', 'hp', 'ny', 'hr', 'jaw', 'pw', 'ph', 'wl', 'wr', 'we', 'y', 'll', 'lr', 'sl', 'sr', 'tl', 'tx', 'wd'].forEach((k, i) => { N[k] = i; });
export const NP = 22, pose = o => { const a = new Float64Array(NP); for (const k in o) a[N[k]] = o[k]; return a; };
/* 身子斜挺着，颈折成一个 S，长喙压在胸前 */
const REST = { bp: 0.5, n1: -0.62, n2: 0.75, n3: -0.92, hp: -0.5 }, CALM = { bp: 0.52, n1: -0.45, n2: 0.3, n3: -0.4, hp: -0.38 }, TALL = { bp: 0.6, n1: -0.22, n2: -0.6, n3: 0.42, hp: -0.3 };
const P = {
  rest: pose(REST), calm: pose(CALM), tall: pose(TALL),
  doze: pose({ bp: 0.44, n1: -0.25, n2: 0.62, n3: -0.45, hp: -0.42, ny: 2.75, y: -0.02 }),
  chest: pose({ bp: 0.56, n1: -0.42, n2: 0.62, n3: -1.15, hp: -1.2, ny: 0.25 }), side: pose({ bp: 0.5, n1: -0.3, n2: 0.42, n3: -0.95, hp: -0.75, ny: 2.0 }),
  toss: pose({ bp: 0.68, n1: -0.2, n2: -0.55, n3: 0.42, hp: 1.28, jaw: 0.1, pw: -0.35, ph: -0.3 }), gape: pose({ bp: 0.5, n1: -0.5, n2: 0.85, n3: -0.62, hp: 0.62, jaw: 1.0, pw: 1.5, ph: 1.4 }),
  flap: pose({ ...TALL, bp: 0.86, wl: 1, wr: 1, we: 0.25 }), reach: pose({ ...CALM, bp: 0.34, n1: -0.5 }), ready: pose({ bp: 0.12, n1: -0.35, n2: 0.1, n3: -0.1, hp: -0.3, y: -0.09, ll: 0.55, lr: 0.55, sl: -1.0, sr: -1.0, wl: 0.3, wr: 0.3, we: 0.2 }),
  fly: pose({ bp: 0.03, n1: 0.2, n2: 0.75, n3: -1.5, hp: 0.62, wl: 1, wr: 1, we: 0.1, ll: -1.5, lr: -1.5, sl: -0.35, sr: -0.35 }), flare: pose({ bp: 0.85, n1: -0.3, n2: 0.1, n3: -0.35, hp: -0.35, wl: 1, wr: 1, we: 0.55, ll: 0.75, lr: 0.75, sl: 0.1, sr: 0.1 }),
  swim: pose({ bp: 0.02, n1: -0.15, n2: 0.45, n3: -0.55, hp: -0.3 }), dip: pose({ bp: -0.2, n1: -1.0, n2: -0.75, n3: 0.1, hp: 0.1, jaw: 0.42, pw: 1.9, ph: 3.0 }), drain: pose({ bp: 0.04, n1: -0.3, n2: 0.2, n3: -0.55, hp: -0.85, jaw: 0.05, pw: 1.5, ph: 2.6 }), gulp: pose({ bp: 0.12, n1: 0.05, n2: -0.3, n3: 0.3, hp: 0.95, jaw: 0.08, pw: 0.5, ph: 0.7 }), run: pose({ bp: 0.3, n1: -0.5, n2: 0.0, n3: 0.15, hp: -0.1, wl: 1, wr: 1, we: 0.3 }),
};
/* 歇着时的动作：[多久, 更久一点, 下一步爱做什么] */
const ACT = { look: [5, 6], rest: [9, 12], doze: [16, 20], chest: [5, 4], side: [6, 5], toss: [2.6, 0.6], gape: [2.5, 0.5], flap: [3.4, 0.6], reach: [4, 1], shake: [1.5, 0.3], scratch: [2.6, 0.8] };
const NEXT = { look: ['rest', 'chest', 'side', 'toss', 'flap', 'reach', 'gape', 'rest'], rest: ['look', 'look', 'doze', 'chest', 'side', 'scratch'], doze: ['gape', 'look', 'reach'], chest: ['side', 'shake', 'rest'], side: ['chest', 'shake', 'look', 'flap'], toss: ['look', 'rest', 'shake'], gape: ['toss', 'look', 'rest'], flap: ['shake', 'look'], reach: ['flap', 'look', 'rest'], shake: ['look', 'rest'], scratch: ['shake', 'look'] };
const SEAT = V3(0.27, 0.915 + LEG * SIZE, -3.25), OUT = -1.35, FWD = -0.12;
const A = V3(), B = V3(), C = V3(), D = V3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ');
const put3 = (a, x, y, z) => { a[0] = x; a[1] = y; a[2] = z; };
const AIR = new Set(['down', 'home', 'run', 'ski', 'dive', 'up', 'hopto']);
const bez = (o, a, b, c, d, u) => { const v = 1 - u; return o.set(0, 0, 0).addScaledVector(a, v * v * v).addScaledVector(b, 3 * v * v * u).addScaledVector(c, 3 * v * u * u).addScaledVector(d, u * u * u); };

export class Pelican {
  /** 一种鸟一份：模型、姿势、动作、站在哪、多大、扇翅快慢 */
  static K = { key: 'pelican', P, ACT, NEXT, seat: SEAT, out: OUT, fwd: FWD, size: SIZE, beat: 1, poke: ['gape', 'flap', 'toss'] };
  constructor(g, beasts, host = null) { this.g = g; this.beasts = beasts; this.K = this.constructor.K; this.h = host || g.boat; this.afloat = !host; this.out = host?.out ?? this.K.out; this.p = this.K.P.rest.slice(); this.v = new Float64Array(NP); this.o = new Float64Array(NP); this.pos = V3(); this.mode = 'none'; this.T = 0; this.wait = rr(5, 9); this.yaw = 0; this.face = this.out; this.f = 0; this.sc = 0; this.w = { s: 9 }; this.n = 0; }
  /** 换了地方、读了档：在船上的就还在船上 */
  reset() { if (!this.rig) return; if (this.mode !== 'none') this.sit(); }
  sit() { this.mode = 'perch'; this.act = 'look'; this.T = this.len = 4; this.fish = rr(28, 50); this.yaw = this.face = this.out; this.p.set(this.K.P.calm); this.v.fill(0); this.rig.mesh.visible = true; this.tw = 0; this.lk = 0; this.on = 1; }
  seat(o) { return o.copy(this.at?.seat || this.h.seat || this.K.seat).applyMatrix4(this.h.tilt.matrixWorld); }
  touchable() { this.it = this.g.touch.add({ kind: 'bird', o: this.pos, x: 0, y: 0, z: 0, r: 0.75, pri: 9, deg: 3, on: (_, own) => { if (own) this.poke = 1; } }); }
  /** 走远了，把模型还回去 */
  leave() { if (this.it) this.it.dead = true; if (this.rig) this.beasts.give(this.K.key, this.rig); this.rig = this.it = null; this.mode = 'none'; }
  /** 猫看见了 */
  seen(s) { if (this.afloat) this.g.boat.pet.notice(this.pos, s); }
  /** 歇脚处坐标里的一点（x 右，y 上，z 后） */
  local(o, x, y, z) { const b = this.h, c = Math.cos(b.yaw), s = S(b.yaw); return o.set(b.pos.x + c * x + s * z, y, b.pos.z - s * x + c * z); }
  set(act) { const [a, b] = this.K.ACT[act]; this.act = act; this.T = this.len = a + R() * b; this.side = R() < 0.5 ? -1 : 1; this.hit = 0; this.face = act === 'flap' || act === 'reach' || act === 'dry' ? this.at?.fwd ?? this.K.fwd : act === 'rest' || act === 'doze' || act === 'look' ? this.out + rr(-0.35, 0.5) : this.face; }
  /** 找一处够深、够宽、没有东西挡着的水面 */
  water() {
    const g = this.g, b = this.h; for (const sd of this.K.sides?.() || [1, 1, -1]) { const d = 13 + Math.max(0, b.speed) * (this.K.ahead || 3.2) + R() * 4, q = this.local(C, sd * rr(3.4, 5), 0, -d), ok = (x, z) => height(x, z) < -1 && Math.abs(x - cx(z)) < hw(z) - 2; if (!ok(q.x, q.z) || !ok(q.x, q.z - 5) || hw(q.z) < 6.5) continue;
      let hit = false; for (const c of g.stream.near()) for (const [x, z, r] of c.taken || []) if (Math.hypot(x - q.x, z - q.z) < r + 3.5 || Math.hypot(x - (q.x + b.pos.x) / 2, z - (q.z + b.pos.z) / 2) < r + 2.5) { hit = true; break; } if (!hit) return q.clone(); } return null;
  }
  flyTo(mode, T) { this.mode = mode; this.u = 0; this.T = T; this.from = this.pos.clone(); this.was = this.pos.clone(); }
  /** 回船：先在原处起个弧，慢慢并进船的步子里，从右边兜过来落下 */
  home(from) { const b = this.h; if (from) this.pos.copy(from); const d = this.pos.distanceTo(this.seat(A)); this.flyTo('home', clamp(d / 3.4, 4.4, 8.5)); const r = this.pos.clone().sub(b.pos), c = Math.cos(b.yaw), s = S(b.yaw); this.r0 = V3(c * r.x - s * r.z, this.pos.y, s * r.x + c * r.z); this.h0 = this.yaw; }

  update(dt, t, c) {
    const g = this.g, b = g.boat; if (g.mode !== 'play' && this.mode === 'none') return;
    if (this.mode === 'none' && !this.afloat) { if (!this.beasts.need(this.K.key)) return; this.rig = this.beasts.take(this.K.key); this.sit(); this.fish = rr(14, 40); this.set(R() < 0.5 ? 'rest' : 'look'); this.touchable(); }
    if (this.mode === 'none') { if (!this.beasts.need(this.K.key) || g.cave.on || (this.wait -= dt) > 0) return; this.rig = this.beasts.take(this.K.key); this.p.set(this.K.P.fly); this.pos.copy(this.local(A, 15, 8.5, -46)); this.yaw = b.yaw + Math.PI; this.home(); this.T = 8.5; this.on = 0; this.touchable(); }
    dt = Math.min(dt, 0.05); const near = clamp(1.1 - this.pos.distanceTo(b.pos) / 40, 0.1, 1); this.near = near; this.pan = clamp((this.pos.x - b.pos.x) / 20, -0.8, 0.8); this.T -= this.mode === 'perch' || this.mode === 'swim' ? dt : 0; this.extra = null; this.w.s = 7;
    if (this.afloat && g.cave.on && this.mode !== 'perch') { /* 船进洞时它还在外头：等船出来再飞回来 */ this.mode = 'away'; this.wait = 2.5; this.rig.mesh.visible = false; }
    if (this.mode === 'away') { if (!g.cave.on && (this.wait -= dt) < 0) { this.p.set(this.K.P.fly); this.v.fill(0); this.pos.copy(this.local(A, 15, 8.5, -46)); this.yaw = b.yaw + Math.PI; this.home(); this.T = 8.5; } else return; }
    this['do_' + this.mode](dt, t, c); this.move(dt, t, c);
  }
  /* ——— 歇在船头 ——— */
  do_perch(dt, t, c) {
    const g = this.g, b = this.h, wet = c.rain > 0.2 || c.snow > 0.45, dark = c.night > 0.72, st = this.act, age = this.len - this.T; let want = { look: 'calm', shake: 'tall', scratch: 'calm' }[st] || st; this.on = damp(this.on, 1, 5, dt); this.fish -= dt;
    if (this.poke) { this.poke = 0; this.n++; if (this.n % 3 === 0) this.fish = 0; this.set(st === 'doze' ? 'gape' : this.K.poke[this.n % 3]); this.seen(6); return; }
    if (this.fish < 0 && st !== 'flap' && st !== 'dry' && st !== 'eat') { const q = !wet && !dark && !g.cave.on && g.mode === 'play' && b.speed < 5.5 && b.speed > -0.5 && !g.mo?.at && !g.cave.near(g.s) ? this.water() : null; if (q) { this.to = q; this.mode = 'ready'; this.T = 1.5; this.u = 0; this.fish = 0; return; } this.fish = 6; }
    if (this.stray?.(dt, st)) return;
    if (this.T < 0) { let k = this.K.NEXT[st][R() * this.K.NEXT[st].length | 0]; if (dark || wet) k = st === 'doze' ? 'look' : R() < 0.75 ? 'doze' : 'rest'; if (wet && st === 'look' && R() < 0.4) k = 'shake'; if (this.soaked && !wet && st === 'shake') { this.soaked = 0; k = 'dry'; } if (g.cave.on && (k === 'flap' || k === 'dry')) k = 'look'; if (b.guests?.umbrella?.u > 0.1 && (k === 'flap' || k === 'reach' || k === 'dry')) k = 'rest'; this.set(k); return; }
    /* 转身：两只脚轮着挪 */ const d = angDiff(this.yaw, this.face), mv = smooth(0.05, 0.25, Math.abs(d)); this.yaw += clamp(d * 2.4, -1.1, 1.1) * dt; this.tw = (this.tw || 0) + dt * 7; const x = this.extra = new Float64Array(NP); if (mv > 0) { const a = S(this.tw); x[N.ll] += 0.34 * mv * Math.max(0, a); x[N.sl] -= 0.6 * mv * Math.max(0, a); x[N.lr] += 0.34 * mv * Math.max(0, -a); x[N.sr] -= 0.6 * mv * Math.max(0, -a); x[N.br] += 0.05 * a * mv; }
    const inn = smooth(0, 0.5, age) * smooth(0, 0.4, this.T); this.w.s = { flap: 6, doze: 2.6, rest: 3.2, toss: 5, gape: 4.6, shake: 7 }[st] || 4.2;
    if (st === 'look') { this.lt = (this.lt ?? 1) - dt; if (this.lt < 0) { this.lt = rr(0.9, 3); this.lk = R() < 0.25 ? 0 : rr(-1.3, 1.3); this.lp = rr(-0.15, 0.3); this.up = R() < 0.35; } want = this.up ? 'tall' : 'calm'; if (this.watch != null && Math.abs(this.watch) < 2.2) { this.lk = clamp(this.watch, -1.5, 1.5); this.up = true; } x[N.ny] += this.lk || 0; x[N.hp] += this.lp || 0; x[N.hr] += 0.12 * S(t * 0.6); }
    else if (st === 'rest') { x[N.ny] += 0.25 * S(t * 0.23); x[N.hp] += 0.05 * S(t * 0.5); } else if (st === 'doze') { const s = this.side; x[N.ny] += s < 0 ? -5.5 : 0; x[N.hp] += 0.02 * S(t * 0.9); }
    else if (st === 'chest') { const a = S(t * 11) * (S(t * 1.7) > -0.3 ? 1 : 0.1) * inn; x[N.hp] += 0.09 * a + 0.16 * S(t * 0.9); x[N.n3] += 0.05 * a; x[N.jaw] += 0.06 * Math.max(0, a); x[N.ny] += 0.45 * S(t * 0.7) * inn; }
    else if (st === 'side') { const a = S(t * 12) * (S(t * 1.9) > -0.35 ? 1 : 0.1) * inn, s = this.side; if (s < 0) x[N.ny] -= 4.0; x[N.hp] += 0.1 * a + 0.2 * S(t * 0.8); x[N.hr] += s * 0.35; x[N.n2] += 0.05 * a; x[N.jaw] += 0.05 * Math.max(0, a); x[N.br] -= s * 0.05; }
    else if (st === 'toss') { x[N.hp] += 0.05 * S(t * 3) * inn; x[N.pw] += 0.3 * S(t * 9) * inn; } else if (st === 'gape') { const k = smooth(0.5, 1.0, age) * smooth(0, 0.7, this.T); x[N.jaw] -= 0.7 * (1 - k); x[N.pw] -= 0.9 * (1 - k); x[N.ph] -= 0.9 * (1 - k); x[N.ny] += 0.08 * S(t * 2); }
    else if (st === 'flap') { const go = smooth(0.7, 1.0, age) * smooth(0.5, 1.0, this.T); if (this.T < 0.75) want = 'tall'; if (age < 0.35) want = 'calm'; this.f += dt * 13.5 * go; this.amp = 0.62 * go; x[N.y] += 0.02 * go * S(this.f + 2); x[N.hr] += 0.03 * S(this.f); if (go > 0.5 && this.hit++ === 0) g.audio.wings(5, 0.1, this.pan); }
    else if (st === 'reach') { /* 一侧的翅和腿一起往后伸展 */ const s = this.side, k = smooth(0.3, 1.3, age) * smooth(0, 1.0, this.T); x[s < 0 ? N.wl : N.wr] += 0.82 * k; x[N.we] -= 0.42 * k; x[N.br] += s * 0.12 * k; x[s < 0 ? N.ll : N.lr] -= 0.95 * k; x[s < 0 ? N.sl : N.sr] -= 0.35 * k; x[N.tl] += 0.3 * k; }
    else if (st === 'shake') { const k = smooth(0.15, 0.35, age) * smooth(0, 0.6, this.T), a = S(t * 34); x[N.hr] += 0.55 * a * k; x[N.ny] += 0.22 * S(t * 34 + 1) * k; x[N.br] += 0.07 * S(t * 34 - 1.3) * k; x[N.pw] += 0.9 * S(t * 34 + 0.8) * k; x[N.ph] += 0.5 * k; x[N.tl] += 0.5 * S(t * 30) * k; if (k > 0.5 && !this.hit) { this.hit = 1; g.audio.wings(2, 0.06, this.pan); } }
    else if (st === 'scratch') { /* 抬一只脚挠挠下巴 */ const k = smooth(0.2, 0.7, age) * smooth(0, 0.6, this.T), s = this.side, a = S(t * 30) * k; x[s < 0 ? N.ll : N.lr] += 1.55 * k + 0.1 * a; x[s < 0 ? N.sl : N.sr] += 0.5 * k + 0.22 * a; x[N.br] += s * 0.1 * k; x[N.n1] -= 0.5 * k; x[N.n3] -= 0.45 * k; x[N.hp] -= 0.5 * k; x[N.ny] += s * 0.55 * k; x[N.hr] -= s * 0.3 * k + 0.06 * a; }
    else want = this.more(st, x, t, dt, age, inn) || want;
    if (c.night < 0.3 && c.snow < 0.05 && !wet && st !== 'doze') x[N.pw] += 0.16 * S(t * 27) * smooth(0.55, 0.9, S(t * 0.21 + 1)); /* 天热，喉囊微微颤着散热 */
    x[N.tl] += 0.4 * S(t * 24) * smooth(0.93, 0.99, S(t * 0.37 + 2)); if (wet) x[N.hp] -= 0.06; this.want = this.K.P[want]; this.seat(this.pos);
  }
  /* ——— 看准了，蹲一蹲，张翅跳下去 ——— */
  do_ready(dt, t) { this.u += dt; this.on = 1; this.yaw += angDiff(this.yaw, this.at?.fwd ?? this.K.fwd) * (1 - Math.exp(-4 * dt)); this.want = this.u < 0.8 ? this.K.P.tall : this.K.P.ready; this.w.s = 8; this.extra = new Float64Array(NP); if (this.u < 0.8) { this.extra[N.hp] -= 0.25; this.extra[N.ny] -= 0.3 * Math.sign(this.to.x - this.pos.x) * smooth(0, 0.3, this.u); } this.seat(this.pos); if (this.u > 1.25) this.go(); }
  go() { { const g = this.g, q = this.water(); if (q) this.to = q; this.yaw += this.h.yaw; this.flyTo('down', clamp(this.pos.distanceTo(this.to) / 5.4, 2.3, 4.2)); this.vb = this.h.speed; this.g.audio.wings(4, 0.13, this.pan); this.h.nudge(-0.35); this.seen(6); } }
  do_down(dt) {
    this.u += dt / this.T; const u = Math.min(1, this.u), b = this.h, f = b.fwd, a = this.from, d = this.to, y1 = 0.05; this.on = 0; A.copy(a).addScaledVector(f, 2.6 + this.vb); A.y = a.y + 0.75; B.set(d.x, y1 + 0.55, d.z).addScaledVector(f, -5.2); D.set(d.x, y1, d.z); bez(this.pos, a, A, B, D, u);
    this.f += dt * (u < 0.34 ? 13 : 4) ; this.amp = u < 0.34 ? 0.75 : 0.06 + 0.5 * smooth(0.86, 1, u); this.want = u > 0.8 ? this.K.P.flare : this.K.P.fly; this.w.s = u > 0.8 ? 7 : 6; this.head(dt, 5);
    if (u >= 1) { this.mode = 'ski'; this.sp = 5.2; this.u = 0; this.sk = 0; const g = this.g; g.plunge(this.pos.x, this.pos.z, { m: 0.8, h: 0.5, flat: 0.9, v: this.near, pan: this.pan, yaw: this.yaw }); }
  }
  /* 两脚在前，蹬着水面滑一段 */
  do_ski(dt) { this.u += dt; this.sp *= Math.exp(-2.5 * dt); this.step(dt); this.want = this.u < 0.55 ? this.K.P.flare : this.K.P.swim; this.w.s = 5; this.f += dt * 8; this.amp = 0.3 * smooth(0.9, 0.2, this.u); this.pos.y = lerp(0.05, -0.02, smooth(0, 0.7, this.u)); if ((this.sk -= dt) < 0 && this.sp > 1) { this.sk = 0.09; const g = this.g, x = this.pos.x - S(this.yaw) * 0.35, z = this.pos.z - Math.cos(this.yaw) * 0.35; g.water.drop(x, z, 0.3, 0.1 * this.sp); g.burst(V3(x, 0.05, z), 3, { c: '#dcebf5', sp: 0.5 * this.sp, g: -7.5, s: 0.07, life: 0.4, a: 0.5 }); } if (this.u > 1.5) { this.mode = 'swim'; this.T = rr(2, 3.5); this.sc = 0; this.scoops = R() < 0.45 ? 2 : 1; this.got = false; } }
  step(dt) { this.pos.x -= S(this.yaw) * this.sp * dt; this.pos.z -= Math.cos(this.yaw) * this.sp * dt; }
  /** 浮着慢慢划：避开船，不往岸上撞 */
  paddle(dt, t) {
    const g = this.g, b = g.boat, x = this.extra = new Float64Array(NP), dx = this.pos.x - b.pos.x, dz = this.pos.z - b.pos.z, c = Math.cos(b.yaw), s = S(b.yaw), lx = c * dx - s * dz, lz = s * dx + c * dz; this.want = this.K.P.swim; this.w.s = 4.4; this.sp = damp(this.sp, this.sc > 0 ? 0.12 : 0.55, 2, dt); this.pos.y = -0.02 + 0.014 * S(t * 1.5) + 0.006 * S(t * 2.7);
    let to = this.h.yaw + 0.25 * S(t * 0.5); if (Math.abs(lx) < 2.6 && lz < 6 && lz > -9) { to = b.yaw - (Math.sign(lx) || 1) * 1.1; this.sp = Math.max(this.sp, 0.95); } if (height(this.pos.x - S(this.yaw) * 2, this.pos.z - Math.cos(this.yaw) * 2) > -0.9) to = Math.atan2(-(cx(this.pos.z) - this.pos.x), 1); this.yaw += clamp(angDiff(this.yaw, to) * 1.5, -0.8, 0.8) * dt; this.step(dt);
    const pd = S(t * 5) * clamp(this.sp * 1.4); x[N.ll] += 0.45 * pd - 0.3; x[N.lr] -= 0.45 * pd + 0.3; if ((this.sk = (this.sk || 0) - dt) < 0) { this.sk = 0.55; g.water.drop(this.pos.x + S(this.yaw) * 0.4, this.pos.z + Math.cos(this.yaw) * 0.4, 0.3, 0.1 + 0.1 * this.sp); }
  }
  /* ——— 浮着：埋头一兜，压着喉囊沥水，仰头咽下 ——— */
  do_swim(dt, t) {
    this.paddle(dt, t); const g = this.g, x = this.extra;
    if (this.sc > 0) { const u0 = this.sc, u = this.sc += dt / 5.6, at = k => [this.pos.x - S(this.yaw) * k, this.pos.z - Math.cos(this.yaw) * k];
      if (u < 0.1) { this.want = this.K.P.tall; x[N.hp] -= 0.35; } else if (u < 0.3) { this.want = this.K.P.dip; this.w.s = 9; this.pos.y -= 0.03; } else if (u < 0.66) { this.want = this.K.P.drain; const k = smooth(0.34, 0.64, u); x[N.pw] -= 1.0 * k; x[N.ph] -= 1.7 * k; x[N.hr] += 0.05 * S(t * 13) * (1 - k); if (this.got) x[N.pw] += 0.35 * S(t * 19) * smooth(0.45, 0.6, u); } else if (u < 0.9 && this.got) { this.want = this.K.P.gulp; this.w.s = 6; x[N.hp] += 0.12 * S(t * 11); x[N.ph] -= 0.9 * smooth(0.74, 0.86, u); x[N.n2] += 0.05 * S(t * 11 + 1); } else x[N.hr] += 0.3 * S(t * 24) * smooth(0.9, 0.93, u) * smooth(1, 0.96, u);
      if (u0 < 0.17 && u >= 0.17) { const [px, pz] = at(0.95); g.plunge(px, pz, { m: 0.4, h: 0.3, flat: 0.5, v: this.near, pan: this.pan }); } if (u > 0.33 && u < 0.62 && (this.dr = (this.dr || 0) - dt) < 0) { this.dr = rr(0.07, 0.2); const [px, pz] = at(0.62 + R() * 0.25); g.water.drop(px, pz, 0.14, 0.12); g.spark(V3(px, 0.4, pz), { v: V3(0, -0.3, 0), g: -7.5, s: 0.05, life: 0.3, a: 0.6, c: '#e0eef6' }); }
      if (u >= 1) { this.sc = 0; this.scoops--; this.T = this.scoops > 0 ? rr(1.5, 3) : rr(1.2, 2.4); } }
    else if (this.T < 0) { if (this.scoops > 0) { this.sc = 0.001; this.got = this.scoops === 1; } else { this.mode = 'run'; this.u = 0; this.sk = 0; this.g.audio.wings(6, 0.16 * this.near, this.pan); } }
  }
  /* ——— 两脚一齐蹬水，扇着大翅跑起来 ——— */
  do_run(dt) { const g = this.g, b = this.h; this.u += dt; const u = this.u; this.sp = damp(this.sp, 6.4, 1.7, dt); this.yaw += clamp(angDiff(this.yaw, b.yaw - 0.12) * 1.6, -0.7, 0.7) * dt; this.step(dt); this.want = this.K.P.run; this.w.s = 7; this.f += dt * 15; this.amp = 0.85 * smooth(0, 0.3, u); this.pos.y = lerp(-0.02, 0.42, smooth(0.25, 1.9, u)) + 0.03 * Math.abs(S(u * 9)); const x = this.extra = new Float64Array(NP), k = S(u * 18); for (const q of ['ll', 'lr']) x[N[q]] += 0.55 * k - 0.35; for (const q of ['sl', 'sr']) x[N[q]] -= 0.3 + 0.3 * k; if ((this.sk -= dt) < 0 && u < 1.8) { this.sk = 0.35; g.plunge(this.pos.x + S(this.yaw) * 0.2, this.pos.z + Math.cos(this.yaw) * 0.2, { m: 0.22, h: 0.35, flat: 0.8, v: 0.8 * this.near, pan: this.pan }); } if (u > 1.95) this.home(); }
  do_home(dt) {
    const g = this.g, b = this.h; this.u += dt / this.T; const u = Math.min(1, this.u), T = this.T, sp = 3.6 * T / 3; A.set(this.from.x - S(this.h0) * sp, this.from.y + 1.2, this.from.z - Math.cos(this.h0) * sp); /* 原处那条弧 */
    const k = smooth(0, 0.62, u), s = this.seat(D), r0 = this.r0; const sd = this.sd || 1; B.set(sd * (Math.max(sd * r0.x * 0.4, 0) + 5.5), Math.max(r0.y * 0.6, 3.4), Math.min(-4, r0.z * 0.35)); this.local(B, B.x, B.y, B.z); this.local(C, sd * 3.4, s.y + 0.75, (this.at?.seat.z ?? -3.25) - 0.45); const m = this._m ??= V3(), e = smooth(0, 1, u) * 0.35 + u * 0.65; this.local(m, r0.x, r0.y, r0.z); m.lerpVectors(this.from, m, k); A.lerp(B, k * 0.6); bez(this.pos, m, A, B, C, Math.min(1, e / 0.8)); const q = smooth(0.66, 1, u); this.pos.lerp(s, q * q * (3 - 2 * q)); this.pos.y += 0.1 * S(q * Math.PI); this.on = Math.max(smooth(0.9, 1, u), this.was1 ? 1 - u * 9 : 0);
    const fl = u > 0.76; this.want = fl ? this.K.P.flare : this.K.P.fly; this.w.s = fl ? 6 : 5; const beat = u < 0.3 || fl || (this.K.beat > 1.5 ? S(u * 24) > -0.8 : S(u * 24) > -0.1); this.ba = damp(this.ba ?? 1, beat ? 1 : 0, 4, dt); this.f += dt * (fl ? 15 : 10) * this.K.beat; this.amp = (fl ? 0.7 : 0.62) * this.ba + 0.04; this.head(dt, 4 * smooth(0.97, 0.84, u)); if (fl && !this.told) { this.told = 1; g.audio.wings(4, 0.14, this.pan); this.seen(7); }
    if (u >= 1) { this.told = this.was1 = 0; this.mode = 'perch'; this.on = 1; this.yaw = angDiff(0, this.yaw - b.yaw); b.nudge(0.55); g.audio.any('tap', 5, { v: 0.1, rate: 0.7, pan: this.pan }); this.set('look'); this.up = true; this.len = this.T = 1.6; this.face = this.out; this.fish = rr(75, 130); this.after = 1; }
  }
  /** 头朝着飞的方向，转弯时侧过身子 */
  head(dt, k) { const w = this.was, dx = this.pos.x - w.x, dz = this.pos.z - w.z, d = Math.hypot(dx, dz), y0 = this.yaw; if (d > 1e-4) { const q = angDiff(this.yaw, Math.atan2(-dx, -dz)); this.yaw += q * (1 - Math.exp(-k * dt)); this.roll = damp(this.roll || 0, clamp(angDiff(y0, this.yaw) / dt * 0.55, -0.6, 0.6), 4, dt); this.pit = damp(this.pit || 0, clamp(Math.atan2(this.pos.y - w.y, d), -0.4, 0.5), 5, dt); } w.copy(this.pos); }

  /** 别的鸟自己的动作 */
  more() {}
  /** 嘴里的鱼怎么摆 */
  hold(r, o, t) { put3(r, 0.3 * S(t * 25), 0.2, 0.4 * S(t * 23)); }
  /** 嘴里的鱼露多少 */
  fishK() { return this.mode === 'swim' && this.got && this.sc > 0.64 && this.sc < 0.77 ? 1 - smooth(0.72, 0.77, this.sc) : 0; }
  move(dt, t) {
    const { rig, p, v, o } = this, T = this.want, w = this.w.s, { r, k } = rig, put = (a, x, y = 0, z = 0) => { a[0] = x; a[1] = y; a[2] = z; }, fly = AIR.has(this.mode); for (let n = Math.ceil(dt * 90), h = dt / n; n > 0; n--) for (let i = 0; i < NP; i++) { v[i] += ((T[i] - p[i]) * w * w - 2 * w * v[i]) * h; p[i] += v[i] * h; } o.set(p); const X = this.ex ??= new Float64Array(NP), e = this.extra; for (let i = 0; i < NP; i++) { X[i] += ((e ? e[i] : 0) - X[i]) * (1 - Math.exp(-(i === N.ny || i === N.hp ? 9 : 26) * dt)); o[i] += X[i]; }
    if (!fly && this.act !== 'flap') this.amp = damp(this.amp || 0, 0, 6, dt); const f = S(this.f), am = this.amp || 0, br = S(t * 1.7), up = Math.max(0, Math.cos(this.f)), bp = o[N.bp], sit = this.mode === 'perch' || this.mode === 'ready';
    put(r[0], bp + 0.008 * br - 0.05 * am * f * (fly ? 1 : 0.4), 0, o[N.br]); const ny = o[N.ny], calm = this.act === 'look' && sit ? 1 : 0; put(r[1], o[N.n1] + 0.012 * br, ny * 0.12, 0); put(r[2], o[N.n2] - 0.01 * br, ny * 0.3, 0); put(r[3], o[N.n3], ny * 0.33, 0); put(r[4], o[N.hp] + 0.012 * S(t * 1.1) * calm, ny * 0.25, o[N.hr]); put(r[5], -Math.max(0, o[N.jaw]), 0, 0);
    const pw = Math.max(0.25, 1 + o[N.pw]), ph = Math.max(0.4, 1 + o[N.ph]); put(k[16], pw, ph, 1 + 0.04 * (ph - 1)); put(r[16], 0);
    for (const s of [-1, 1]) { const q = clamp(s < 0 ? o[N.wl] : o[N.wr]), we = o[N.we]; wingPose(rig, s, q, we * q + am * f, (0.16 * we + o[N.wd] + am * (1.15 * S(this.f - 0.95) - f * 0.4)) * q, 0.55 * am * up, -0.12 * am * Math.cos(this.f)); }
    const op = clamp(Math.max(o[N.wl], o[N.wr])), h = op > 0.3 ? 0.001 : 1 - smooth(0.02, 0.3, op) * 0.35; put(k[17], h, h, h); for (const [b, l, s] of [[10, N.ll, N.sl], [12, N.lr, N.sr]]) { put(r[b], o[l] - bp * (fly ? 0.5 : 1)); put(r[b + 1], o[s]); } put(r[14], o[N.tx] - 0.1 * bp + -0.25 * (this.mode === 'home' ? smooth(0.7, 0.85, this.u) : 0), o[N.tl], 0); const fk = Math.max(0.001, this.fishK()); put(k[15], fk, fk, fk); this.hold(r[15], rig.o[15], t); rig.solve();
    const m = rig.mesh, pos = this.pos, on = this.on; m.position.copy(pos); m.position.y += o[N.y] * this.K.size + (fly ? -0.05 * am * f : 0); const yw = sit ? this.h.yaw + this.yaw : this.yaw; E.set(fly ? (this.pit || 0) * (1 - on) * (this.mode === 'home' ? 1 - 0.7 * smooth(0.7, 0.86, this.u) : 1) : 0, yw, fly ? (this.roll || 0) * (1 - on) : 0); Q1.setFromEuler(E); if (on > 0) { E.set(0, yw - this.h.yaw, 0); this.h.tilt.getWorldQuaternion(Q2).multiply(Q3.setFromEuler(E)); Q1.slerp(Q2, on); } m.quaternion.copy(Q1); m.visible = !this.hid;
    if (this.after && sit && this.T < 0.3) { this.after = 0; this.set(this.carry ? 'eat' : 'shake'); } if (!fly) { this.roll = this.pit = 0; }
  }
}

/** 沿河的木桩台上各歇一只；船来了就扭头看，靠得太近便下水去 */
export class Pelicans {
  constructor(g, beasts) { this.g = g; this.beasts = beasts; this.m = new Map(); }
  reset() { for (const b of this.m.values()) b.leave(); this.m.clear(); }
  update(dt, t, c) {
    const g = this.g, P = g.boat.pos, near = new Set(); if (g.cave.on) return;
    for (const ch of g.stream.near()) for (const q of ch.perch || []) { near.add(q); const d = Math.hypot(q.pos.x - P.x, q.pos.z - P.z); let b = this.m.get(q); if (!b) { if (d > 105 || q.pos.z > P.z + 10) continue; this.m.set(q, b = new Pelican(g, this.beasts, q)); } if (b.rig && b.mode === 'perch' && d < 6.5 && b.fish > 1) b.fish = 0; b.watch = d < 26 ? angDiff(q.yaw + b.yaw, Math.atan2(-(P.x - q.pos.x), -(P.z - q.pos.z))) : null; b.update(dt, t, c); if (b.rig) { b.rig.mesh.layers.set(d < 34 ? 0 : 1); } }
    for (const [q, b] of this.m) if (!near.has(q) || q.pos.z > P.z + 45) { if (b.mode === 'perch' || b.mode === 'none' || !near.has(q)) { b.leave(); this.m.delete(q); } else b.update(dt, t, c); }
  }
}
