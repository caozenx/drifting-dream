import * as THREE from 'three';
import { V3, C, clamp, lerp, damp, smooth, angDiff, prim, mat, stick, GeoBuilder, R, rr } from '../core/util.js';
import { person } from '../world/critters.js';
import { beast } from '../world/beasts.js';
import { cormorantPose } from './beasts.js';
import { paper } from '../world/shore.js';
import { cx, hw, height } from '../world/river.js';

const box = (b, x, y, z, w, h, d, c) => b.add(prim.box(), mat(x, y, z, 0, 0, 0, w, h, d), C(c), { stroke: 0.7 });
const O = { stroke: 0.15, snow: 0 };
let _raft, _pole;
/** 竹筏：八根青黄的竹，筏头微翘；筏上一只鱼篓，筏头挑着一盏灯 */
export const raftGeo = () => _raft ??= (() => { const w = new GeoBuilder(); for (let i = 0; i < 8; i++) { const f = t => V3((i - 3.5) * 0.19, 0.06 + 0.5 * Math.pow(Math.max(0, -t), 3), t * 2.9); for (let j = 0; j < 8; j++) stick(w, f(-1 + j / 4), f(-0.75 + j / 4), 0.095, 0.095, C(i % 2 ? '#a89a5c' : '#978a50'), { n: 6, stroke: 0.6 }); }
  for (const q of [-1.6, 0, 1.6]) box(w, 0, 0.17, q, 1.6, 0.05, 0.1, '#6a5836'); w.add(prim.taper(10, 1.3), mat(-0.42, 0.38, 1.45, 0, 0, 0, 0.24, 0.4, 0.24), C('#a8824c'), { stroke: 0.9 }); stick(w, V3(0.5, 0.1, -1.9), V3(0.5, 1.7, -2.0), 0.03, 0.025, C('#6a4e34'), { n: 5 }); paper(w, 0.5, 1.45, -2.1, 1.2, '#ffb050'); /* 一只小竹凳 */ w.add(prim.cyl(12), mat(0.05, 0.525, 1.02, 0, 0, 0, 0.18, 0.05, 0.18), C('#b09a58'), { stroke: 0.7, snow: 0 }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; stick(w, V3(0.05 + Math.cos(a) * 0.15, 0.15, 1.02 + Math.sin(a) * 0.15), V3(0.05 + Math.cos(a) * 0.12, 0.51, 1.02 + Math.sin(a) * 0.12), 0.02, 0.018, C('#96854a'), { n: 5, snow: 0 }); } return w.build(); })();
const poleGeo = () => _pole ??= (() => { const b = new GeoBuilder(); for (let i = 0; i < 7; i++) { stick(b, V3(0, -2.3 + i * 0.62, 0), V3(0, -1.68 + i * 0.62, 0), 0.024 - i * 0.0012, 0.023 - i * 0.0012, C(i % 2 ? '#a8985a' : '#b4a468'), { n: 6, stroke: 0.4, snow: 0 }); b.add(prim.sphere(7, 4), mat(0, -1.68 + i * 0.62, 0, 0, 0, 0, 0.029, 0.012, 0.029), C('#8a7a44'), O); } return b.build(); })();
const MAN = { robe: '#5c6a54', hat: 'straw', old: true }, up = () => person({ ...MAN, hold: 'grip' }), down = () => person({ ...MAN, pose: 'sit' });
export const fisherKin = [raftGeo, poleGeo, up, down];

const SLOT = [[-0.42, -1.35, 1.2], [0.42, -0.75, -1.1], [-0.45, -0.25, 1.7], [0.45, 0.35, -1.6]], HALF = 0.17;
/**
 * 渔舟唱晚：芦苇边一只竹筏。白天渔翁坐着歇，鸬鹚晾翅；日头偏西便撑起竹篙，
 * 鸬鹚一只只跳下水，扎下去，叼一尾鱼上来，跳回筏上。入夜人也坐下了，只剩一点渔火。
 */
