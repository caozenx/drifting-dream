import * as THREE from 'three';
import { GeoBuilder, V3, C, mat, prim, stick, clamp, smooth, R } from '../core/util.js';
import { cx, hw, height, terrain } from '../world/river.js';
import { Floats } from '../world/things.js';

/* 一段水面最多两只、彼此隔开；离这么近开始响，再远这么多才停 */
const CAP = 2, GAP = 46, NEAR = 15, FAR = 18.5;
/** 半躺在水上的一截竹筒：两道竹节，木塞封口，红绳缠三道、打个活结，绳头拖在水上 */
function tubeGeo() {
  const b = new GeoBuilder(), T = mat(0, 0.075, 0, 0, 0, -1.47), at = (...v) => T.clone().multiply(mat(...v)), cy = (y, r, h, c, o) => b.add(prim.cyl(20), at(0, y, 0, 0, 0, 0, r, h, r), C(c), { stroke: 0.25, snow: 0.3, ...o });
  cy(-0.16, 0.112, 0.34, '#a3ae4a', { emis: 0.1 }); cy(0.17, 0.109, 0.32, '#b0b452', { emis: 0.1 }); // 筒身，中间一节略错开一点色
  for (const [y, r] of [[-0.335, 0.119], [0.008, 0.118], [0.325, 0.114]]) { cy(y, r, 0.02, '#7e8a44'); cy(y + 0.014, r - 0.004, 0.012, '#d2cc94'); } // 竹节：一道棱、一圈白霜
  cy(-0.352, 0.1, 0.02, '#d8cc98'); cy(0.342, 0.1, 0.02, '#e0d4a4'); cy(0.372, 0.078, 0.07, '#8a6238'); cy(0.41, 0.084, 0.016, '#9c7244'); // 竹底、切口、木塞
  const red = { stroke: 0.1, snow: 0, emis: 0.26 }, ring = (y, r, tz = 0) => b.add(new THREE.TorusGeometry(r, 0.0085, 5, 20), at(0, y, 0, Math.PI / 2, tz, 0), C('#b8342a'), red);
  ring(0.13, 0.114, 0.05); ring(0.156, 0.114, -0.04); ring(0.184, 0.114, 0.03); ring(0.374, 0.083);
  const P = [0.157, 0.19], rope = L => { for (let i = 1; i < L.length; i++) stick(b, V3(...L[i - 1]), V3(...L[i]), 0.0078, 0.0068, C('#b8342a'), red); }; // 结在上面
  b.add(prim.sphere(8, 6), mat(...P, 0, 0, 0, 0, 0.02, 0.016, 0.022), C('#b82c24'), red);
  for (const s of [-1, 1]) { rope([[...P, 0], [P[0] + 0.03, P[1] + 0.05, s * 0.05], [P[0] + 0.02, P[1] + 0.035, s * 0.1], [P[0] - 0.01, P[1] - 0.005, s * 0.085], [...P, 0]]); }
  rope([[...P, 0], [0.19, 0.17, 0.08], [0.21, 0.09, 0.13], [0.24, 0.035, 0.18], [0.31, 0.025, 0.22], [0.37, 0.025, 0.2]]); rope([[...P, 0], [0.13, 0.17, 0.085], [0.11, 0.08, 0.135], [0.08, 0.03, 0.19], [0.03, 0.025, 0.23]]);
  return b.build();
}

