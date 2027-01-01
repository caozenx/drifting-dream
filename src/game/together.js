import * as THREE from 'three';
import { V3, clamp, damp, smooth, angDiff } from '../core/util.js';
import { variant, solidMaterial } from '../core/glsl.js';
import { L, sOf } from '../world/river.js';
import { smallBoat, BOWL } from '../world/boat.js';
import { person } from '../world/critters.js';
import { SEA } from './weather.js';

const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', CODE = /^[0-9A-HJKMNP-TV-Z]{12}$/, rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => ABC[b & 31]).join('');
const KINDS = ['', 'over', 'rain', 'snow', 'mist'], KEEP = 6 * 3600e3, NOTE = 0, LAMP = 1, SKY = 2;
const num = v => typeof v === 'number' && Number.isFinite(v);

/**
 * 和朋友同游：一条链接，两三只船走在同一段河上，同一片天。不打字：
 * 一人抚琴，另一人隔水听见；碰一下朋友船上的灯，那边的灯也亮。
 * 链接里只有一串随机的号，跟在 # 后面，不会随网址发给服务器的日志；房间只在服务器内存里，人散就没了。
 */
export class Together {
  constructor(g) {
    this.g = g; this.live = /^https?:$/.test(location.protocol); this.id = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join(''); this.m = new Map(); this.out = []; this.q = -1; this.t = 0; this.bad = 0; this.code = null; this.me = 0; this.wxT = 0;
    const h = location.hash.match(/^#t=([0-9A-Z]{12})$/), S = g.save.tog; if (this.live && h && CODE.test(h[1])) { this.code = h[1]; this.guest = true; history.replaceState(null, '', location.pathname + location.search); this.keep(); } else if (this.live && S && CODE.test(S.c) && Date.now() - S.t < KEEP) this.code = S.c;
  }
  get mates() { return this.m.size; }
  get link() { return `${location.origin}${location.pathname}#t=${this.code}`; }
  keep() { this.g.save.tog = this.code ? { c: this.code, t: Date.now() } : null; this.g.persist(); }
  open() { if (!this.code) { this.code = rnd(12); this.q = -1; this.bad = 0; this.keep(); this.t = 0; } return this.link; }
  leave() { const c = this.code; this.code = null; this.guest = false; this.keep(); this.out.length = 0; for (const k of [...this.m.keys()]) this.drop(k); this.g.ui.crew(this.g.co.n ?? null); if (c) this.post({ c, i: this.id, x: 1 }).catch(() => {}); }
  async post(o) { const r = await fetch('./api/room', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o), signal: AbortSignal.timeout(6000) }); if (!r.ok) throw r.status; return r.json(); }
  async ask() {
    const g = this.g, b = g.boat, c = this.code; if (this.busy || !c) return; this.busy = true; const e = this.out.splice(0, 40), r2 = v => Math.round(v * 100) / 100, play = g.mode === 'play';
    try { const w = g.env.wx, q = await this.post({ c, i: this.id, q: this.q, p: play ? [r2(sOf(b.pos.z)), r2(b.pos.x), r2(b.yaw % (Math.PI * 2)), r2(b.speed), g.cave.on ? 1 : 0] : null, e, w: [r2(g.env.hour), SEA.k, Math.max(0, KINDS.indexOf(g.save.fog > 0 ? 'mist' : w.kind()))] }); this.bad = 0; if (c === this.code) this.take(q); }
    catch (s) { this.bad++; if (s === 409) { g.ui.hint('这条船队已经满了¦That group is full', 5); this.leave(); } else if (e.length && this.bad < 3) this.out.unshift(...e); } this.busy = false;
  }
  take(q) {
    const g = this.g, seen = new Set(), n0 = this.mates; this.me = q.n | 0;
    for (const v of Array.isArray(q.m) ? q.m.slice(0, 3) : []) { if (!Array.isArray(v) || !v.every(num) || v.length < 6) continue; const [n, s, x, yaw, sp, cave] = v; seen.add(n); let m = this.m.get(n); if (!m) this.m.set(n, m = this.make(n)); m.s = ((s % L) + L) % L; m.x = clamp(x, -400, 400); m.yaw = yaw; m.v = clamp(sp, -4, 9); m.cave = cave; m.got = performance.now(); }
    for (const k of [...this.m.keys()]) if (!seen.has(k)) this.drop(k);
    const first = this.q < 0; if (num(q.q)) this.q = q.q; if (!first) for (const v of Array.isArray(q.e) ? q.e.slice(0, 200) : []) if (Array.isArray(v) && v.length === 4 && v.every(num)) this.hear(...v);
    this.lead = q.l === this.me; if (!this.lead && this.mates && Array.isArray(q.w) && q.w.length === 3 && q.w.every(num)) this.sky = q.w; else this.sky = null;
    if (this.mates !== n0) { g.ui.crew(g.co.n ?? null); g.ui.togFill?.(); if (this.mates > n0 && g.mode === 'play') { g.audio.on && [5, 7, 9].forEach((d, i) => g.audio.chime(g.audio.deg(d), 0.09, 0, g.audio.ctx.currentTime + i * 0.24)); const d = this.gap(); g.ui.hint(Math.abs(d) < 110 ? '朋友来了，就在旁边¦Your friend is here, close by' : `朋友来了，在${d > 0 ? '前' : '后'}面\n点“同”，可以去他身边¦Your friend is on the river. Tap Together to go to them`, 6); } }
  }
  /** 最近的朋友在前面多远（负数是后面） */
  gap() { let r = 1e9; const s = this.g.s; for (const m of this.m.values()) { let d = (m.s + Math.cos(m.yaw) * m.v * (Math.min(3, (performance.now() - m.got) / 1000) + 0.4) - s) % L; if (d > L / 2) d -= L; if (d < -L / 2) d += L; if (Math.abs(d) < Math.abs(r)) r = d; } return r; }
  /** 都放了手的时候，前面的慢一点、后面的快一点，两只船就慢慢并到一起 */
  pace() { if (!this.mates || this.g.cave.on) return 1; const d = this.gap(); return Math.abs(d) < 90 ? 1 + clamp(d * 0.035, -0.32, 0.4) : 1; }
  /** 隔着一层雾，到朋友船边，并肩（雾散要三秒，先算上他这时走出的路） */
  join() { const m = [...this.m.values()][0]; if (!m) return false; this.guest = false; if (this.sky) { this.jump = this.sky; } this.g.go((m.s + clamp(m.v, 0, 5) * 3.6 + L) % L); return true; }
  make(n) { const g = this.g, o = smallBoat(20 + n), M = variant(solidMaterial(), 'DR'); o.traverse(q => { if (q.isMesh) q.material = M; }); const p = new THREE.Mesh(person({ robe: ['#8a4a4a', '#4a6a7c', '#7a6a3c', '#5c5680'][n % 4], sash: '#e0d4b8', hat: 'straw', hold: 'grip' }), M); p.position.set(0.1, 0.12, 2.15); o.add(p); o.rotation.order = 'YXZ'; o.visible = false; g.scene.add(o); const m = { n, o, man: p, p: V3(), gl: 0, ph: n * 1.7, oT: 2 }; m.it = g.touch.add({ kind: 'mate', o: m.p, x: 0, y: 2, z: 0, r: 1.5, pri: 60, deg: 9, on: (_, own) => { if (own && g.time > (this.cd || 0)) { this.cd = g.time + 0.8; m.gl = 1; this.send(LAMP, 0); } } }); return m; }
  drop(k) { const m = this.m.get(k); if (!m) return; this.m.delete(k); m.o.removeFromParent(); m.o.children[0]?.geometry.dispose(); m.it.dead = true; this.g.touch.sweep(); if (!this.mates && this.code) this.g.ui.hint('朋友先走了，河还在¦Your friend has gone. The river flows on', 5); }
  send(k, v) { if (!this.code || !this.mates) return; this.out.push([k, v, Math.round(performance.now() % 1e8)]); if (this.out.length > 80) this.out.shift(); if (k !== NOTE) this.t = Math.min(this.t, 0.15); }
  note(d) { this.send(NOTE, d); }
  /** 我换了天色，朋友那边也慢慢换 */
  turned(which) { if (this.quiet) return; const w = this.g.env.wx; this.send(SKY, which === 'sea' ? 100 + SEA.k + 1 : which === 'wx' ? 200 + Math.max(0, KINDS.indexOf(w.kind())) : 300); this.wxT = 6; }
  hear(n, k, v, ms) {
    const g = this.g, a = g.audio, m = this.m.get(n); if (!m) return; if (k === LAMP) { m.gl = 1; g.co.own = 1; if (a.on) a.inst('bell', a.deg(9), { v: 0.09, pan: this.pan(m) }); return; }
    if (k === SKY) { this.quiet = 1; this.wxT = 6; if (v >= 300) g.env.next(); else if (v >= 200) { g.env.wx.pick(KINDS[v - 200] ?? ''); g.save.fog = 0; } else if (v >= 100) SEA.k = clamp(v - 101, -1, 3); this.quiet = 0; return; }
    if (k !== NOTE || !(v >= -5 && v <= 30 || v >= 100 && v < 160)) return; /* 一秒一封，里头记着每个音原来的先后快慢：晚一点点，照原样弹出来 */ const now = performance.now(); if (m.off == null || ms - m.last > 7000 || ms < m.last) m.off = now - ms + 1250; m.last = ms; const w = Math.max(0, (ms + m.off - now) / 1000); if (w > 5) { m.off = null; return; }
    const d = m.o.visible ? Math.abs(m.o.position.z - g.boat.pos.z) : 160, vol = 0.07 + 0.33 * clamp(1 - d / 130); if (a.on) a.inst('zheng', a.deg(v | 0), { t: a.ctx.currentTime + w, v: vol, pan: this.pan(m) }); g.wait(w).then(() => { if (!m.o.visible) return; m.gl = Math.max(m.gl, 0.6); const p = m.o.position; g.water.drop(p.x + (Math.random() - 0.5) * 5, p.z + (Math.random() - 0.5) * 5, 0.8, 0.45); for (let i = 0; i < 3; i++) g.spark(V3(p.x, 0.7, p.z), { v: V3((Math.random() - 0.5) * 0.8, 0.9 + (v < 100 ? v : (v - 100) / 2.4) * 0.05, (Math.random() - 0.5) * 0.8), c: ['#ffd890', '#ffc0c8', '#c0e0ff'][i], s: 0.36, life: 3, drag: 0.2 }); }).catch(() => {});
  }
  pan(m) { const b = this.g.boat; return m.o.visible ? clamp(((m.o.position.x - b.pos.x) * Math.cos(b.yaw) - (m.o.position.z - b.pos.z) * Math.sin(b.yaw)) / 16, -0.7, 0.7) : 0; }
  update(dt, t) {
    const g = this.g, b = g.boat; if (!this.code) return; if ((this.t -= dt) < 0 && this.bad < 12) { this.t = this.mates ? 1 : this.bad ? 4 : 2.5; this.ask(); }
    /* 同一片天：跟着船队里最先来的那个人，像云走得快了些，不会一跳 */
    if (this.jump && g.mode === 'play') { g.env.hour = this.jump[0]; SEA.k = clamp(this.jump[1], -1, 3); this.jump = null; } this.wxT -= dt; const S = this.sky; if (S && g.mode === 'play' && !g.env.aim) { let d = (S[0] - g.env.hour) % 24; if (d > 12) d -= 24; if (d < -12) d += 24; if (Math.abs(d) > 0.12) g.env.hour = (g.env.hour + clamp(d * 0.25, -0.8, 0.8) * dt + 24) % 24; if (this.wxT < 0) { this.wxT = 3; const w = g.env.wx, k = KINDS[S[2]] ?? ''; if (w.kind() !== k) w.pick(k); else if (w.hand?.t > 200) w.hand.t = 60; SEA.k = clamp(S[1], -1, 3); } }
    for (const m of this.m.values()) {
      /* 收到的位置再往前推一点，看着就是连着的 */ const age = Math.min(3, (performance.now() - m.got) / 1000), o = m.o, p = o.position; let z = -m.s; z += Math.round((b.pos.z - z) / L) * L; z -= Math.cos(m.yaw) * m.v * (age + 0.4); let x = m.x - Math.sin(m.yaw) * m.v * (age + 0.4); const far = Math.abs(z - b.pos.z);
      if (far > 210 || m.cave || g.mode !== 'play' || g.cave.on) { o.visible = false; m.fresh = 0; m.p.y = -99; m.gl *= Math.exp(-dt); continue; } /* 两只船不叠在一起 */ const need = 3.7 * smooth(9, 5.5, far), dx = x - b.pos.x; if (Math.abs(dx) < need) x = b.pos.x + (m.sd ??= Math.abs(dx) > 0.5 ? Math.sign(dx) : m.n > this.me ? 1 : -1) * need; else if (far > 14) m.sd = null;
      if (!m.fresh || Math.hypot(p.x - x, p.z - z) > 40) { p.set(x, 0, z); o.rotation.y = m.yaw; m.fresh = 1; } p.x = damp(p.x, x, 1.6, dt); p.z = damp(p.z, z, 1.8, dt); p.y = -0.02 + 0.04 * Math.sin(t * 0.95 + m.ph); const w = angDiff(o.rotation.y, m.yaw); o.rotation.y += w * (1 - Math.exp(-2 * dt)); o.rotation.z = Math.sin(t * 0.7 + m.ph) * 0.025 - w * 0.08; o.visible = true; m.man.rotation.x = -0.06 - 0.05 * Math.sin(t * 1.5 + m.ph) * clamp(Math.abs(m.v) / 2); o.updateMatrixWorld();
      m.p.copy(BOWL).applyMatrix4(o.matrixWorld); m.gl *= Math.exp(-dt * 0.55); const N = g.env.cur.night, v = (0.25 + 0.75 * N) * (0.93 + 0.07 * Math.sin(t * 5.3 + m.ph) * Math.sin(t * 2.1)), q = m.p, cl = smooth(3, 9, q.distanceTo(g.cam.position)); /* 贴着镜头时灯晕收起来，不糊住画面 */ g.aura.push([q.x, q.y, q.z, 0.9 + 0.7 * m.gl, '#ffe4b0', v * cl], [q.x, q.y, q.z, 2.8 + 4 * m.gl * cl, '#ff9a48', v * cl * (0.3 + 0.7 * m.gl)]);
      if (Math.abs(m.v) > 0.8 && (m.oT -= dt) < 0) { m.oT = 2.6 + Math.random() * 1.4; g.water.drop(p.x + 0.8, p.z + 2, 1, 0.35); if (far < 45) g.audio.oar(0.03 * (1 - far / 45), this.pan(m), true); }
    }
  }
}
