import * as THREE from 'three';
import { C, V3, TAU, GeoBuilder, prim, mat, stick, clamp, damp, lerp, smooth } from '../core/util.js';
import { G, solidMaterial, variant } from '../core/glsl.js';
import { person, personBy, pandaBy, HIP } from './critters.js';

/**
 * 沿河的人，各有各的事，也各有各的时辰。
 * 身架只有几副，穿戴是另外加上去的：雨来了撑伞，腾不出手的披蓑戴笠；天黑了点灯；雪天裹上斗篷。
 * 手臂、步子、弯腰、转头都交给着色器，这里只算几个数，再把伞柄灯杆放到手里。
 * 该收工了就往岸里走，走着走着隐去；不会在眼前凭空来去。
 */
export const AIR = { rain: 0, flake: 0, cold: 0, night: 0, hour: 12, gust: 0, hurry: 1, boat: null, sound: null };
const plain = { stroke: 0, snow: 4 }, O = { snow: 4, stroke: 0.3 }, lathe = (P, n = 22, a = 0, l = TAU) => new THREE.LatheGeometry(P.map(p => new THREE.Vector2(...p)), n, a, l);
const _k = new Map(), once = (k, f) => { let g = _k.get(k); if (!g) { const b = new GeoBuilder(); f(b); _k.set(k, g = b.build()); } return g; };
const KIT = {
  pole: () => once('pole', b => stick(b, V3(0, -0.2, 0), V3(-0.02, 1.0, 0.02), 0.013, 0.011, C('#6a4a2c'), { n: 5, ...O })),
  /* 伞面单独一件，收拢时细细一束 */ shade: c => once('shade' + c, b => { b.add(lathe([[0.72, -0.34], [0.53, -0.2], [0.27, -0.07], [0, 0]], 24), mat(), C(c), { stroke: 0.1, snow: 2.5, shade: v => 0.84 + 0.24 * Math.abs(Math.sin(Math.atan2(v.z, v.x) * 12)) }); }),
  lamp: () => once('lamp', b => { stick(b, V3(0, 0, 0.1), V3(0.02, 0.1, -0.4), 0.012, 0.01, C('#6a4a2c'), { n: 5, ...O }); stick(b, V3(0.02, 0.1, -0.4), V3(0.02, -0.05, -0.4), 0.005, 0.005, C('#4a3420'), { n: 3, ...plain }); b.add(prim.sphere(10, 8), mat(0.02, -0.17, -0.4, 0, 0, 0, 0.1, 0.125, 0.1), C('#ffa650'), { emis: -1.7, ...plain }); }),
  rod: () => once('rod', b => { let a = V3(0, 0, 0.2); for (let i = 1; i <= 6; i++) { const f = i / 6, n = V3(0, 0.95 * f - 0.3 * f * f * f, -2.7 * f); stick(b, a, n, 0.015 * (1.15 - f), 0.015 * (1.02 - f), C('#8a7440'), { n: 4, ...plain }); a = n; } }),
  line: () => once('line', b => { stick(b, V3(0, 0, 0), V3(0, -1, 0), 0.0035, 0.0035, C('#e8e8e0'), { n: 3, ...plain }); b.add(prim.sphere(6, 5), mat(0, -1, 0, 0, 0, 0, 0.03, 0.045, 0.03), C('#d8452c'), plain); }),
  hat: () => once('hat', b => { b.add(lathe([[0.42, 0], [0.39, 0.015], [0.19, 0.14], [0.05, 0.24], [0, 0.26]]), mat(0, 0.3, 0), C('#c8a468'), { stroke: 0.5, snow: 2.6 }); }),
  cape: () => once('cape', b => { for (let l = 0; l < 3; l++) for (let i = 0; i < 20; i++) { const a = i / 20 * TAU + l * 0.5, y = 0.1 - l * 0.27, R = 0.16 + l * 0.075; stick(b, V3(Math.cos(a) * R, y, Math.sin(a) * R * 0.9), V3(Math.cos(a) * (R + 0.15), y - 0.42, Math.sin(a) * (R + 0.15) * 0.9), 0.03, 0.045, C(['#8a7040', '#a08448', '#786038'][(i * 7 + l) % 3]), { n: 3, stroke: 0.4, snow: 3.2 }); } }),
  cloak: c => once('cloak' + c, b => { b.add(lathe([[0.37, -0.86], [0.32, -0.5], [0.25, -0.12], [0.2, 0.02], [0.12, 0.1]], 22, Math.PI + 0.42, TAU - 0.84), mat(), C(c), { stroke: 0.15, snow: 2.9, sway: v => clamp(-v.y * 0.1, 0, 0.08) }); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; b.add(prim.sphere(6, 5), mat(Math.cos(a) * 0.125, 0.09, Math.sin(a) * 0.115, 0, 0, 0, 0.052), C('#f0e8da'), plain); } }),
  hood: c => once('hood' + c, b => { b.add(prim.sphere(12, 9), mat(0, 0.325, 0.012, 0, 0, 0, 0.122, 0.095, 0.125), C(c), plain); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.add(prim.sphere(5, 4), mat(Math.cos(a) * 0.112, 0.305, 0.01 + Math.sin(a) * 0.115, 0, 0, 0, 0.032), C('#f0e8da'), plain); } }),
  wood: () => once('wood', b => { for (let i = 0; i < 13; i++) { const a = i * 2.4, r = 0.035 * Math.sqrt(i); const x = Math.cos(a) * r, y = Math.sin(a) * r, L = 0.34 + (i * 7 % 5) * 0.03; stick(b, V3(x - L, -0.02 + y, 0.25 + y * 0.6), V3(x + L, 0.03 + y, 0.25 + y * 0.6 + 0.02), 0.03, 0.022, C(['#6e5238', '#7e6044', '#5c432e'][i % 3]), { n: 5, stroke: 0.7, snow: 2.8 }); } for (const q of [-0.2, 0.2]) b.add(new THREE.TorusGeometry(0.15, 0.012, 4, 14), mat(q, 0.02, 0.25, 0, Math.PI / 2, 0), C('#c0a468'), O); }),
  beads: () => once('beads', b => { for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; b.add(prim.sphere(6, 5), mat(Math.sin(a) * 0.105, -0.1 - Math.cos(a) * 0.17, -0.155 + 0.05 * Math.cos(a), 0, 0, 0, 0.02), C('#5a2c1c'), plain); } }),
  book: () => once('book', b => { for (const q of [-1, 1]) b.add(prim.box(), mat(q * 0.075, 0, 0, 0, 0, q * 0.25, 0.15, 0.012, 0.21), C('#efe6cc'), plain); b.add(prim.box(), mat(0, -0.012, 0, 0, 0, 0, 0.05, 0.012, 0.215), C('#3c5470'), plain); }),
  clap: () => once('clap', b => { b.add(prim.cyl(8), mat(0, 0.02, -0.05, 1.57, 0, 0, 0.045, 0.2, 0.045), C('#b08a44'), O); }),
  oar: () => once('foar', b => { stick(b, V3(0, 0.35, 0), V3(0, -1.5, 0), 0.022, 0.028, C('#8a6a40'), { n: 5, ...O }); b.add(prim.box(), mat(0, -1.75, 0, 0, 0, 0, 0.13, 0.6, 0.03), C('#8a6a40'), O); }),
  /* 洗衣的木盆，盆沿搭着一件 */ basin: () => once('basin', b => { b.add(prim.taper(14, 1.18), mat(0, 0.09, -0.6, 0, 0, 0, 0.2, 0.18, 0.2), C('#8a6238'), { stroke: 0.8, snow: 0 }); b.add(prim.cyl(14), mat(0, 0.15, -0.6, 0, 0, 0, 0.205, 0.01, 0.205), C('#9fb8c0'), plain); b.add(prim.sphere(9, 6), mat(0.04, 0.165, -0.58, 0, 0.5, 0, 0.12, 0.035, 0.09), C('#e4dcc8'), plain); b.add(prim.sphere(8, 5), mat(-0.17, 0.17, -0.66, 0, 0.4, 0.5, 0.09, 0.03, 0.08), C('#b8c8d0'), plain); }),
  /* 船上一块横板 */ plank: () => once('plank', b => { b.add(prim.box(), mat(0, 0.35, 0.02, 0, 0, 0, 0.84, 0.05, 0.3), C('#7a5638'), O); for (const s of [-1, 1]) b.add(prim.box(), mat(s * 0.3, 0.17, 0.02, 0, 0, 0, 0.05, 0.34, 0.24), C('#5e422c'), O); }),
  seed: () => once('pod', b => { stick(b, V3(0, -0.3, 0), V3(0, 0.1, 0), 0.01, 0.01, C('#5c7c3c'), { n: 4, ...plain }); b.add(prim.cone(10), mat(0, 0.16, 0, 0, 0, 0, 0.075, 0.13, 0.075), C('#e88aa4'), plain); }),
};
const SHADES = ['#c85a34', '#e8c078', '#3c6a7c', '#e8a0a0', '#b8c0a0'], CLOAKS = ['#8a3a30', '#3c4c68', '#6c5a3c', '#5c4664'];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