/** 竹筒：把弹过的一段封好放进河里，别处的人会捞到。只有声音 */
export class Bottles {
  constructor(g) {
    this.g = g; this.f = new Floats(4, tubeGeo()); g.scene.add(this.f.mesh); this.n = []; this.stock = null; this.next = 100; this.fetchT = 25; this.on = /^https?:$/.test(location.protocol); this.notes = []; g.save.bot ??= []; g.save.heard ??= [];
  }
  reset() { for (const b of this.f.b) if (b.it) b.it.dead = true; this.f.b = []; this.g.touch.sweep(); this.next = Math.max(this.next, 40); }
  /* —— 记下正在弹的 —— */
  note(d) { const t = performance.now(), N = this.n; if (N.length && t - N.at(-1)[2] > 9000) N.length = 0; N.push([d, N.length ? Math.round(clamp(t - N.at(-1)[2], 0, 1800)) : 0, t]); while (N.length > 48 || N.reduce((a, q) => a + q[1], 0) > 58000) { N.shift(); N[0][1] = 0; } }
  get ready() { return this.on && !this.off && this.n.length >= 4 && !this.busy; }
  async send() {
    if (!this.ready) return false; this.busy = true; const g = this.g, n = this.n.map(q => [q[0], q[1]]);
    const r = await g.post.ask('bottle', { n }); if (!r.ok) { this.busy = false; g.ui.rough(r.s === 429); return false; } this.n.length = 0; if (r.d.i) g.save.bot.push([r.d.i, Date.now()]); if (g.save.bot.length > 60) g.save.bot.shift(); g.persist();
    this.busy = false; const b = g.boat, f = b.fwd, sd = R() < 0.5 ? -1 : 1, x = b.pos.x + f.x * 2 - f.z * 2.4 * sd, z = b.pos.z + f.z * 2 + f.x * 2.4 * sd; this.f.add(x, z, { s: 1.25, gl: 1.4, gone: 26, vx: -f.z * 1.1 * sd, vz: f.x * 1.1 * sd + f.z * b.speed * 0.8, sp: 0.6 }); g.water.drop(x, z, 1, 0.7); g.audio.drop(0.3, sd * 0.3, 0, 0.2); g.audio.any('tap', 5, { v: 0.12, rate: 1.7, pan: sd * 0.3 }); return true;
  }
  /* —— 捞别人的 —— */
  async fetch() { const r = await this.g.post.ask('bottle'), H = new Set(this.g.save.heard), ok = q => typeof q?.i === 'string' && Array.isArray(q.n) && q.n.length >= 4 && q.n.length <= 48 && q.n.every(k => Array.isArray(k) && Number.isInteger(k[0]) && (k[0] >= -5 && k[0] <= 30 || k[0] >= 100 && k[0] < 160) && k[1] >= 0 && k[1] <= 4000), Q = r.ok && Array.isArray(r.d.b) ? r.d.b.filter(ok) : []; this.stock = [...Q.filter(q => !H.has(q.i)), ...Q.filter(q => H.has(q.i))]; this.off = !r.ok && this.stock0 === undefined; this.stock0 = 1; }
  get full() { const z = this.g.boat.pos.z - 52, M = this.f.b.filter(b => b.msg && !b.dead); return M.length >= CAP || M.some(b => Math.abs(b.z - z) < GAP); }
  spawn() { const q = this.stock.shift(), g = this.g, b = g.boat.pos; let z = b.z - 52, x = 0; for (let i = 0; i < 12; i++) { x = cx(z) + (R() - 0.5) * hw(z) * 0.8; if (height(x, z) < -0.8 && Math.abs(x - b.x) > 1.5) break; } const p = this.f.add(x, z, { s: 1.25, sp: 0.12, g: 1.1, msg: q }); if (!p) return; p.it = g.touch.add({ kind: 'bottle', o: p, x, y: 0.3, z, r: 0.95, pri: 6, on: (_, own) => { if (own) this.open(p); } }); }
  /** 唱出一个音：筒身随音一晃，泛一点光，荡开一圈水纹，浮起一粒微光 */
  ring(p, d, k) {
    const g = this.g; p.gl = Math.max(p.gl, 0.35 + 0.95 * k); p.rk = Math.min(1, (p.rk || 0) * 0.5 + 0.45 + 0.5 * k); g.water.drop(p.x, p.z, 0.35 + 0.35 * k, 0.2 + 0.2 * k);
    if (k > 0.25) g.spark(V3(p.x + (R() - 0.5) * 0.4, 0.4, p.z), { c: '#ffe2a8', s: 0.16 + 0.14 * k, a: 0.25 + 0.45 * k, life: 3.4, g: 0.15, drag: 0.5, v: V3((R() - 0.5) * 0.7, 0.7 + (d < 100 ? d : (d - 100) / 2.4) * 0.05, (R() - 0.5) * 0.7) });
  }
  /** 不用打开：船靠近了，筒里的曲子自己轻轻响起来，越近越清楚；只响最近的一只 */
  hum(dt) {
    const g = this.g, b = g.boat.pos, D = q => Math.hypot(q.x - b.x, q.z - b.z), ok = g.mode === 'play' && !this.p && !g.ui.qinOn && !g.ui.zenOn;
    let p = this.h; if (p && (!ok || p.dead || !p.msg || p.sing || D(p) > FAR)) p = null; if (ok) for (const q of this.f.b) if (q.msg && !q.sing && !q.dead && D(q) < (p ? D(p) - 3 : NEAR)) p = q;
    if (p !== this.h) { this.h = p; this.hi = 0; this.ht = 0.35; } if (!p || (this.ht -= dt) > 0) return;
    const N = p.msg.n, k = clamp(1 - (D(p) - 3.5) / (FAR - 3.5), 0, 1), [d] = N[this.hi]; g.audio.inst('zheng', g.audio.deg(d), { v: 0.035 + 0.15 * k * k, pan: clamp((p.x - b.x) / 14, -0.6, 0.6) }); this.ring(p, d, 0.55 * k);
    this.ht = ++this.hi < N.length ? N[this.hi][1] / 1000 : (this.hi = 0, 4.5);
  }
  /** 捞起来：一声轻响，那个人弹的那一段从头响亮地放一遍，原来的快慢 */
  open(p) {
    const g = this.g, a = g.audio; if (p.sing || !p.msg) return; p.sing = 1; const H = g.save.heard; H.push(p.msg.i); if (H.length > 200) H.shift(); g.persist(); g.post.ask('pick', { i: p.msg.i }); const T = (a.ctx?.currentTime || 0) + 0.9; let t = 0; a.any('tap', 5, { v: 0.16, rate: 1.9 }); a.chime(a.deg(9), 0.08, 0); a.setDuck(0.5, 1.2); p.gl = 1.4; p.hold = 1;
    this.notes = p.msg.n.map(([d, ms]) => { t += ms / 1000; const pan = clamp((p.x - g.boat.pos.x) / 14, -0.6, 0.6); a.inst('zheng', a.deg(d), { t: T + t, v: 0.48, pan }); return { t: 0.9 + t, d }; }); this.p = p; this.pt = 0; this.last = 0.9 + t + 2.5;
  }
  update(dt, t) {
    const g = this.g, play = g.mode === 'play'; if (this.on) { if (this.stock === null && (this.fetchT -= dt) < 0) { this.stock = []; this.fetch(); } if (play && !g.mo.at && g.boat.speed > 0.5) this.next -= dt; if (play && this.next < 0) { if (this.stock?.length && !this.full) { this.spawn(); this.next = 90 + R() * 90; } else this.next = 20; if (!this.stock?.length && this.stock) { this.stock = null; this.fetchT = 60; } } }
    if (this.p) { const p = this.p; this.pt += dt; p.gl = Math.max(p.gl, 0.5); for (const n of this.notes) if (!n.f && this.pt >= n.t) { n.f = 1; this.ring(p, n.d, 1); g.pulse(p.x, p.z, { sp: 5, k: 0.12, d: 4 }); } /* 唱着的时候，随船走一程 */ p.vz += ((g.boat.pos.z - 5 - p.z) * 0.5 - p.vz) * Math.min(1, dt); p.vx += ((g.boat.pos.x + (p.x > g.boat.pos.x ? 3.6 : -3.6) - p.x) * 0.3 - p.vx) * Math.min(1, dt); if (this.pt > this.last) { this.p = null; g.audio.setDuck(1, 3); if (p.msg.y) g.let.offer(p.msg); p.msg = null; p.gone = 30; } }
    this.hum(dt); if (!this.f.b.length) { if (this.f.mesh.visible) { this.f.update(dt, t, g.boat, terrain); this.f.mesh.visible = false; } return; } this.f.mesh.visible = true;
    for (const b of this.f.b) { if (b.gone && (b.gone -= dt) < 0) b.dead = true; if (b.msg && !b.sing && b !== this.h) { b.wk = (b.wk ?? 2) - dt; const d = Math.hypot(b.x - g.boat.pos.x, b.z - g.boat.pos.z); /* 近处才透一点光，像呼吸一样慢慢亮、慢慢暗；远了竹筒都看不清，不发光，免得水上凭空一闪 */ b.gl = Math.max(b.gl, 0.42 * smooth(24, 12, d) * Math.pow(0.5 + 0.5 * Math.sin(t * 1.1 + b.ph), 2)); if (b.wk < 0) { b.wk = 3.5 + R() * 3; if (d < 26 && play) g.audio.chime(g.audio.deg(10), 0.035 * (1 - d / 26), clamp((b.x - g.boat.pos.x) / 14, -0.7, 0.7)); } } if (b.z > g.boat.pos.z + 50 && b.it) b.it.dead = true; }
    const n0 = this.f.b.length; this.f.update(dt, t, g.boat, terrain); if (this.f.b.length !== n0) g.touch.sweep();
  }
}

