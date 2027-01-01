import { V3, clamp, lerp, smooth, damp, angDiff, R, rr } from '../core/util.js';
import { LEG, SIZE } from '../world/cormorant.js';
import { height } from '../world/river.js';
import { Pelican, N, NP, pose } from './pelican.js';

/**
 * 船头那只鸬鹚。歇着时直挺挺地站着，理毛、打盹、抖翅、张开翅膀慢慢扇着晾；
 * 隔一阵从船头一头扎下去，水面只剩一串气泡，过一会儿在前头冒出来，横叼着鱼：
 * 有时浮在水上一抛一仰吞了，有时叼回船头来吃。羽毛不防水，回来总要抖一抖、晾一晾。
 * 飞、落、转身、挠痒这些和鹈鹕共用一套。
 */
const S = Math.sin;
const CALM = { bp: 0.92, n1: -0.2, n2: -0.8, n3: 0.24, hp: -0.18, tx: -0.42 }, TALL = { bp: 1.02, n1: -0.72, n2: -0.42, n3: 0.05, hp: 0.16, tx: -0.5 }, WET = { ll: -1.35, lr: -1.35, sl: -0.3, sr: -0.3 };
const P = {
  calm: pose(CALM), tall: pose(TALL), rest: pose({ bp: 0.84, n1: -0.1, n2: 0.28, n3: -0.95, hp: -0.02, tx: -0.36, y: -0.01 }),
  doze: pose({ bp: 0.78, n1: -0.12, n2: 0.42, n3: -0.8, hp: -0.4, ny: 2.7, tx: -0.32, y: -0.014 }),
  chest: pose({ bp: 0.94, n1: -0.55, n2: -0.1, n3: -1.2, hp: -1.05, ny: 0.2, tx: -0.42 }), side: pose({ bp: 0.9, n1: -0.3, n2: 0.1, n3: -0.95, hp: -0.7, ny: 1.95, tx: -0.4 }), rump: pose({ bp: 0.72, n1: -0.1, n2: 0.35, n3: -0.5, hp: -1.0, ny: 2.75, tx: -0.1 }),
  toss: pose({ bp: 1.02, n1: -0.6, n2: -0.3, n3: 0.15, hp: 0.62, jaw: 0.1, tx: -0.5 }), gape: pose({ ...CALM, hp: 0.22, jaw: 0.75, ph: 0.5, pw: 0.3 }),
  dry: pose({ bp: 0.98, n1: -0.72, n2: -0.36, n3: -0.08, hp: 0.22, tx: -0.46, wl: 1, wr: 1, we: 0.16, wd: -0.3 }), flap: pose({ ...TALL, bp: 1.1, wl: 1, wr: 1, we: 0.22 }), reach: pose({ ...CALM, bp: 0.66, n1: -0.55, tx: -0.2 }),
  ready: pose({ bp: 0.2, n1: -0.85, n2: -0.5, n3: -0.1, hp: 0.9, y: -0.035, ll: 0.5, lr: 0.5, sl: -0.9, sr: -0.9, tx: 0.05, wl: 0.25, wr: 0.25, we: 0.2 }),
  fly: pose({ bp: 0.06, n1: -0.62, n2: -0.72, n3: 0.16, hp: 1.1, wl: 1, wr: 1, we: 0.08, ...WET, tx: 0 }), flare: pose({ bp: 0.95, n1: -0.9, n2: -0.6, n3: 0.2, hp: 0.35, wl: 1, wr: 1, we: 0.5, ll: 0.6, lr: 0.6, sl: 0.1, sr: 0.1, tx: -0.5 }),
  dive: pose({ bp: 0, n1: -0.8, n2: -0.85, n3: -0.05, hp: 1.5, ...WET, tx: 0 }), swim: pose({ bp: 0.05, n1: -0.05, n2: -0.06, n3: -0.1, hp: 0.32, tx: -0.06 }), peer: pose({ bp: 0.0, n1: -0.75, n2: -0.55, n3: -0.75, hp: 0.1, tx: 0 }),
  gulp: pose({ bp: 0.1, n1: 0.05, n2: 0.1, n3: 0.12, hp: 0.85, jaw: 0.1, tx: -0.05 }), run: pose({ bp: 0.34, n1: -0.7, n2: -0.6, n3: 0.1, hp: 0.85, wl: 1, wr: 1, we: 0.28, tx: 0 }),
};
/* 歇着时的动作：[多久, 更久一点] 和下一步爱做什么 */
const ACT = { look: [4, 6], rest: [8, 11], doze: [14, 18], chest: [5, 4], side: [6, 5], rump: [4, 3], toss: [2.2, 0.6], gape: [3.2, 2], dry: [13, 12], flap: [2.6, 0.5], reach: [3.6, 1], shake: [1.5, 0.3], scratch: [2.4, 0.8], eat: [4.6, 0.3] };
const NEXT = { look: ['rest', 'chest', 'side', 'dry', 'gape', 'reach', 'rest', 'rump', 'flap'], rest: ['look', 'look', 'doze', 'chest', 'scratch'], doze: ['gape', 'look', 'reach'], chest: ['side', 'rump', 'shake'], side: ['rump', 'chest', 'look'], rump: ['side', 'shake', 'dry'], toss: ['look', 'rest'], gape: ['look', 'rest'], dry: ['shake', 'chest', 'side'], flap: ['shake', 'look'], reach: ['look', 'rest', 'flap'], shake: ['look', 'rest', 'chest'], scratch: ['shake', 'look'], eat: ['shake'] };