export class Fisher {
  constructor(g, M) { this.g = g; this.M = M; this.on = false; this.song = 0; }
  build() {
    const mk = (geo, p, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, this.M); m.position.set(x, y, z); p.add(m); return m; }, m = this.m = new THREE.Group(); m.rotation.order = 'YXZ'; mk(raftGeo(), m); this.man = mk(down(), m, 0.05, HALF, 0.95); this.man.rotation.order = 'YXZ'; this.pole = mk(poleGeo(), m);
    this.b = SLOT.map(([x, z, r], i) => { const q = new THREE.Group(); q.rotation.order = 'YXZ'; q.scale.setScalar(1.1); m.add(q); const o = { q, i, x, z, r, st: 'sit', t: rr(1, 9), dry: 0, wantDry: 0, p: V3(), yaw: 0 }; o.rig = beast('cormorant').wire(); o.rig.mesh.scale.setScalar(1); o.rig.mesh.visible = true; q.add(o.rig.mesh); o.look = 0; o.f = { visible: false, scale: { setScalar() {} } }; return o; });
    this.g.scene.add(m); this.lamp = V3();
  }
  reset() { if (this.on) this.hide(); }
  hide() { this.on = false; this.m.visible = false; for (const b of this.b) this.home(b); if (this.it) { this.it.dead = true; this.it = null; this.g.touch.sweep(); } }
  home(b) { if (b.q.parent !== this.m) { this.m.add(b.q); b.q.position.set(b.x, HALF, b.z); b.q.rotation.set(0, b.r, 0); } b.st = 'sit'; b.t = rr(2, 8); b.f.visible = false; b.dry = b.wantDry = 0; }
  /** 世界坐标里的筏上位置 */
  slot(b, o = V3()) { return o.set(b.x, HALF, b.z).applyMatrix4(this.m.matrixWorld); }
  /** 离船多近，水声就多响 */
  near(p) { const b = this.g.boat.pos, d = Math.hypot(p.x - b.x, p.z - b.z); return [clamp(1 - d / 46), clamp((p.x - b.x) / 16, -0.7, 0.7)]; }
  splash(p, k) { const g = this.g, [v, pan] = this.near(p); g.plunge(p.x, p.z, { m: 0.3 * k, h: 0.45 * k, flat: 0.22, v, pan }); /* 鸬鹚收着翅膀扎下去，水花又窄又小 */ if (v > 0) { if (false) g.burst(V3(p.x, 0.05, p.z), 7, { c: '#dcebf5', sp: 1.1, g: -7, s: 0.07, life: 0.6, a: 0.5 }); } }
  update(dt, t, s, c) {
    const g = this.g, bz = g.boat.pos.z; let ch = null; for (const k of g.stream.near()) if (k.fisher) ch = k.fisher; if (!ch || Math.abs(ch.z - bz) > 130) { if (this.on) this.hide(); return; }
    if (!this.m) { if (!g.wild.beasts.need('cormorant')) return; this.build(); } const m = this.m, h = g.env.hour, snow = c.snow > 0.4, storm = c.rain > 0.5, work = !snow && !storm && (h > 15.6 && h < 21 || h > 5.2 && h < 8.6), day = h > 6 && h < 18.4;
    if (!this.on) { this.on = true; m.visible = true; this.x = null; this.k = work ? 1 : 0; this.pt = 0; for (const b of this.b) this.home(b); this.song = rr(3, 7); this.it = g.touch.add({ kind: 'fisher', o: this.lamp, x: 0, y: 1, z: 0, r: 1.5, pri: 5, deg: 5, on: (_, own) => { if (own && g.time > (this.cd || 0)) { this.cd = g.time + 6; this.sing(); this.glow = 1; } } }); }
    this.k = clamp(this.k + (work ? dt : -dt) / 4); this.glow = (this.glow || 0) * Math.exp(-dt * 0.6);
    // 撑篙：四秒多一篙，筏子一送一送地走；船近了便往岸边靠
    const P = 4.6, w = (t % P) / P, push = smooth(0.12, 0.3, w) * smooth(0.62, 0.42, w) * this.k; this.pt += dt * (0.12 + 1.1 * push) * this.k; const oz = 7 * Math.sin(this.pt * 0.075), z = ch.z + oz, dz = Math.abs(z - bz), sh = smooth(14, 5, dz) * smooth(7, 3, Math.abs(ch.x - g.boat.pos.x)); let x = cx(z) - (0.36 + 0.14 * sh) * hw(z); this.x = this.x == null ? x : damp(this.x, x, 0.8, dt); const yaw = 0.62 + 0.24 * Math.sin(this.pt * 0.075 + 0.8);
    m.position.set(this.x, 0.03 + Math.sin(t * 0.9) * 0.025, z); m.rotation.set(0.012 * Math.sin(t * 0.8) + push * 0.012, yaw, Math.sin(t * 0.7) * 0.012); m.updateMatrixWorld(); ch.block.x = this.x; ch.block.z = z; this.lamp.set(0.5, 1.45, -2.1).applyMatrix4(m.matrixWorld); ch.lamp.x = this.lamp.x; ch.lamp.y = this.lamp.y; ch.lamp.z = this.lamp.z;
    // 渔翁：站着时整个身子跟着篙用力，坐下就看着水
    const stand = this.k > 0.5; if (this.stood !== stand) { this.stood = stand; this.man.geometry = stand ? up() : down(); } const lean = stand ? push : 0; this.man.position.set(stand ? 0.4 : 0.05, stand ? HALF : HALF - 0.3, stand ? 1.75 : 1.0); if (!stand) this.man.position.y = HALF; this.man.rotation.set(stand ? -0.05 - 0.17 * lean : -0.03 + 0.02 * Math.sin(t * 0.5), stand ? -0.25 - 0.12 * lean : 0.35 * Math.sin(t * 0.09), stand ? -0.05 * lean : 0);
    { const q = this.pole; if (stand) { /* 篙尖插在水底，手推着它往后走 */ const a = lerp(0.1, 0.5, smooth(0.1, 0.6, w)) * smooth(1, 0.72, w) + 0.1 * smooth(0.72, 1, w), lift = smooth(0.62, 0.78, w) * smooth(1, 0.88, w); this.man.updateMatrix(); const hand = V3(0.2, 1.12, -0.27).applyMatrix4(this.man.matrix); q.position.copy(hand); q.position.y += 0.35 * lift; q.rotation.set(-a * 0.9, 0, 0.25); if (w < 0.1 && this.lw > 0.9) { const tip = V3(1.0, 0, 1.8).applyMatrix4(m.matrixWorld); g.water.drop(tip.x, tip.z, 0.5, 0.3); const [v, pan] = this.near(tip); if (v > 0) g.audio.drop(0.07 * v, pan, 0, 0.3); } this.lw = w; } else { q.position.set(-0.68, 0.24, 0.2); q.rotation.set(Math.PI / 2 - 0.02, 0, 0); } }
    // 鸬鹚
    const busy = this.b.filter(b => b.st !== 'sit').length; for (const b of this.b) this.bird(b, dt, t, work, day && !storm, busy, m);
    // 日落时，河上飘来一段箫；点一下渔翁，他也会吹
    if (work && h > 16.5 && h < 20.6 && g.mode === 'play' && !g.ui.qinOn && dz < 52 && (this.song -= dt) < 0) { this.song = rr(48, 80); this.sing(); }
    if (c.night > 0.1) { const f = 0.92 + 0.08 * Math.sin(t * 6.1) * Math.sin(t * 2.3), l = this.lamp; g.aura.push([l.x, 0.06, l.z, 1.8, '#ff9a48', 0.16 * c.night * f], [l.x, l.y, l.z, 1.6 + 1.6 * this.glow, '#ffb060', c.night * f * (0.3 + 0.5 * this.glow)]); }
  }
  sing() { const a = this.g.audio; if (!a.on) return; const [, pan] = this.near(this.lamp), v = 0.03 + 0.055 * this.near(this.lamp)[0], T = a.ctx.currentTime + 0.2; let q = 0; const L = R() < 0.5 ? [[9, 1.6], [8, 0.8], [7, 1.6], [5, 0.8], [6, 1.2], [7, 0.6], [5, 2.6]] : [[7, 1.2], [9, 1.8], [8, 0.6], [7, 1.2], [6, 0.8], [5, 0.8], [4, 2.6]]; for (const [d, n] of L) { a.inst('xiao', a.deg(d), { t: T + q, v, atk: 0.2, dur: n + 0.5, pan }); q += n * 0.82; } }
  bird(b, dt, t, work, day, busy, m) {
    const q = b.q, g = this.g; b.t -= dt; b.dry = damp(b.dry, b.wantDry, 1.8, dt); const hand = b.dry, sit = b.st === 'sit', wet = b.st === 'swim' || b.st === 'back' || b.st === 'dive'; b.look = damp(b.look, 0.9 * Math.sin(t * 0.43 + b.i * 2.3) * (Math.sin(t * 0.17 + b.i) > -0.2 ? 1 : 0.2), 2.2, dt); b.dv = damp(b.dv || 0, b.st === 'dive' ? 1 : 0, 7, dt); b.sw = damp(b.sw || 0, wet ? 1 : 0, 5, dt); if (b.q.visible) cormorantPose(b.rig, t, b.i * 2.1, { dry: b.st === 'hop' || b.st === 'land' ? 0.85 * Math.max(0.2, Math.sin(t * 13)) : hand, look: b.look, dive: b.dv, swim: b.sw, fish: b.f.visible, gulp: sit && b.f.visible ? smooth(b.eat + 1.1, b.eat + 0.3, b.t) : 0 });
    if (b.st === 'sit') {
      q.position.set(b.x, HALF, b.z); const look = 0.5 * Math.sin(t * 0.33 + b.i * 2) + 0.35 * Math.sin(t * 0.9 + b.i * 5) * (Math.sin(t * 0.21 + b.i) > 0.3 ? 1 : 0); q.rotation.set(0.05 * Math.sin(t * 0.7 + b.i), b.r + look * (1 - 0.7 * hand), 0);
      if (b.f.visible && b.t < b.eat) { /* 一仰脖，进了鱼篓 */ b.f.visible = false; } if (b.f.visible) q.rotation.x = 0.28 * Math.sin(clamp((b.t0 - b.t) / 1.6) * Math.PI);
      if (b.t < 0) { b.wantDry = 0; if (work && busy < 2 && R() < 0.6) { b.st = 'hop'; b.d = 0; b.t = 0.75; b.wantDry = 0.7; const sd = Math.sign(b.x), a = V3(b.x + sd * rr(1.1, 1.7), 0, b.z - rr(0.1, 0.8)).applyMatrix4(m.matrixWorld); b.a = this.slot(b); b.e = a; b.e.y = -0.215; g.scene.add(q); q.position.copy(b.a); b.yaw = Math.atan2(b.a.x - a.x, b.a.z - a.z); } else if (day && R() < 0.55) { b.wantDry = 1; b.t = rr(7, 15); } else b.t = rr(4, 11); }
      return;
    }
    const fly = (y1, up) => { b.d = Math.min(1, b.d + dt / 0.75); q.position.lerpVectors(b.a, b.e, b.d); q.position.y = lerp(b.a.y, y1, b.d) + up * 4 * b.d * (1 - b.d); q.rotation.set(-0.3 * Math.cos(b.d * Math.PI), b.yaw, 0); return b.d >= 1; };
    if (b.st === 'hop') { if (fly(-0.215, 0.32)) { b.st = 'swim'; b.t = rr(0.8, 2); b.wantDry = 0; this.splash(b.e, 0.7); } }
    else if (b.st === 'swim') { q.position.x -= Math.sin(b.yaw) * 0.35 * dt; q.position.z -= Math.cos(b.yaw) * 0.35 * dt; q.position.y = -0.215 + 0.012 * Math.sin(t * 3 + b.i); q.rotation.set(0.02 * Math.sin(t * 2), b.yaw, 0); if (b.t < 0) { b.st = 'dive'; b.dl = rr(3.4, 5.6); b.t = b.dl; this.splash(q.position, 0.9); } }
    else if (b.st === 'dive') { /* 一弓身，头先下去；水上只留一圈圈细纹 */ const u = b.dl - b.t, k = smooth(0, 0.7, u); q.rotation.x = -1.5 * k; q.position.y = -0.215 - 0.85 * smooth(0.1, 0.9, u) + 0.16 * Math.sin(clamp(u / 0.5) * Math.PI); q.visible = u < 1.1; const nx = q.position.x - Math.sin(b.yaw) * 0.5 * dt, nz = q.position.z - Math.cos(b.yaw) * 0.5 * dt; if (height(nx, nz) < -0.7) { q.position.x = nx; q.position.z = nz; } if ((b.bub = (b.bub || 0.8) - dt) < 0 && u > 1) { b.bub = rr(0.5, 1); g.water.drop(q.position.x, q.position.z, 0.25, 0.14); }
      if (b.t < 0) { b.st = 'back'; q.visible = true; b.up = 0; b.f.visible = R() < 0.65; b.f.scale.setScalar(rr(0.75, 1.15)); b.t = 14; this.splash(q.position, 0.8); } }
    else if (b.st === 'back') { b.up += dt; const e = this.slot(b), dx = e.x - q.position.x, dz = e.z - q.position.z, d = Math.hypot(dx, dz), to = Math.atan2(-dx, -dz), er = angDiff(b.yaw, to); b.yaw += clamp(er * 2.2, -1.8, 1.8) * dt; const v = 0.55 * clamp(b.up - 0.3) * (1 - 0.6 * Math.min(1, Math.abs(er))); q.position.x -= Math.sin(b.yaw) * v * dt; q.position.z -= Math.cos(b.yaw) * v * dt; q.position.y = lerp(-0.6, -0.215, smooth(0, 0.35, b.up)) + 0.012 * Math.sin(t * 3); q.rotation.set(0.35 * smooth(0, 0.3, b.up) * smooth(1.4, 0.6, b.up), b.yaw, 0.05 * Math.sin(b.up * 22) * smooth(1.6, 0.5, b.up)); if (d < 1.05 || b.t < 0) { b.st = 'land'; b.d = 0; b.a = q.position.clone(); b.wantDry = 0.8; b.yaw = to; this.splash(q.position, 0.4); } if ((b.wk = (b.wk || 0) - dt) < 0) { b.wk = 0.8; g.water.drop(q.position.x, q.position.z, 0.22, 0.12); } }
    else if (b.st === 'land') { b.e = this.slot(b); if (fly(b.e.y, 0.26)) { const y = b.yaw - m.rotation.y; m.add(q); b.st = 'sit'; b.r = Math.atan2(Math.sin(y), Math.cos(y)); q.position.set(b.x, HALF, b.z); q.rotation.set(0, b.r, 0); b.t0 = b.t = rr(9, 15); b.eat = b.t - 1.7; b.wantDry = day ? 1 : 0; } }

  }
}
