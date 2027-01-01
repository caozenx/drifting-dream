import { V3, clamp } from '../core/util.js';
import { G } from '../core/glsl.js';
import { swayer } from '../world/flora.js';

const CY = { peach: 3.2, maple: 4, green: 3.6, willow: 4, bamboo: 5, pine: 4.4, plum: 2.8, bare: 3.4, reed: 1.5 }, CR = { peach: 2.4, maple: 2.8, green: 2.4, willow: 2.7, bamboo: 2.1, pine: 2.4, plum: 2.2, bare: 2.2, reed: 0.95 };
const pan = (g, x, z) => { const y = g.camS.yaw + g.camS.ox, dx = x - g.boat.pos.x, dz = z - g.boat.pos.z; return clamp((dx * Math.cos(y) - dz * Math.sin(y)) / 26, -0.85, 0.85); };

/**
 * 触物有声：灯、叶、花、树、石、星，各有各的声响；位置与大小决定音高。
 * 连着碰出的一串音，会折成一只纸船放进河里。
 */
export class Touch {
  constructor(g) { this.g = g; this.items = []; this.phr = []; this.quiet = 0; this.links = []; this.lastStar = null; this.last = null; this.strayT = 8; }
  add(it) { it.r ??= 1; it.cd = 0; it.deg ??= 4 + Math.round(4 * Math.sin(it.z * 0.09 + it.x * 0.13)); this.items.push(it); return it; }
  sweep() { this.items = this.items.filter(i => !i.dead); }
  /** 一段河岸出现时，收下上面能碰的东西；拆掉时一并放手 */
  adopt(c) {
    for (const o of c.veg) { const { kind: k, handles: H } = o.userData; if (k === 'grass') continue; for (const h of H) { const e = { kind: k, h, c, x: h.x, z: h.z }; if (k === 'pad') this.add({ ...e, y: h.y, r: Math.max(0.26, h.s), deg: clamp(Math.round(9.5 - (h.k - 0.45) * 8), 0, 10) }); else if (k === 'lotus') this.add({ ...e, y: h.y + 0.16, r: 0.45, deg: 6 + Math.abs(Math.round(h.z * 0.37 + h.x)) % 6 }); else if (k === 'rock') this.add({ ...e, y: h.y + h.s * 0.3, r: h.s * 1.05, deg: clamp(Math.round(9 - h.s * 4), 0, 8) }); else this.add({ ...e, y: h.y + CY[k] * h.s, r: CR[k] * h.s }); } }
    for (const i of c.items) this.add({ ...i, c }); for (const l of c.lamps) l.it = this.add({ kind: 'lantern', c, o: l, x: l.x, y: l.y, z: l.z, r: 0.45, deg: 5 + (Math.abs(Math.round(l.z + l.x * 3)) % 6) });
  }
  drop(c) { this.items = this.items.filter(i => i.c !== c); for (const h of swayer.a) if (c.veg.some(v => v.userData.handles.includes(h))) swayer.a.delete(h); if (this.last?.c === c) this.last = null; }
  pick(ray, far = 85) { const o = ray.origin, d = ray.direction; let best = null, bs = 1e9; for (const it of this.items) { const p = it.o || it, x = p.x - o.x, y = (p.y || 0) - o.y, z = p.z - o.z, t = x * d.x + y * d.y + z * d.z; if (t < 2 || (t > far && it.kind !== 'star')) continue; const e = x * x + y * y + z * z - t * t, r = it.r + t * (this.g.engine.mobile ? 0.016 : 0.007); /* 手指比指针粗 */ if (e > r * r) continue; const s = Math.sqrt(Math.max(e, 0)) / r * 5 + t - (it.pri || 0); if (s < bs) { bs = s; best = it; } } return best; }