/* 船上能站的地方：船头横板、挑灯笼的竿头、篷顶的长竹、船尾左舷。out 是平时朝哪，fwd 是张翅时朝哪，sd 是只能从哪边飞过去（-1 左 1 右） */
const h = LEG * SIZE, SPOT = {
  bow: { seat: V3(0.27, 0.916 + h, -3.25), out: () => -1.2, fwd: -0.12 }, lamp: { seat: V3(0, 2.272 + h, -4.03), out: sd => -1.57 * sd },
  roof: { seat: V3(0.325, 1.628 + h, 0.98), out: () => -1.57, sd: 1 }, stern: { seat: V3(-0.445, 1.014 + h, 3.65), out: () => 1.5, sd: -1 },
};

export class Cormorant extends Pelican {
  static K = { key: 'shag', P, ACT, NEXT, seat: V3(0.27, 0.916 + LEG * SIZE, -3.25), out: -1.2, fwd: -0.12, size: SIZE, beat: 1.9, ahead: 5.6, sides: () => R() < 0.4 ? [-1, 1] : [1, -1], poke: ['gape', 'dry', 'flap'] };
  sit() { this.sd = 1; this.move2('bow'); super.sit(); this.carry = this.hid = 0; this.held = 0; }

  /** 换到 k 处去站 */
  move2(k) { const q = SPOT[k], o = q.out(this.sd); this.spot = k; this.at = { seat: q.seat, fwd: q.fwd ?? o }; this.out = o; this.stay = k === 'bow' ? rr(45, 90) : rr(25, 50); }
  /** 下一处：多半还是船头，偶尔灯笼上、篷上、船尾；打伞、下雪、要进洞时只回船头 */
  pick(not) { const g = this.g, K = ['bow', 'bow', 'lamp', 'roof', 'roof', 'stern', 'stern'].filter(k => k !== not && (!SPOT[k].sd || SPOT[k].sd === this.sd)); return this.calm && !g.cave.on && !g.cave.near(g.s) ? K[R() * K.length | 0] : 'bow'; }
  home(from) { if (this.mode === 'run') { const b = this.h, c = Math.cos(b.yaw), s = S(b.yaw); this.sd = c * (this.pos.x - b.pos.x) - s * (this.pos.z - b.pos.z) < 0 ? -1 : 1; this.move2(this.pick()); } else if (this.mode !== 'perch') { this.sd = 1; this.move2('bow'); } super.home(from); }
  /** 站久了挪个地方：船头和灯笼之间一跳就到，远的绕出去飞一圈 */
  stray(dt, st) {
    const g = this.g, k = this.spot, cave = k === 'lamp' && g.cave.near(g.s); this.stay -= dt; if (!cave && (this.stay > 0 || (st !== 'look' && st !== 'rest') || this.carry || g.mode !== 'play' || g.cave.on || this.dark)) return false;
    this.sd = Math.sign(-this.yaw) || 1; const to = cave ? 'bow' : this.pick(k); if (to === k) { this.stay = 20; return false; } const hop = k !== 'roof' && k !== 'stern' && (to === 'bow' || to === 'lamp'); this.move2(to); this.yaw += this.h.yaw; this.seen(5); g.audio.wings(hop ? 2 : 4, 0.1, this.pan);
    if (hop) this.flyTo('hopto', 1.05); else { this.was1 = 1; this.home(); } return true;
  }
  do_hopto(dt) { this.u += dt / this.T; const u = Math.min(1, this.u), e = smooth(0.12, 1, u), q = this.seat(V3()); this.pos.lerpVectors(this.from.addScaledVector(this.h.fwd, this.h.speed * dt), q, e); this.pos.y += 0.34 * S(e * Math.PI); this.on = 1; this.want = u < 0.14 ? P.ready : P.flare; this.w.s = 9; this.f += dt * 20; this.amp = 0.6 * smooth(0.05, 0.2, u); const y = this.h.yaw + this.out; this.yaw += angDiff(this.yaw, y) * (1 - Math.exp(-6 * dt)); if (u >= 1) { this.mode = 'perch'; this.yaw = angDiff(this.h.yaw, this.yaw); this.set('look'); this.face = this.out; this.h.nudge(0.12); } }
  update(dt, t, c) { this.calm = c.rain < 0.12 && c.snow < 0.3; this.dark = c.night > 0.8; super.update(dt, t, c); }