let MB, MI; const mats = () => { MB ??= variant(variant(variant(solidMaterial(), 'DR'), 'MAN'), 'SNOWY'); MI ??= variant(variant(solidMaterial(), 'DR'), 'SNOWY'); };
/** 一个人。o：robe sash hat old tall pose；wet：umb cape home roof；dark：lamp home stay；act 见下 */
export class Folk {
  constructor(parent, o) {
    mats(); this.o = o; const kid = o.tall < 0.8; this.pose = HIP[o.pose] ? o.pose : 'stand'; this.hp = HIP[this.pose] ?? 0.88; this.low = this.pose === 'squat' || this.pose === 'lotus' || this.pose === 'kneel'; this.set = !!o.hold || this.low; /* 手里的活是连着身架一起做的，胳膊不另动 */ this.sh = this.hp + 0.36; this.seed = o.seed ?? 0;
    this.m = new THREE.Mesh(person({ robe: o.robe, sash: o.sash, under: o.under, hat: o.hat === 'straw' || o.hat === 'red' ? 'none' : o.hat, old: o.old, tall: kid ? 0.7 : 1, pose: this.pose, hold: o.hold || (this.low ? undefined : 'free') }), MB); this.m.scale.setScalar(kid ? 0.74 : 1.04); this.m.rotation.order = 'YXZ'; parent.add(this.m);
    this.top = new THREE.Group(); this.top.position.y = this.hp; this.m.add(this.top); this.nk = new THREE.Group(); this.nk.position.set(0, this.sh - this.hp, this.pose === 'squat' ? -0.24 : 0); this.top.add(this.nk);
    this.R = new THREE.Group(); this.L = new THREE.Group(); this.m.add(this.R, this.L); this.it = {}; this.ph = this.seed * 2.39; this.w = this.ph; this.stride = 0; this.bow = 0; this.look = 0; this.ar = this.al = 0; this.er = this.el = 0.12; this.side = 0; this.fade = 1; this.shown = null; this.k = { umb: 0, cape: 0, cloak: 0, lamp: 0 };
    if (o.hat === 'straw') this.put('hat0', KIT.hat(), this.nk); if (o.hat === 'red') this.put('hat0', KIT.hood('#b83a2c'), this.nk); if (o.bits) for (const [k, at] of o.bits) this.put(k, KIT[k](), this[at]);
    this.hook(this.m, true);
  }
  put(k, g, to) { const m = new THREE.Mesh(g, MI); to.add(m); this.hook(m); this.it[k] = m; return m; }
  hook(m, body) {
    const S = this; m.onBeforeRender = (r, s, c, g, mt) => { const u = mt.uniforms; if (!u?.uOwn) return; u.uOwn.value = S.fade; if (body && mt.defines?.MAN) { u.uMan.value.set(S.w, S.stride, S.bow, S.look); u.uMan2.value.set(S.ar, S.al, Math.sin(G.uTime.value * 1.5 + S.ph), S.sh); u.uMan3.value.set(S.set ? 99 : S.er, S.el, S.hp, S.side); } mt.uniformsNeedUpdate = true; };
    m.onAfterRender = (r, s, c, g, mt) => { if (mt.uniforms?.uOwn && mt.uniforms.uOwn.value !== 1) { mt.uniforms.uOwn.value = 1; mt.uniformsNeedUpdate = true; } };
  }
  /** 手在哪里：与着色器里同一套弯法 */
  hand(s, out) {
    if (this.set) return out.position.set(s * 0.2, this.sh - 0.42, 0);
    const a = s > 0 ? this.ar : this.al, e = s > 0 ? this.er : this.el, rot = (y, z, q) => { const c = Math.cos(q), n = Math.sin(q); return [c * y + n * z, -n * y + c * z]; };
    let [y, z] = rot(-0.22, -0.06, -e); y += -0.22; z += 0.03; [y, z] = rot(y, z, -a); y += this.sh + 0.02 - this.hp; [y, z] = rot(y, z, this.bow); return out.position.set(s * ((this.pose === 'sit' || this.pose === 'kneel' ? 0.34 : 0.27) - 0.2 * clamp(e - 0.3, 0, 1.1)), this.hp + y, z);
  }
  /** 穿戴随天气时辰换；near 为假（远处、身后）时直接换好 */
  dress(dt, near) {
    const o = this.o, A = AIR, K = this.k, wet = A.rain > (K.umb > 0.5 ? 0.13 : 0.24) || A.flake > (K.umb > 0.5 ? 0.3 : 0.48), pour = A.rain > (K.cape > 0.5 ? 0.06 : 0.14), /* 毛毛雨不撑伞；撑开了，雨小下来也不急着收 */ go = (k, on, sec) => { K[k] = near ? clamp(K[k] + (on ? dt : -dt) / sec) : on ? 1 : 0; return K[k]; }, cap = o.wet === 'cape';
    const u = go('umb', wet && o.wet === 'umb', 1.5), c = go('cape', cap && (pour || o.snowman), 0.9), w = go('cloak', A.cold > 0.4 && c < 0.01 && o.hat !== 'monk', 0.9), l = go('lamp', A.night > (K.lamp > 0.5 ? 0.35 : 0.5) && o.dark === 'lamp', 0.8), I = this.it, sd = this.seed | 0;
    if (u > 0 && !I.pole) { this.put('pole', KIT.pole(), this.R); this.put('shade', KIT.shade(o.umb || SHADES[sd % 5]), this.R).position.set(-0.02, 1.0, 0.02); }
    if (I.pole) { I.pole.visible = I.shade.visible = u > 0.02; const q = smooth(0.45, 1, u); I.shade.scale.set(0.1 + 0.9 * q, 1.5 - 0.5 * q, 0.1 + 0.9 * q); this.R.rotation.set(0.12 - AIR.gust * 0.25, 0, 0.1); }
    if (c > 0 && !I.cape) { this.put('cape', KIT.cape(), this.nk); if (!I.hat0) this.put('hat1', KIT.hat(), this.nk); } if (I.cape) { I.cape.visible = c > 0.02; I.cape.scale.set(0.7 + 0.3 * c, c, 0.7 + 0.3 * c); if (I.hat1) { I.hat1.visible = c > 0.02; I.hat1.position.y = 0.25 * (1 - c); } }
    if (w > 0 && !I.cloak) { const q = CLOAKS[sd % 4]; this.put('cloak', KIT.cloak(q), this.nk); if (!I.hat0) this.put('hood', KIT.hood(q), this.nk); } if (I.cloak) { I.cloak.visible = w > 0.02; I.cloak.scale.set(1, 0.3 + 0.7 * w, 1); if (I.hood) I.hood.visible = w > 0.5; }
    if (l > 0 && !I.lamp) this.put('lamp', KIT.lamp(), this.L); if (I.lamp) { I.lamp.visible = l > 0.02; I.lamp.scale.setScalar(0.6 + 0.4 * l); this.L.rotation.set(0.1 * Math.sin(this.w) * this.stride + AIR.gust * 0.2, 0, 0.06 * Math.sin(G.uTime.value * 1.3 + this.ph)); }
    return { u, l, c };
  }
  /** 该不该在外头 */
  due() { const o = this.o, A = AIR, h = A.hour; if (o.hours && !o.hours.some(([a, b]) => a < b ? h >= a && h < b : h >= a || h < b)) return false; if (o.wet === 'home' && (A.rain > (this.shown === false ? 0.16 : 0.32) || A.flake > (this.shown === false ? 0.3 : 0.5))) return false; return !(o.dark === 'home' && A.night > 0.72); }
  /** base：x y z 朝向。返回 false 表示此刻不在 */
  live(t, dt, base, d, ahead) {
    const o = this.o, near = d < 62 && ahead, due = this.due(); if (this.shown == null || !near && due !== this.shown) { /* 看不见的时候才直接换 */ this.shown = due; this.gone = due ? 0 : 1; }
    if (this.shown !== due && near && !o.still) this.shown = due; this.gone = clamp(this.gone + (this.shown ? -dt : dt) / 7); /* 走开、回来各七秒 */
    this.fade = smooth(1, 0.55, this.gone); this.m.visible = this.gone < 0.995; if (!this.m.visible) { this.lit = 0; return false; }
    const cl = this.dress(dt, near), m = this.m, moving = this.gone > 0 && this.gone < 1; let yaw = base.yaw, x = base.x, y = base.y, z = base.z, st = base.v ? 1 : 0, bow = 0, look = 0.35 * Math.sin(t * 0.23 + this.ph) * Math.sin(t * 0.11 + this.ph * 2), ar = 0.05 * Math.sin(t * 0.7 + this.ph), al = -ar, er = 0.14, el = 0.14, side = 0.018 * Math.sin(t * 0.37 + this.ph);
    if (moving && !o.fixed && this.pose === 'stand') { /* 坐着蹲着的不挪，原地隐去 */ const q = this.gone * 6.5; x += base.sd * q; y = base.ground ? Math.max(base.ground(x, z), y - 0.4) : y; yaw = (this.shown ? 1 : -1) * base.sd * Math.PI / 2; st = 1; }
    const b = AIR.boat?.pos; if (b && !st && d < 26 && !o.busy) { const e = wrap(Math.atan2(-(b.x - x - (base.ox || 0)), -(b.z - z - (base.oz || 0))) - (this.yaw ?? yaw)); look = clamp(e, -1.05, 1.05) * smooth(26, 17, d); } /* 船近了，抬头看一眼 */
    const act = moving ? null : o.act, A = this.acts[act]; if (A) { const r = A.call(this, t, dt, d, cl) || {}; bow = r.bow ?? bow; look = r.look ?? look; ar = r.ar ?? ar; al = r.al ?? al; er = r.er ?? er; el = r.el ?? el; side = r.side ?? side; yaw += r.yaw || 0; y += r.y || 0; }
    this.stride = damp(this.stride, st * (o.old ? 0.62 : 0.85), 5, dt); this.w += dt * (st ? (base.v ? base.v * AIR.hurry : 0.55) * 7.6 / (o.tall < 0.8 ? 0.72 : 1) : 0); if (this.stride > 0.05) { const q = Math.sin(this.w) * 0.42 * this.stride; if (!A) { ar += -q; al += q; } y += Math.abs(Math.cos(this.w)) * 0.022 * this.stride; bow += 0.03; side += 0.02 * Math.sin(this.w) * this.stride; }
    if (o.lean) bow += o.lean; if (o.old) bow += 0.13; if (cl.u > 0) { const k = smooth(0, 0.5, cl.u); ar = lerp(ar, 0.62, k); er = lerp(er, 1.35, k); } if (cl.l > 0) { const k = smooth(0, 0.6, cl.l); al = lerp(al, 0.5 + 0.06 * Math.sin(this.w), k); el = lerp(el, 0.75, k); }
    const q = (k, v, s) => { this[k] = damp(this[k], v, near ? s : 60, dt); }; q('bow', bow, 5); q('look', look, 2.6); q('ar', ar, 7); q('al', al, 7); q('er', er, 7); q('el', el, 7); q('side', side, 5);
    if (this.yaw == null || !near) this.yaw = yaw; else this.yaw += clamp(wrap(yaw - this.yaw) * 4, -2.6, 2.6) * dt; m.position.set(x, y, z); m.rotation.set(0, this.yaw, 0); this.top.rotation.set(-this.bow, 0, this.side); this.nk.rotation.y = 0; if (this.it.hat0) this.it.hat0.rotation.y = this.look; this.hand(1, this.R); this.hand(-1, this.L); this.lit = cl.l * this.fade; return true;
  }
  lampAt(out) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), p = this.L.position, k = this.m.scale.x, x = p.x * k, z = (p.z - 0.4) * k; out.x = this.m.position.x + c * x + s * z; out.y = this.lit > 0.1 ? this.m.position.y + (p.y - 0.17) * k : -60; out.z = this.m.position.z - s * x + c * z; }
  poke() { this.hi = 3.2; }
}
/* —— 各人手里的事 —— */
Folk.prototype.acts = {
  /* 垂钓：大半天不动；偶尔提竿看看，再轻轻甩出去 */
  fish(t, dt) { const c = (t * 0.021 + this.ph * 0.13) % 1, up = smooth(0.90, 0.925, c) * smooth(0.985, 0.955, c), tw = smooth(0.60, 0.61, c) * smooth(0.66, 0.62, c); this.R.rotation.set(0.10 + 0.5 * up + 0.05 * tw * Math.sin(t * 17), 0, 0); const I = this.it; I.line ??= this.put('line', KIT.line(), this.R); I.line.position.set(0, 0.65, -2.7); I.line.rotation.set(-this.R.rotation.x + 0.05 * Math.sin(t * 0.9) * (0.3 + up), 0, 0); I.line.scale.set(1, lerp(this.o.drop || 1.6, 0.9, up), 1); return { ar: 0.78 + 0.35 * up, er: 0.62, al: 0.62, el: 0.55, bow: 0.1 - 0.06 * up, look: 0.16 * Math.sin(t * 0.13 + this.ph) }; },
  /* 合十：见船来，欠一欠身 */
  pray(t, dt, d) { const k = smooth(24, 15, d) * smooth(3, 7, d); return { ar: 0.95, al: 0.95, er: 1.5, el: 1.5, bow: 0.06 + 0.42 * k * (0.5 + 0.5 * Math.sin(Math.min(t * 0.7 % TAU, Math.PI))), look: 0 }; },
  wash(t) { const k = Math.sin(t * 0.21 + this.ph) > -0.2 ? 1 : 0, q = Math.sin(t * 3.4 + this.ph); return { bow: 0.05 + 0.13 * k * (0.5 + 0.5 * q), side: 0.03 * k * Math.sin(t * 1.7 + this.ph) }; },
  sweep(t) { const q = Math.sin(t * 1.25 + this.ph); return { yaw: 0.3 * q, bow: 0.1 + 0.04 * Math.cos(t * 1.25), side: 0.05 * q, look: 0.15 * q }; },
  flute(t) { return { side: 0.05 * Math.sin(t * 0.8 + this.ph), bow: 0.03 + 0.03 * Math.sin(t * 0.55), look: 0.1 * Math.sin(t * 0.4) }; },
  read(t) { const k = this.it.book; if (k) { k.position.set(-this.R.position.x, 0.04, -0.07); k.rotation.x = 0.75; } const c = (t * 0.05 + this.ph) % 1, turn = smooth(0.9, 0.93, c) * smooth(0.99, 0.96, c); return { ar: 0.5 + 0.22 * turn, al: 0.5, er: 1.15, el: 1.15, bow: 0.14, look: 0.07 * Math.sin(t * 0.5) }; },
  chat(t) { const k = Math.max(0, Math.sin(t * 0.27 + this.ph)), q = Math.sin(t * 2.3 + this.ph) * k; return { ar: 0.35 * k + 0.16 * q, er: 0.4 + 0.8 * k, al: 0.1, bow: 0.04 * k + 0.02 * q, look: (this.o.to ?? 0) + 0.12 * q }; },
  play(t) { const h = Math.max(0, Math.sin(t * 1.1 + this.ph)) > 0.45 ? 1 : 0, j = Math.abs(Math.sin(t * 5.2)) * h; return { y: 0.13 * j, ar: 0.4 + 1.9 * h * (0.6 + 0.4 * Math.sin(t * 5.2)), al: 0.4 + 1.9 * h * (0.6 + 0.4 * Math.cos(t * 5.2)), er: 0.2, el: 0.2, yaw: 0.5 * Math.sin(t * 0.33 + this.ph) }; },
  wave(t, dt, d) { const on = this.hi > 0; this.hi = (this.hi || 0) - dt; return on ? { ar: 2.75, er: 0.25 + 0.3 * Math.sin(t * 6.4), side: -0.04 } : {}; },
  /* 采莲：弯下身去折一枝，举到眼前看看，放进舱里 */
  pick(t) { const c = (t * 0.06 + this.ph) % 1, dn = smooth(0.05, 0.16, c) * smooth(0.36, 0.26, c), see = smooth(0.34, 0.42, c) * smooth(0.66, 0.58, c); if (this.it.seed) this.it.seed.visible = c > 0.2 && c < 0.72; return { bow: 0.75 * dn + 0.25 * smooth(0.62, 0.7, c) * smooth(0.82, 0.76, c), ar: 1.0 * dn + 0.75 * see + 0.2, er: 0.2 + 1.2 * see, al: 0.35, el: 0.5, side: -0.16 * dn, look: -0.3 * dn }; },
  row(t) { const q = t * 1.25 + this.ph, s = Math.sin(q); if (this.it.oar) this.it.oar.rotation.set(0.55 + 0.22 * s, 0, 0.1 * Math.cos(q)); return { ar: 0.8 + 0.28 * s, al: 0.8 + 0.28 * s, er: 0.55 - 0.25 * s, el: 0.55 - 0.25 * s, bow: 0.12 + 0.14 * s, look: 0 }; },
  /* 打更：走几步，敲三下 */
  clap(t, dt, d) { const c = (t * 0.1) % 1, on = c < 0.16, q = on ? Math.abs(Math.sin(c / 0.16 * Math.PI * 3)) : 0, n = Math.floor(c / 0.0534); if (on && n !== this.cn && n < 3) { this.cn = n; if (d < 75) AIR.sound?.('clack', this.m.position, d); } if (!on) this.cn = -1; return { ar: 0.55 - 0.2 * q, er: 1.0 + 0.3 * q }; },
};
/** 提早把共用的几副身架和穿戴做好 */
/* 途中才遇得到的身架，也一样先备好 */
const BODIES = [{ pose: 'sit', hold: 'free' }, { hold: 'reach' }, { pose: 'walk', hold: 'basket' }, { pose: 'sit', hold: 'free', old: true }, { hat: 'none', hold: 'flute' }, { hold: 'free', old: true }, { hat: 'none', hold: 'stick' }, { hat: 'none', hold: 'broom' }, { hat: 'none', hold: 'free', tall: 0.7 }, { pose: 'sit', hat: 'none', hold: 'free' }];
export const folkKin = [() => pandaBy(0), () => pandaBy(1), ...BODIES.map(o => () => personBy(o)), () => personBy({ hold: 'free', robe: '#5a6c7c' }), () => personBy({ hold: 'free', robe: '#5a6c7c', hat: 'none' }), () => personBy({ hold: 'free', robe: '#5a6c7c', hat: 'none', old: true }), () => personBy({ hold: 'free', robe: '#5a6c7c', hat: 'kid', tall: 0.7 }), () => personBy({ hold: 'free', robe: '#5a6c7c', hat: 'none', old: true, pose: 'sit' }), () => personBy({ pose: 'kneel' }), () => personBy({ pose: 'lotus', hat: 'none' }), () => personBy({ pose: 'ride', hat: 'straw', hold: 'flute', tall: 0.7 }), KIT.pole, KIT.cape, KIT.hat, KIT.lamp, () => KIT.cloak(CLOAKS[0]), () => KIT.shade(SHADES[0])];
/** 依手里的活定穿戴：空手的撑伞提灯，腾不出手的披蓑戴笠，孩子和做细活的回家 */
export const cast = (o, s) => { const q = { ...o, seed: Math.round(s * 3) }, h = o.hold, d = (wet, dark, act) => { q.wet ??= wet; q.dark ??= dark; if (act) q.act ??= act; }; if (h === 'umbrella' || h === 'lantern') delete q.hold; if (h === 'rod') { delete q.hold; q.bits = [['rod', 'R']]; d('cape', 'home', 'fish'); } else if (o.pose === 'squat') { q.bits = [['basin', 'm']]; d('home', 'home', 'wash'); } else if (o.hat === 'kid') d('home', 'home', 'play'); else if (h === 'broom') d('home', 'home', 'sweep'); else if (h === 'flute') d('home', 'lamp', 'flute'); else if (h === 'basket' || h === 'pole') d('cape', 'home'); else if (h === 'stick') d('cape', 'lamp'); else d('umb', 'lamp'); return q; };
