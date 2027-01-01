import { clamp, C } from '../core/util.js';
import { band } from '../world/river.js';

/* 岸上长什么，水上就飘什么。
   form: [宽, 长, 形(0 花瓣 1 长叶 2 枫叶 3 芦花 4 荷瓣), 夹几成绿叶]；way: [摆幅, 摆速, 翻转, 1=细长叶的旋法] */
const K = {
  peach: { c: ['#f8a4bc', '#ffdbe4'], c3: '#86a850', size: 0.12, fall: 0.5, form: [0.9, 1, 0, 0.12], way: [0.9, 1, 1, 0] },
  bamboo: { c: ['#a4b85a', '#e0d488'], size: 0.34, fall: 0.62, form: [0.17, 1, 1, 0], way: [0.55, 1.3, 1.35, 1] },
  willow: { c: ['#a8bc58', '#d8cc6a'], size: 0.21, fall: 0.5, form: [0.2, 1, 1, 0], way: [1.1, 0.8, 0.9, 1] },
  lotus: { c: ['#f49ab4', '#fbc4d2'], size: 0.17, fall: 0.85, form: [0.75, 1, 4, 0], way: [1.2, 0.7, 0.45, 0] },
  reed: { c: ['#efe8d8', '#d8ccb4'], size: 0.13, fall: 0.1, form: [1, 1, 3, 0], way: [1.5, 0.6, 0.4, 0] },
  maple: { c: ['#c8381c', '#e8922c'], size: 0.25, fall: 0.6, form: [1, 1, 2, 0], way: [1, 0.9, 0.85, 0] },
  plum: { c: ['#d8405c', '#f08c9c'], size: 0.1, fall: 0.55, form: [1, 0.9, 0, 0], way: [0.7, 1, 1, 0] },
  gold: { c: ['#d8a83c', '#a8702c'], size: 0.17, fall: 0.6, form: [0.5, 1, 1, 0], way: [1.1, 0.9, 0.9, 0] },
};
for (const k in K) { K[k].c1 = C(K[k].c[0]); K[k].c2 = C(K[k].c[1]); K[k].c3 = C(K[k].c3 || '#6f9a48'); }

/** 此处每一种该有多少（0–1）。q：春夏秋冬各几分（手动换季时才有） */
export function amounts(s, c, q, sum, out) {
  const cold = clamp(c.snow * 1.6), dry = 1 - 0.5 * clamp(c.rain), sp = sum > 0 ? q.x : 0, su = sum > 0 ? q.y : 0, au = sum > 0 ? q.z : 0, wi = sum > 0 ? q.w : 0;
  const peach = Math.max(band(s, 40, 415, 45), 0.22 * band(s, 1335, 1490, 20)), map = band(s, 1530, 1700, 40), wil = Math.max(band(s, 655, 795, 35), 0.3 * band(s, 1335, 1490, 20));
  out.peach = Math.max(peach * 0.62 * (1 - su * 0.85 - au - wi), 0.3 * sp * map) * (1 - cold) * dry;
  out.gold = au * Math.max(peach, 0.5 * wil) * 0.34 * (1 - cold) * dry;
  out.bamboo = band(s, 480, 615, 30) * 0.34 * (1 - 0.5 * cold) * dry;
  out.willow = wil * 0.28 * (1 - 0.8 * cold) * (1 - 0.5 * sp) * dry;
  out.lotus = band(s, 830, 1010, 35) * 0.1 * (1 - cold) * (1 - 0.8 * au - wi) * (1 - 0.5 * sp);
  out.gold = Math.max(out.gold, band(s, 2215, 2320, 25) * 0.3 * (sum > 0 ? 0.25 * sp + 0.15 * su + au + 0.1 * wi : 1) * (1 - cold) * dry); /* 胡杨的金叶 */
  out.reed = band(s, 1085, 1290, 40) * 0.45 * (1 - 0.7 * cold) * (1 - clamp(c.rain * 2)) * (1 - 0.6 * sp);
  out.maple = Math.max(map, 0) * 0.4 * (1 - sp - su * 0.85 - wi * 0.9) * (1 - 0.7 * cold) * dry;
  out.plum = band(s, 1770, 1950, 40) * 0.26 * (1 - su) * (1 - 0.7 * au) * dry;
  return out;
}

/** 两份落物轮流用：最多的两种各占一份；要换时先落尽，再换样子 */
export class Falls {
  constructor(mk) { this.a = [0, 1].map(i => ({ d: mk(i), k: null, v: 0 })); this.w = {}; for (const q of this.a) q.d.mesh.visible = false; }
  dress(q, k) { const o = K[k], u = q.d.u; q.k = k; q.v = 0; u.uC1.value.copy(o.c1); u.uC2.value.copy(o.c2); u.uC3.value.copy(o.c3); u.uSize.value = o.size; u.uFall.value = o.fall; u.uForm.value.fromArray(o.form); u.uWay.value.fromArray(o.way); }
  update(dt, s, c, q4, sum, cen, sp, snap) {
    const W = amounts(s, c, q4, sum, this.w); let A = null, B = null; for (const k in W) { if (W[k] < 0.02) continue; if (!A || W[k] > W[A]) { B = A; A = k; } else if (!B || W[k] > W[B]) B = k; }
    for (const q of this.a) { const on = q.k && (q.k === A || q.k === B), to = on ? W[q.k] : 0; q.v = snap ? to : q.v + clamp(to - q.v, -dt * 0.16, dt * 0.16); }
    for (const k of [A, B]) if (k && !this.a.some(q => q.k === k)) { const q = this.a.find(q => q.v < 0.01 && (!q.k || q.k !== A && q.k !== B)) || (snap ? this.a.find(q => q.k !== A && q.k !== B) : null); if (q) { this.dress(q, k); if (snap) q.v = W[k]; } }
    for (const q of this.a) { const m = q.d.mesh; m.visible = q.v > 0.012; if (!m.visible) continue; q.d.u.uAmt.value = q.v * 1.1; m.geometry.instanceCount = q.d.n; q.d.speed = sp; q.d.update(dt, cen); }
  }
}