  /** 让一件东西响。own：是玩家碰的，要记进句子里 */
  hit(it, v = 0.5, { own = false, deg } = {}) {
    const g = this.g, a = g.audio, p = it.o || it, d = deg ?? it.deg, pn = pan(g, p.x, p.z), now = g.time; if (now < it.cd) return; it.cd = now + (own ? 0.16 : 4); const m = a.deg(d), k = it.kind, h = it.h, py = p.y || 0; let kind = 'zheng';
    const near = clamp(1.2 - Math.hypot(p.x - g.boat.pos.x, p.z - g.boat.pos.z) / 90, 0.4, 1); v *= near; const T = a.ctx?.currentTime || 0;
    const dust = (n, c, o = {}) => { for (let i = 0; i < n; i++) g.spark(V3(p.x + (Math.random() - 0.5) * it.r * 1.6, py + (Math.random() - 0.5) * it.r, p.z + (Math.random() - 0.5) * it.r * 1.6), { c, s: 0.16, a: 0.5, life: 2.6, g: -0.35, drag: 0.8, v: V3(Math.random() - 0.5, 0.5 * Math.random(), Math.random() - 0.5), ...o }); };
    if (h) swayer.kick(h, 0.35 + v);
    if (k === 'pad') { kind = 'harp'; a.leafDrop(clamp(it.r), v * 0.4, pn); a.inst('harp', m, { v: v * 0.6, pan: pn }); if (h.y < 0.3) g.water.drop(p.x, p.z, it.r * 1.2, 0.25 * v); else if (G.uWet.value > 0.3) { for (let i = 0; i < 3; i++) a.drop(0.06, pn, T + 0.15 + i * 0.12, 0.2); g.water.drop(p.x + it.r * 0.6, p.z, 0.4, 0.4); } }
    else if (k === 'lotus') { a.inst('zheng', m, { v: v * 0.75, pan: pn }); if (h.bloom < 0.95) { const b0 = h.bloom; g.tween(6, q => { h.bloom = Math.max(h.bloom, b0 + (1 - b0) * q); }).catch(() => {}); a.inst('bell', a.deg(d + 2), { v: 0.1, pan: pn, t: T + 0.35 }); } dust(5, '#ffc8dc'); }
    else if (k === 'peach' || k === 'plum') { a.rustle(v * 0.16, pn, 0.7); if (k === 'plum') { kind = 'harp'; a.inst('harp', m, { v: v * 0.7, pan: pn }); a.chime(a.deg(d + 5), v * 0.1, pn, T + 0.05); } else a.inst('zheng', m, { v: v * 0.75, pan: pn }); if (h.bloom < 0.95) g.bloom(h); if (own) g.count('bloom'); dust(12, k === 'plum' ? '#ff90a8' : '#ffc8d8', { s: 0.2, life: 4 }); }
    else if (k === 'willow') { kind = 'harp'; const n = own ? 6 : 3; a.rustle(v * 0.2, pn, 0.85); for (let i = 0; i < n; i++) a.inst('harp', a.deg(d + i), { t: T + i * 0.08, v: v * 0.36, pan: pn }); }
    else if (k === 'bamboo') { a.clack(v * 0.2, pn); a.rustle(v * 0.3, pn, 0.4, T + 0.03); a.inst('zheng', m, { v: v * 0.55, pan: pn, dur: 1.1 }); if (own && G.uWet.value > 0.3) for (let i = 0; i < 4; i++) a.drop(0.05, pn, T + 0.2 + Math.random() * 0.5, 0.2); }
    else if (k === 'reed') { a.rustle(v * 0.5, pn, 0.45); if (own) { kind = 'xiao'; a.inst('xiao', a.deg(d % 6 + 4), { v: v * 0.16, atk: 0.06, dur: 1, pan: pn }); } }
    else if (k === 'pine') { kind = 'yin'; a.rustle(v * 0.3, pn, 0.8); a.inst('yin', a.deg(d % 6 + 1), { v: v * 0.6, pan: pn }); if (G.uSnow.value > 0.4) dust(16, '#ffffff', { g: -1.6, s: 0.14 }); }
    else if (k === 'maple' || k === 'green' || k === 'bare') { kind = 'harp'; a.rustle(v * 0.3, pn, k === 'maple' ? 0.25 : 0.7); a.inst('harp', m, { v: v * 0.65, pan: pn }); if (k === 'maple') dust(12, '#ff8a40', { s: 0.18, life: 3.6, g: -0.5 }); else if (G.uSnow.value > 0.4) dust(12, '#ffffff', { g: -1.4, s: 0.13 }); }
    else if (k === 'rock') { kind = 'yin'; a.any('tap', 5, { v: v * 0.3, rate: 0.7, pan: pn }); a.inst('yin', a.deg(d), { v: v * 0.55, pan: pn }); }
    else if (k === 'lantern') { kind = 'bell'; a.inst('bell', m, { v: v * 0.36, pan: pn }); p.gl = 1; if (own) g.mem.lamp(p); }
    else if (k === 'house') { kind = 'yin'; a.any('tap', 5, { v: v * 0.35, rate: 0.55, pan: pn, lp: 2200 }); a.inst('yin', a.deg(d), { v: v * 0.6, pan: pn }); if (it.c) for (const l of it.c.lamps) if (Math.hypot(l.x - it.x, l.z - it.z) < 7) l.gl = 1; }
    else if (k === 'lamp') { kind = 'bell'; a.inst('bell', a.deg(d + 2), { v: v * 0.32, pan: pn }); dust(5, '#ffb060', { g: 0.3 }); }
    else if (k === 'float') { a.inst('zheng', m, { v: v * 0.95, pan: pn }); a.drop(0.05, pn, 0, 0.5); p.gl = 1; const an = Math.random() * 6.28; p.vx += Math.cos(an) * 0.5 + (p.x - g.boat.pos.x) * 0.02; p.vz += Math.sin(an) * 0.5; p.w += (Math.random() - 0.5) * 1.6; g.water.drop(p.x, p.z, 0.7, 0.5); if (own) { g.mem.float(p); } }
    else if (k === 'bottle') { kind = 'bell'; a.any('tap', 5, { v: v * 0.16, rate: 1.8, pan: pn }); a.inst('bell', m, { v: v * 0.2, pan: pn }); p.gl = 1; g.water.drop(p.x, p.z, 0.7, 0.4); }
    else if (k === 'paper') { kind = 'harp'; if (p.phrase && own) this.play(p.phrase, 0.42).catch(() => {}); else a.inst('harp', m, { v: v * 0.8, pan: pn }); a.any('rustle', 3, { v: v * 0.12, rate: 1.9, pan: pn }); p.gl = 1; p.w += (Math.random() - 0.5) * 2.6; p.vz -= 0.7; p.vx += (Math.random() - 0.5) * 0.8; g.water.drop(p.x, p.z, 0.6, 0.4); }
    else if (k === 'star') { kind = 'bell'; a.inst('bell', a.deg(d + 5), { v: v * 0.26, pan: pn }); a.inst('harp', a.deg(d + 5), { v: v * 0.3, pan: pn }); it.lit = 1; if (own) { if (this.lastStar && !this.lastStar.dead && this.lastStar !== it && now - this.lastStar.at < 9) this.links.push({ a: this.lastStar, b: it, t: 0 }); it.at = now; this.lastStar = it; } }
    else if (k === 'mate') { kind = 'bell'; a.inst('bell', m, { v: v * 0.2, pan: pn }); }
    else if (k === 'duck') { kind = 'zheng'; a.inst('zheng', m, { v: v * 0.45, pan: pn }); g.water.drop(p.x, p.z, 0.6, 0.45); }
    else if (k === 'turtle') { kind = 'yin'; a.any('tap', 5, { v: v * 0.2, rate: 0.9, pan: pn }); a.inst('yin', m, { v: v * 0.5, pan: pn }); }
    else if (k === 'leopard' || k === 'panda') { kind = 'yin'; a.inst('yin', m, { v: v * 0.55, pan: pn }); a.inst('harp', a.deg(d + 4), { v: v * 0.3, pan: pn, t: T + 0.2 }); }
    else if (k === 'person') { kind = 'xiao'; a.inst('xiao', a.deg(d), { v: v * 0.2, atk: 0.06, dur: 1.2, pan: pn }); }
    else if (k === 'temple') { kind = 'bell'; if (own) { a.bell(0.32, pn); g.pulse(g.boat.pos.x + 20, g.boat.pos.z - 10, { sp: 11, k: 0.2, d: 7 }); } }
    else if (k === 'pav') { kind = 'bell'; a.chime(a.deg(d + 5), v * 0.12, pn); a.inst('bell', m, { v: v * 0.3, pan: pn }); }
    it.on?.(v, own); if (k === 'star' || k === 'float' || k === 'lantern' || k === 'lamp' || own && k !== 'rock' && k !== 'house') g.hits.push([p.x, py + 0.2, p.z, Math.min(4, 1 + it.r * 1.1), k === 'peach' || k === 'lotus' ? '#ffa8c0' : k === 'star' ? '#c8dcff' : '#ffe0a0', (k === 'star' || k === 'float' ? 0.5 : 0.16) * v, 0]); if (own) this.remember(d, kind, p);
  }
  /** 水面：一声真的水响，底下衬一个很轻的琴音；越远越低 */
  water(p, v = 0.5) { this.g.wild?.shoal.scare(p.x, p.z, 4); const g = this.g, a = g.audio, d = clamp(Math.round(11 - p.distanceTo(g.boat.pos) / 4.2), 0, 11), pn = pan(g, p.x, p.z); g.water.drop(p.x, p.z, 0.75, 0.55); a.drop(0.3 * v, pn, 0, clamp(p.distanceTo(g.boat.pos) / 45)); a.inst('harp', a.deg(d), { v: v * 0.42, pan: pn, atk: 0.01 }); for (let i = 0; i < 5; i++) g.spark(p, { v: V3((Math.random() - 0.5) * 1.5, 1.7, (Math.random() - 0.5) * 1.5), s: 0.08, a: 0.5, life: 0.8, c: '#d8e8f4', g: -5 }); this.remember(d, 'harp', p); if (Math.random() < 0.2 && G.uSnow.value < 0.3) g.fish(p.x + (Math.random() - 0.5) * 7, p.z + (Math.random() - 0.5) * 7); }
  remember(d, kind, p) { this.quiet = 0; this.phr.push({ d, kind, t: this.g.time, p: V3(p.x, 0, p.z) }); if (this.phr.length > 24) this.phr.shift(); this.strayT = 14; }

