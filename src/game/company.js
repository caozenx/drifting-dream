import { V3, clamp, damp, smooth, R, rr } from '../core/util.js';
import { variant, solidMaterial } from '../core/glsl.js';
import { hw, way } from '../world/river.js';
import { smallBoat, BOWL } from '../world/boat.js';

const API = './api/river';
/** 同一条河上的人：雾里远远一盏船灯，是此刻也在河上的谁。不说话；你碰一下灯，那边也亮一下。
 *  只告诉服务器一个这次打开才有的随机号，不带位置，也不存盘 */
export class Company {
  constructor(g) {
    this.g = g; this.live = /^https?:$/.test(location.protocol); this.id = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join(''); this.pollT = 5; this.next = 45; this.w = 0; this.y = null; this.on = false; this.t = 0; this.gl = 0; this.own = 0; this.bad = 0;
    const m = this.m = smallBoat(9, { man: true }); m.traverse(o => { if (o.isMesh) o.material = variant(solidMaterial(), 'DR'); }); m.rotation.y = 0; m.visible = false; g.scene.add(m); this.p = V3();
  }
  async ask(glow = 0) { const g0 = this.g;
    if (this.busy) { this.more ||= glow; return; } this.busy = true; try { const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ i: this.id, g: glow }), signal: AbortSignal.timeout(7000) }); if (!r.ok) throw r.status; const q = await r.json(); this.bad = 0; this.w = q.w ? 1 : 0; this.n = Number.isInteger(q.c) ? q.c : null; g0.ui.crew(this.n); if (this.y != null && q.y > this.y && this.w) this.shine(); this.y = q.y | 0; } catch { this.bad++; this.w = 0; this.n = null; g0.ui.crew(null); } this.busy = false; if (this.more) { this.more = 0; this.ask(1); }
  }
  /** 那边的人碰了灯 */
  shine() { if (!this.on) this.show(); this.gl = 1; this.own = 1; const g = this.g, a = g.audio; a.inst('bell', a.deg(9), { v: 0.07, pan: clamp((this.p.x - g.boat.pos.x) / 20, -0.6, 0.6) }); }
  /** 我碰了灯 */
  glow() { if (!this.on || !this.w || this.g.time < (this.cd || 0)) return; this.cd = this.g.time + 1.2; this.own = 1; this.ask(1); }
  show() { this.on = true; this.t = 0; this.stay = rr(75, 110); this.D = 125; this.sd = R() < 0.5 ? -1 : 1; this.m.visible = true; const g = this.g; this.it = g.touch.add({ kind: 'mate', o: this.p, x: 0, y: 2, z: 0, r: 1.6, pri: 60, deg: 9, on: (_, own) => { if (own) this.glow(); } }); }
  hide() { this.on = false; this.m.visible = false; if (this.it) this.it.dead = true; this.it = null; this.g.touch.sweep(); this.next = rr(170, 320); }
  reset() { if (this.on) this.hide(); }
  update(dt, t) {
    const g = this.g, b = g.boat, c = g.env.cur, play = g.mode === 'play'; if (this.live && play && this.bad < 4 && (this.pollT -= dt) < 0) { this.pollT = this.on ? 4 : 15; this.ask(); }
    if (!this.on) { this.next -= dt; if (this.w && play && this.next < 0 && !g.tog.mates && !g.mo.at && g.yr.k < 0.02 && (c.night > 0.4 || c.mist > 0.55)) this.show(); if (this.own > 0.01) this.mine(dt); return; }
    this.t += dt; if (!this.w && this.t < this.stay) this.stay = this.t; if (g.yr.k > 0.05 && this.t < this.stay) this.stay = this.t; /* 雾里不要灯点 */ const gone = this.t > this.stay, far = 58; this.D = damp(this.D, gone ? 150 : far + 7 * Math.sin(t * 0.09), gone ? 0.12 : 0.11, dt); if (gone && (this.D > 124 || this.t > this.stay + 30)) return this.hide();
    const z = b.pos.z - this.D, off = this.sd * Math.min(5.5, hw(z) * 0.32), x = way(z) + off, m = this.m; this.px = this.px == null || Math.abs(this.px - x) > 12 ? x : damp(this.px, x, 1.5, dt); m.position.set(this.px, 0.08 + 0.04 * Math.sin(t * 0.9), z); m.rotation.set(0, Math.atan2(way(z + 5) - way(z - 5), 10), Math.sin(t * 0.7) * 0.03);
    m.updateMatrixWorld(); this.p.copy(BOWL).applyMatrix4(m.matrixWorld); this.gl *= Math.exp(-dt * 0.55); const v = smooth(118, 96, this.D) * (0.45 + 0.55 * Math.max(c.night, g.yr.k)), f = 0.93 + 0.07 * Math.sin(t * 5.3) * Math.sin(t * 2.1), q = this.p; g.aura.push([q.x, q.y, q.z, 0.95 + 0.6 * this.gl, '#ffe4b0', v * f * 1.3], [q.x, q.y, q.z, 3.4 + 4.5 * this.gl, '#ff9a48', v * f * (0.46 + 0.6 * this.gl)], [q.x, 0.05, q.z + 1.2, 2.2 + 2 * this.gl, '#ff9a48', v * 0.16 * (1 + 2 * this.gl)]);
    if ((this.oT = (this.oT || 3) - dt) < 0) { this.oT = rr(3.6, 5); g.water.drop(this.px, z + 2, 1, 0.3); g.audio.oar(0.018, clamp((this.px - b.pos.x) / 20, -0.6, 0.6), true); } this.mine(dt);
  }
  mine(dt) { const g = this.g, p = g.boat.lampPos; this.own *= Math.exp(-dt * 0.7); g.aura.push([p.x, p.y, p.z, 3 + 2.6 * this.own, '#ffb060', 0.7 * this.own]); }
}