  more(st, x, t, dt, age, inn) {
    if (st === 'dry') { /* 翅膀慢慢地扇，隔一会儿急急抖几下 */ const k = smooth(0.5, 1.6, age) * smooth(0, 0.9, this.T), q = smooth(0.8, 0.97, S(t * 0.9 + 1)); if (age < 0.3 || this.T < 0.6) return 'tall'; x[N.we] += k * (0.05 * S(t * 2.1) + 0.11 * q * S(t * 15)); x[N.wd] += k * (0.07 * S(t * 2.1 - 0.7) + 0.16 * q * S(t * 15 - 0.9)); x[N.ny] += 0.75 * S(t * 0.33) * (S(t * 0.21) > -0.4 ? 1 : 0.2) * k; x[N.hp] += 0.1 * S(t * 0.5); x[N.br] += 0.025 * S(t * 0.8); this.w.s = 3.6; return; }
    if (st === 'rump') { const a = S(t * 12) * (S(t * 1.6) > -0.3 ? 1 : 0.1) * inn; if (this.side < 0) x[N.ny] -= 5.5; x[N.hp] += 0.1 * a + 0.15 * S(t * 0.8); x[N.tl] += 0.3 * this.side; x[N.jaw] += 0.07 * Math.max(0, a); return; }
    if (st === 'eat') { const u = age / this.len; this.swallow(x, t, u, 0.14, 'tall'); this.w.s = 6; return this.pz; }
  }
  /** 横叼着 → 一甩顺过来 → 仰头，从头吞下去，颈上鼓一鼓 */
  swallow(x, t, u, u0, idle) {
    const a = smooth(u0, u0 + 0.05, u) * smooth(u0 + 0.2, u0 + 0.16, u), g = smooth(u0 + 0.22, u0 + 0.3, u); this.held = u < u0 + 0.3 ? 1 : 1 - smooth(u0 + 0.34, u0 + 0.52, u); this.turned = smooth(u0 + 0.14, u0 + 0.24, u); this.in = smooth(u0 + 0.3, u0 + 0.5, u); this.pz = idle;
    x[N.hr] += 0.5 * a * S(t * 20); x[N.ny] += 0.25 * a * S(t * 20 + 1); if (u > u0 + 0.12 && u < u0 + 0.24) { x[N.hp] += 0.7 * S((u - u0 - 0.12) / 0.12 * Math.PI); x[N.jaw] += 0.3; }
    if (u > u0 + 0.22 && u < u0 + 0.62) { this.pz = idle === 'swim' ? 'gulp' : 'toss'; x[N.jaw] += 0.24 * g * this.held; x[N.ph] += 0.8 * smooth(u0 + 0.3, u0 + 0.42, u) * smooth(u0 + 0.62, u0 + 0.5, u); x[N.n2] += 0.06 * S(t * 12) * g; x[N.hp] += 0.1 * S(t * 12) * g; } if (u > u0 + 0.52) this.carry = 0;
  }
  fishK() { return this.carry ? clamp(this.held ?? 1) : 0; }
  hold(r, o, t) { const q = this.turned || 0, e = this.in || 0, w = (1 - q) * (this.mode === 'swim' || this.mode === 'perch' ? 0.25 : 0.06); r[0] = w * S(t * 22); r[1] = 0.15 + q * 1.42; r[2] = w * S(t * 19 + 1); o[0] = 0; o[1] = 0.004 * q; o[2] = q * -0.05 + e * 0.1; }
  take() { this.carry = this.held = 1; this.turned = this.in = 0; }