  update(dt) {
    const g = this.g, b = g.boat.pos; swayer.update(dt); this.quiet += dt; if (this.phr.length && this.quiet > 2.1) { const q = this.phr; this.phr = []; if (q.length >= 4) this.fold(q); }
    // 舟身擦过的，自己也会响
    if (g.boat.speed > 0.7) for (const it of this.items) { const p = it.o || it, dz = p.z - b.z; if (dz > 5 || dz < -5 || it.kind === 'star') continue; const dx = p.x - b.x; if (dx > 5 || dx < -5 || p.y > 3 || g.time < it.cd) continue; if (Math.hypot(dx, dz) < it.r + 1.3) this.hit(it, 0.34); }
    // 没有人碰的时候，风会替你碰一下
    this.strayT -= dt; if (this.strayT <= 0 && g.mode === 'play') { this.strayT = 5 + Math.random() * 7; const c = this.near(46).filter(i => i.kind !== 'rock' && i.kind !== 'house' && i.kind !== 'temple'); if (c.length) this.hit(c[Math.random() * c.length | 0], 0.26); }
    for (const l of this.links) { l.t += dt; const A = l.a, B = l.b, k = Math.min(1, l.t * 2.4), al = Math.min(1, (16 - l.t) / 4); for (let i = 0; i <= 26 * k; i++) { const f = i / 26; g.aura.push([A.x + (B.x - A.x) * f, A.y + (B.y - A.y) * f, A.z + (B.z - A.z) * f, 1.5, '#bcd4ff', 0.42 * al]); } } this.links = this.links.filter(l => l.t < 16 && !l.a.dead && !l.b.dead);
  }
  /** 眼前能看见的 */
  near(R = 40) { const g = this.g, b = g.boat.pos, f = g.boat.fwd; return this.items.filter(it => { const p = it.o || it, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz); return d < (it.kind === 'star' ? 200 : R) && d > 4 && dx * f.x + dz * f.z > d * 0.25; }); }
  /** 一句弹完：近处的草木学着应一遍，然后折成纸船放进水里，由它漂走 */
  fold(q) {
    const g = this.g, pat = Array(16).fill(null), t0 = q[0].t; q.forEach(n => { const i = Math.round((n.t - t0) / 0.42); if (i < 16) pat[i] = n.d; }); if (pat.filter(x => x != null).length < 3) return; const ph = { k: q[q.length - 1].kind, p: pat };
    const ks = this.near(50).filter(i => i.kind !== 'rock' && i.kind !== 'house' && i.kind !== 'paper'); g.wait(0.6).then(() => this.play(ph, 0.3, i => (ks.length ? ks[(i * 7 + (g.time * 10 | 0)) % ks.length] : null))).catch(() => {});
    g.yr.learn(ph); g.life.paper(ph); g.save.phrases.push(ph); if (g.save.phrases.length > 40) g.save.phrases.shift(); g.persist(); g.count('phrase');
  }
  /** 奏一句；at(i) 指定由谁来响 */
  play(ph, v, at) { const g = this.g; let t = 0, i = 0, n = 0; return g.until(() => i >= 16, dt => { t += dt; while (i < 16 && t >= i * 0.42) { const d = ph.p[i]; if (d != null) { const it = at?.(n++); if (it && !it.dead) { it.cd = 0; this.hit(it, v, { deg: it.kind === 'star' ? d % 7 : d }); } else g.audio.inst(ph.k, g.audio.deg(d), { v: v * 0.6, pan: (Math.random() - 0.5) * 0.8 }); } i++; } }); }
}