  /* ——— 从船头一头扎下去 ——— */
  go() {
    const g = this.g, b = this.h, q = this.water(); if (!q) { this.mode = 'perch'; this.set('look'); this.fish = 8; return; } this.goal = q; const at = SPOT[this.spot], far = this.spot === 'roof' || this.spot === 'stern', sd = at.sd || Math.sign(q.x - this.pos.x) || 1; this.tries = R() < 0.35 ? 2 : 1; this.to = this.local(V3(), sd * rr(2.5, 3), -0.12, at.seat.z - (far ? 1.1 : 2.35) - b.speed * 0.8); this.yaw += b.yaw; this.leap(0.72, 0.5); b.nudge(-0.16); this.seen(6); g.audio.wings(1, 0.07, this.pan);
  }
  leap(T, h) { this.flyTo('dive', T); this.hop = h; this.pit = this.roll = 0; }
  do_dive(dt) {
    const a = this.from, d = this.to, y0 = this.pos.y; this.u += dt / this.T; const u = Math.min(1, this.u); this.on = smooth(0.25, 0, u) * (a.y > 0.4 ? 1 : 0); this.pos.lerpVectors(a, d, u); this.pos.y += this.hop * 4 * u * (1 - u); this.yaw += angDiff(this.yaw, Math.atan2(-(d.x - a.x), -(d.z - a.z))) * (1 - Math.exp(-9 * dt)); const v = Math.hypot(d.x - a.x, d.z - a.z) / this.T; this.pit = damp(this.pit, clamp(Math.atan2((this.pos.y - y0) / dt, v) * 1.15, -1.25, 0.6), 14, dt); this.roll = 0;
    this.want = P.dive; this.w.s = 13; this.amp = 0; if (u >= 1) { this.g.plunge(d.x, d.z, { m: a.y > 0.4 ? 0.34 : 0.2, h: a.y > 0.4 ? 0.7 : 0.25, flat: 0.25, v: this.near, pan: this.pan }); this.mode = 'under'; this.u = 0; const q = this.goal, l = Math.hypot(q.x - d.x, q.z - d.z); this.sp = 2.6; this.T = clamp(l / 4, 2.8, 5); this.bub = 0.25; }
  }
  /* ——— 水下：只看得见一串气泡往前去 ——— */
  do_under(dt) {
    const g = this.g, q = this.goal; this.u += dt; this.hid = this.pos.y < -0.55 ? 1 : 0; this.pos.y = damp(this.pos.y, -0.9, 5, dt); this.pit = damp(this.pit, 0, 3, dt); const v = clamp(Math.hypot(q.x - this.pos.x, q.z - this.pos.z) / Math.max(0.4, this.T - this.u), 0.4, 5.5); this.sp = damp(this.sp, v, 3, dt); this.yaw += clamp(angDiff(this.yaw, Math.atan2(-(q.x - this.pos.x), -(q.z - this.pos.z))) * 3, -2.5, 2.5) * dt; this.step(dt); this.want = P.dive; this.on = 0; this.extra = new Float64Array(NP);
    if ((this.bub -= dt) < 0) { this.bub = rr(0.16, 0.42); g.water.drop(this.pos.x + rr(-0.12, 0.12), this.pos.z + rr(-0.12, 0.12), 0.16, 0.1); }
    if (this.u > this.T) { this.mode = 'up'; this.u = 0; this.pos.y = -0.5; this.pit = 0.55; this.hid = 0; if (--this.tries < 1) this.take(); g.plunge(this.pos.x, this.pos.z, { m: 0.14, h: 0.12, flat: 0.5, v: this.near, pan: this.pan }); }
  }
  do_up(dt) { this.u += dt / 0.7; const u = Math.min(1, this.u); this.sp = damp(this.sp, 0.5, 3, dt); this.step(dt); this.pos.y = lerp(-0.5, -0.02, smooth(0, 0.8, u)); this.pit = lerp(0.55, 0, smooth(0.2, 1, u)); this.want = P.swim; this.w.s = 8; if (u >= 1) { this.mode = 'swim'; this.sc = 0.001; this.bring = this.carry && R() < 0.45; this.len = this.carry ? 4.6 : 2.4; } }
  do_swim(dt, t) {
    this.paddle(dt, t); const x = this.extra, u = this.sc += dt / this.len; this.w.s = 6; this.pos.y -= 0.022; x[N.hp] += 0.03 * S(t * 2.3);
    if (!this.carry && this.tries > 0) { /* 空着嘴：埋下脸看看水里，再扎一次 */ x[N.hr] += 0.4 * S(t * 24) * smooth(0.02, 0.06, u) * smooth(0.22, 0.16, u); if (u > 0.4 && u < 0.85) { this.want = P.peer; x[N.ny] += 0.5 * S(t * 2.4); } if (u >= 1) { const q = this.water(); if (!q) { this.tries = 0; return; } this.goal = q; this.to = V3(this.pos.x - S(this.yaw) * 0.75, -0.14, this.pos.z - Math.cos(this.yaw) * 0.75); this.leap(0.46, 0.17); } return; }
    if (this.bring) { x[N.hr] += 0.35 * S(t * 21) * smooth(0.04, 0.1, u) * smooth(0.26, 0.2, u); if (u > 0.5) this.lift(); return; }
    if (u < 0.8) { this.swallow(x, t, u, 0.1, 'swim'); this.want = P[this.pz]; } else if (u < 0.92) { /* 涮涮嘴 */ this.want = P.peer; x[N.hr] += 0.3 * S(t * 18); } else x[N.hr] += 0.4 * S(t * 24); if (u >= 1.15) this.lift();
  }
  lift() { if (height(this.pos.x, this.pos.z) > -0.5) return; this.mode = 'run'; this.u = 0; this.sk = 0; this.soaked = 1; this.g.audio.wings(6, 0.12 * this.near, this.pan); }
}
