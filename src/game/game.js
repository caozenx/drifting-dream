import * as THREE from 'three';
import { Engine } from '../core/engine.js';
import { Input } from '../core/input.js';
import { view } from '../core/view.js';
import { G, NL } from '../core/glsl.js';
import { V3, C, TAU, clamp, lerp, damp, smooth, easeInOut, angDiff } from '../core/util.js';
import { Sky } from '../world/sky.js';
import { Water } from '../world/water.js';
import { Boat, STOVE } from '../world/boat.js';
import { makeGlow } from '../world/life.js';
import { Rain, Koi } from '../world/things.js';
import { SkyLanterns } from '../world/skylamp.js';
import { Stream } from '../world/stream.js';
import { terrain, height, sOf, way, hw, band, BRIDGE, SAND, L as LOOP } from '../world/river.js';
import { Audio } from '../audio/audio.js';
import { Env } from './env.js';
import { Touch } from './touch.js';
import { Journey } from './journey.js';
import { Wild, kin } from './wild.js';
import { Seasons } from './seasons.js';
import { Cave } from './cave.js';
import { dwellers } from '../world/dwell.js';
import { folkKin } from '../world/folk.js';
import { Chimes } from './chime.js';
import { Wonder } from './wonder.js';
import { UI } from './ui.js';
import { Almanac } from './almanac.js';
import { Memory } from './memory.js';
import { Bottles } from './bottle.js';
import { Letters } from './letter.js';
import { Post } from './post.js';
import { Years } from './years.js';
import { Company } from './company.js';
import { Together } from './together.js';
import { Scroll } from './scroll.js';
import { Moments } from './moments.js';

const KEY = 'manchuan-3', ABORT = Symbol('abort');
const VC = (v, c) => v.uVeilCol.value.set(c);

export class Game {
  /** 开场要造的东西很多：一段一段地造，每段之间让加载动画走一帧 */
  *load(canvas) {
    const e = this.engine = new Engine(canvas); this.scene = e.scene; this.cam = e.camera; yield;
    this.sky = new Sky(this.scene); this.water = new Water(e); yield; this.env = new Env(e, this.water); this.boat = new Boat(); yield* this.boat.build(this.scene); this.boat.cape.visible = false; yield;
    this.glow = makeGlow(1400); this.scene.add(this.glow.mesh); /* 进洞时也留着的：天、水、船、光点 */ this.core = new Set(this.scene.children); yield;
    this.audio = new Audio(); yield; this.input = new Input(canvas); this.input.onGrab = (x, y) => this.grabs(x, y); this.input.onDrag = () => { const m = this.mo; if (m.rising) this.input.orbY = this.camS.oy = 1.2; /* 已经在上头了，就从上头接着转 */ m.high = false; }; this.ui = new UI(this); yield;
    this.save = { guests: [], phrases: [], cnt: {}, s: null, loops: 0, music: true, vol: 0.8 }; try { Object.assign(this.save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* 无存储时照常游玩 */ } this.longer(); if (this.save.land && view.touch) this.ui.land(true); yield;
    this.alm = new Almanac(); this.mem = new Memory(this); this.mo = new Moments(this); this.sea = new Seasons(this); this.cave = new Cave(this); yield; this.bot = null; yield;
    this.time = 0; this.tasks = []; this.sparks = []; this.pulses = []; this.lights = []; this.aura = []; this.mode = 'title'; this.token = {}; this.hits = []; this.skyList = []; yield;
    this.rain = new Rain(e.mobile ? 900 : 2200); this.scene.add(this.rain.mesh); this.koi = new Koi(8); yield; this.scene.add(this.koi.mesh); this.skyL = new SkyLanterns(this.scene); yield;
    this.touch = new Touch(this); yield; this.save.guests = this.save.guests.filter(id => this.boat.guests[id]); this.save.guests.forEach(id => this.boat.welcome(id, true)); yield;
    this.stream = new Stream(this.scene, e.mobile, e.mobile ? { ahead: 270, behind: 60 } : {}); G.uFar.value = e.farBase = e.mobile ? 262 : 318; this.stream.ctx.compile = o => e.precompile(o); this.stream.ctx.prime = o => e.prime(o); this.stream.ctx.soon = () => this.soon(); this.stream.ctx.early = () => this.early(); this.stream.first = [...folkKin, ...kin, ...dwellers]; e.onPass = k => { if (k === 'refl') e.reflK = 1 - 0.1 * Math.round(3 * this.stream.dense); /* 分三小步变，不逐帧伸缩，倒影才不晃 */ this.stream.pass(k); }; this.stream.onAdd = c => { this.mem.adopt(c); this.touch.adopt(c); this.life.adopt(c); }; this.stream.onFree = c => { this.touch.drop(c); this.life.drop(c); }; yield;
    this.camS = { pos: V3(0, 6, 40), look: V3(0, 2, 0), yaw: 0, ox: 0, oy: 0, w: 0, shot: null }; this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(V3(0, 1, 0), 0); this.ctl = { steer: true, thr: 1 }; yield;
    this.lampLight = { p: V3(), c: C('#ff9a48'), k: 1.35, r: 5.5 }; this.lights.push(this.lampLight); for (const f of kin) { f(); yield; } this.life = new Journey(this); yield; this.wild = new Wild(this); yield; this.far = new Wonder(this); this.chimes = new Chimes(this); yield; this.post = new Post(this); this.bot = new Bottles(this); this.let = new Letters(this); this.yr = new Years(this); this.co = new Company(this); this.tog = new Together(this); this.roll = new Scroll(this); yield;
    this.audio.vol = this.save.vol; this.audio.musicOn = this.save.music; Object.assign(this.audio.lv, this.save.mix); yield;
    addEventListener('visibilitychange', () => { this.audio.suspend(document.hidden); this.keep(); });
    this.frame = this.frame.bind(this); yield;
  }
  get s() { return sOf(this.boat.pos.z); }
  /** 河后来加长过一段（沙漠）：旧存档里记着的下游位置跟着往后挪 */
  longer() { const S = this.save, mv = s => s >= SAND.s0 ? s + SAND.D : s; if (S.river === 2) return; if (S.s != null) S.s = mv(S.s); for (const m of S.moor || []) m.s = mv(m.s); S.lit = (S.lit || []).map(k => { const [a, b] = k.split(','); return `${mv(+a)},${b}`; }); S.afloat = (S.afloat || []).map(k => k >= SAND.s0 / 6 ? k + SAND.D / 6 : k); S.river = 2; }
  keep() { if (this.mode === 'play') { this.save.s = Math.round(this.s); this.persist(); } }
  persist() { try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch { /* 忽略 */ } }

  // ————— 协程工具 —————
  _task(check, onTick) { const tk = this.token; return new Promise((res, rej) => this.tasks.push({ check, onTick, res, rej, tk })); }
  wait(s) { let t = 0; return this._task(dt => (t += dt) >= s); }
  until(f, tick) { return this._task(dt => { tick?.(dt); return f(dt); }); }
  tween(d, f, ease = easeInOut) { let t = 0; return this._task(dt => { t = Math.min(1, t + dt / d); f(ease(t)); return t >= 1; }); }
  abort() { this.token = {}; const old = this.tasks; this.tasks = []; old.forEach(t => t.rej(ABORT)); }

  forever() { return this.until(() => false); }

  // ————— 起航与跳转 —————
  /** 把舟放到河上某处，眼前的景一次造好 */
  place(s, turn = 0) {
    if (this.mode !== 'title') this.engine.post.uWash.value = 0; const b = this.boat, z = -s; this.cave.reset(); this.sparks.length = 0; this.pulses.length = 0; this.hits = []; this.skyList = []; this.koi.f = []; G.uFlash.value = 0; b.maxSpeed = 7; b.place(way(z), z, Math.atan2(way(z + 6) - way(z - 6), 12) + turn); this.lane = 0; this.stream.fill(z); this.mo.reset(); this.life.reset(); this.far.reset(); this.wild.reset(); this.bot.reset(); this.let.reset(); this.co.reset(); this.yr.ps = null; this.env.natural(s); this.env.at(s); this.env.apply();
    const S = this.camS; S.yaw = b.yaw; S.ox = S.oy = 0; this.input.orbX = this.input.orbY = 0; S.shot = null; S.w = 0; b.update(0.001, this.time, { steer: null, thr: 0 }); this.snapCam(); this.water.clear(this.engine); this.water.update(0, b.pos.x, z); this.engine.precompile(this.scene); this.engine.rest(4000);
  }
  /** 平日里河一直连着，不会切换；只有自己在“游”里点了别处，才会隔着一层雾过去 */
  async go(s, { instant = false, turn = 0 } = {}) {
    s = +s || 0; this.abort(); const ui = this.ui, v = this.engine.post; ui.closeAll(); ui.hideTitle(); this.mode = 'load';
    try { VC(v, '#c9cfd2'); if (!instant) await this.tween(1.3, k => v.uVeil.value = Math.max(v.uVeil.value, k)); v.uVeil.value = 1; await this.wait(0.05); this.place(s, turn); await this.wait(0.05); this.play(); await this.tween(2.8, k => v.uVeil.value = 1 - k); await this.forever(); } catch (e) { if (e !== ABORT) throw e; }
  }
  play() { this.mode = 'play'; this.hold = false; this.away = 9; this.ui.hud(true); this.input.taps.length = 0; }
  /** 题名就写在晨雾里的河上；入梦，舟便从这里动身 */
  async title() {
    this.abort(); const ui = this.ui, v = this.engine.post; ui.closeAll(); ui.hud(false);
    try { if (v.uVeil.value < 1 && v.uWash.value < 0.99) await this.tween(1.3, k => v.uVeil.value = Math.max(v.uVeil.value, k)); this.mode = 'title'; this.alm.look(); v.uWash.value = 1; this.place(this.alm.start()); this.hold = true; await this.wait(0.1); v.uVeil.value = 0; /* 先是一片夜色：河带着本来的颜色从里头透出来 */ this.wait(3.6).then(() => ui.showTitle()).catch(() => {}); await this.tween(6.2, k => v.uWash.value = 1 - k); await this.forever(); } catch (e) { if (e !== ABORT) throw e; }
  }
  /** 走近才造的东西，趁标题画面造好、把着色程序备下，到跟前就不顿。先备小件：起点不远就有一片落花 */
  *soon() {
    const e = this.engine, L = this.yr.shades; if (!L.mesh) L.build(); yield; e.precompile(L.mesh); yield* e.prime(L.mesh); { const m = this.life.rafts.sample(); e.precompile(m); yield* e.prime(m); m.geometry.dispose(); this.leafM = m.material; /* 材质留着：程序才不会随最后一片落叶一起扔掉 */ }
  }
  *early() {
    const e = this.engine; yield* this.far.alp.early(); e.precompile(this.far.alp.g); yield* e.prime(this.far.alp.g); while (!this.cave.ok) { this.cave.make(2.5); yield; } yield* e.prime(this.cave.group);
  }
  begin() { this.ui.hideTitle(); this.play(); }
  /** 收船：船漂进雾里，颜色褪回墨，墨褪回纸，只剩一声琴 */
  async rest() {
    this.abort(); const ui = this.ui, v = this.engine.post, a = this.audio; this.keep(); this.persist(); ui.closeAll(); ui.hud(false); this.mode = 'rest'; v.uVeil.value = 0;
    try { this.wait(3.2).then(() => { if (a.on) { a.inst('zheng', a.deg(0), { v: 0.32, t: a.ctx.currentTime }); a.setSleep(0, 0.55); } }).catch(() => {}); await this.tween(6.5, k => { v.uWash.value = k; this.restK = k; }); a.setSleep(0, 1); await this.wait(0.6); ui.rested(true); await this.forever(); } catch (e) { if (e !== ABORT) throw e; } finally { ui.rested(false); a.setSleep(0, 0); this.restK = 0; }
  }

  // ————— 会发生的事 —————
  count(k, n = 1) { const c = this.save.cnt; c[k] = (c[k] || 0) + n; if (k === 'bloom' && c.bloom >= 7) this.welcome('petals'); }
  /** 有东西决定留在船上 */
  welcome(id) { if (!this.boat.welcome(id)) return; if (!this.save.guests.includes(id)) { this.save.guests.push(id); this.persist(); } const p = this.boat.guests[id].g.getWorldPosition(V3()); if (id === 'petals') p.y += 1.6; this.burst(p, 18, { c: '#ffe8b8', sp: 1.2, s: 0.2 }); const a = this.audio; if (!a.on) return; [5, 7, 8, 10].forEach((d, i) => a.inst('bell', a.deg(d), { t: a.ctx.currentTime + i * 0.2, v: 0.16 })); }
  bloom(h, s = 2.6) { if (h.go) return; h.go = true; const b0 = h.bloom; this.tween(s, k => { h.bloom = lerp(b0, 1, k); if (Math.random() < 0.3) this.spark(V3(h.x + (Math.random() - 0.5) * 5 * h.s, h.y + (2 + Math.random() * 4) * h.s, h.z + (Math.random() - 0.5) * 5 * h.s), { c: '#ffc8d8', s: 0.3, life: 3, g: -0.2 }); }).catch(() => {}); }
  /** 鱼跃：沿水深处横过去，出水轻、入水重 */
  fish(x, z, h = 0, s = 0) {
    if (G.uSnow.value > 0.3) return false; /* 天冷，鱼都沉在深处 */ const u = Math.random(), sn = this.s; s ||= u < 0.34 ? 0.18 + Math.random() * 0.14 : u < 0.6 ? 0.38 + Math.random() * 0.22 : 0.74 + Math.random() * 0.42; /* 小的、半大的、大鲤鱼混着来 */ h ||= Math.min(0.95, 0.22 + s * (0.55 + Math.random() * 0.35)); const kd = s > 0.7 ? [0, 0, 1, 2][Math.random() * 4 | 0] : [sn < 440 || (sn > 660 && sn < 1060) || (sn > 1330 && sn < 1530) ? [0, 0, 1, 2] : sn < 660 ? [2, 1, 0, 3] : [3, 3, 2, 1]][0][Math.random() * 4 | 0];
    const yaw = Math.random() * TAU, far = 1.4 + h * 1.6; for (const k of [0, 0.5, 1]) if (terrain.height(x - Math.sin(yaw) * far * k, z - Math.cos(yaw) * far * k) > -1.1) return false; const y = this.camS.yaw, pn = clamp(((x - this.boat.pos.x) * Math.cos(y) - (z - this.boat.pos.z) * Math.sin(y)) / 20, -0.75, 0.75), v = clamp(1.25 - Math.hypot(x - this.boat.pos.x, z - this.boat.pos.z) / 45, 0.2, 1);
    this.koi.leap(x, z, yaw, h, s, (k, p) => this.plunge(p.x, p.z, { m: s * s, h: k ? h : 0.1, out: !k, v, pan: pn, yaw }), kd); return true;
  }
  /** 一件东西落进水里。m 分量（小鱼 0.04，蛙 0.08，鸭 0.5，大鲤鱼 1 上下），h 落下来的高度，flat 身子摊得多平（入水尖的几乎没有水花）。
   *  轻的只一圈细纹；重的先压下一个坑，水再拱回来，荡出第二圈、第三圈，溅起的水珠又一颗颗落下 */
  plunge(x, z, { m = 0.3, h = 0.5, flat = 0.6, out = false, v = 1, pan = 0, yaw = null } = {}) {
    const W = this.water, r = Math.cbrt(m), e = Math.sqrt(Math.max(0.05, h)) * (out ? 0.45 : 1), E = clamp(e * (0.35 + 0.9 * r)) * (0.45 + 0.8 * flat), R = Math.random; W.drop(x, z, 0.16 + 0.62 * r, 0.16 + 1.15 * E * r + 0.1 * E);
    if (yaw != null && r > 0.5) W.drop(x - Math.sin(yaw) * 0.45 * r, z - Math.cos(yaw) * 0.45 * r, 0.3 * r + 0.1, 0.5 * E); /* 身子长的，头尾各压一处 */
    if (!out && r > 0.55) for (let i = 1; i <= (r > 0.85 ? 2 : 1); i++) this.wait(0.17 * i + 0.12 * r).then(() => W.drop(x, z, (0.24 + 0.34 * r) * (1 - 0.22 * i), 0.62 * E * r / i)).catch(() => {});
    if (v > 0.05) { const n = Math.round((out ? 2 : 3) + 30 * E * r * flat), p = V3(x, 0.05, z); this.burst(p, n, { c: '#dcebf5', sp: 0.5 + 2.1 * E + 0.5 * r, g: -7.5, s: 0.05 + 0.06 * r, life: 0.3 + 0.65 * E, a: 0.6 });
      if (!out && r > 0.6) for (let i = 0; i < 5; i++) this.spark(p, { v: V3((R() - 0.5) * 0.5, 2 + 2.4 * E * R(), (R() - 0.5) * 0.5), g: -7.5, s: 0.1 * r, life: 0.75, a: 0.7, c: '#e8f2f8', drag: 0.2 });
      if (!out && E * r > 0.22) for (let i = 0, k = 3 + 7 * r * E | 0; i < k; i++) this.wait(0.3 + 0.45 * R()).then(() => { const a = R() * TAU, q = 0.5 + R() * 1.5 * r; W.drop(x + Math.cos(a) * q, z + Math.sin(a) * q, 0.14 + 0.07 * R(), 0.14 + 0.12 * R()); }).catch(() => {}); }
    const a = this.audio; if (out) { a.drop((0.07 + 0.12 * r) * v, pan, 0, clamp(0.3 + 0.6 * r)); return; } if (r < 0.42) a.drop((0.1 + 0.3 * E) * v, pan, 0, 0.15 + r); else a.splash((0.1 + 0.55 * E * r) * v, clamp(r * (0.55 + 0.5 * E)), pan); if (r > 0.8 && a.on) a.drop(0.12 * v, pan, a.ctx.currentTime + 0.32, 1);
  }
  flash(k) { let t = 0; this.until(() => t > 0.9, dt => { t += dt; G.uFlash.value = k * Math.max(0, Math.exp(-t * 7) + 0.7 * Math.exp(-Math.pow((t - 0.22) * 16, 2))); if (t > 0.9) G.uFlash.value = 0; }).catch(() => { G.uFlash.value = 0; }); }
  /** 流星：一路落向天边，越低越淡，没到地上就化进夜色里 */
  meteor() {
    const b = this.boat.pos, y = this.camS.yaw + (Math.random() - 0.5) * 1.1, D = 170, sd = Math.random() < 0.5 ? -1 : 1, w = 75 + Math.random() * 45, cx = Math.cos(y) * sd, cz = -Math.sin(y) * sd, y0 = 72 + Math.random() * 38, T = 1.7 + Math.random() * 0.5, s = V3(b.x - Math.sin(y) * D - cx * w * 0.45, y0, b.z - Math.cos(y) * D - cz * w * 0.45), e = V3(s.x + cx * w, 1, s.z + cz * w), N = 34, L = 0.3; let t = 0;
    const a = this.audio, d0 = 8 + (Math.random() * 5 | 0); if (a.on) for (let i = 0; i < 4; i++) a.inst('harp', a.deg(d0 - i), { t: a.ctx.currentTime + i * 0.11, v: 0.09, pan: sd * (i * 0.2 - 0.3) });
    this.until(() => t > T * (1 + L), dt => { t += dt; const h = t / T; for (let i = 0; i < N; i++) { const k = h - i / N * L; if (k < 0) break; if (k > 1) continue; const q = 1 - i / N, low = 1 - smooth(0.42, 0.96, k), f = q * low * smooth(0, 0.08, k); if (f < 0.01) continue; this.aura.push([lerp(s.x, e.x, k), lerp(s.y, e.y, k), lerp(s.z, e.z, k), (i ? 2.6 : 5.4) * (0.35 + 0.65 * q * (0.4 + 0.6 * low)), i < 4 ? '#ffffff' : '#a8c8ff', f * q * 0.9]); } }).catch(() => {});
  }
  /** 雪落在船上、雨打在船上：下得大才厚、才透；停了慢慢化、慢慢干。忽然换了地方就直接到位 */
  settle(dt, s) {
    const c = this.env.cur, W = this.wx2 ??= { on: 0, d: 0, s }, f = Math.max(0, (c.flake - 0.1) / 0.9), R = this.cave?.on ? 0 : c.rain, a = Math.max(f > 0.04 ? Math.min(1, 0.2 + 0.9 * f) : 0, 0.3 * smooth(0.35, 0.9, c.snow), 0.24 * this.far.roof(s, c)), b = R > 0.03 ? Math.min(1, 0.3 + 1.05 * R) : 0;
    if (!W.ok || Math.abs(s - W.s) > 25 && Math.abs(s - W.s) < LOOP - 25) { W.on = a; W.d = Math.max(b, c.wet * 0.6 * (1 - a)); W.ok = 1; } else { W.on += clamp(a - W.on, -dt / 75, dt * (0.006 + f / 26)); W.d += clamp(b - W.d, -dt / 70, dt * (0.02 + R / 9)); } W.s = s;
    G.uRoof.value = W.on; G.uDamp.value = W.d;
  }
  skyLamp(x, y, z, s = 1.25 + Math.random() * 0.55, v = 0.9 + Math.random() * 0.8) { const l = { x, y, z, s, v, k: this.skyL.pick(), d: Math.random() < 0.5 ? -1 : 1, o: 0, rx: 0, rz: 0, ph: Math.random() * TAU, g: 0, y0: y }; this.skyList.push(l); l.it = this.touch.add({ kind: 'lamp', o: l, x, y, z, r: s * 1.1, deg: Math.random() * 9 | 0, on: () => { l.v += 1.6; } }); }

  // ————— 通用小物 —————
  spark(p, o = {}) { if (this.sparks.length < 700) this.sparks.push({ p: p.clone(), v: o.v || V3(), life: o.life || 2, t: 0, s: o.s || 0.5, c: C(o.c || '#ffd890'), a: o.a ?? 1, g: o.g || 0, drag: o.drag ?? 0.6, tw: Math.random() * TAU }); }
  burst(p, n = 24, o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, u = Math.random() * 0.9 + 0.1, sp = (o.sp || 3) * (0.3 + Math.random()); this.spark(p, { ...o, v: V3(Math.cos(a) * sp * Math.sqrt(1 - u * u) * 1.2, u * sp, Math.sin(a) * sp * Math.sqrt(1 - u * u) * 1.2), life: (o.life || 2.4) * (0.5 + Math.random()), s: (o.s || 0.4) * (0.5 + Math.random()) }); } }
  pulse(x, z, o = {}) { this.pulses.push({ x, z, r: o.r || 0, sp: o.sp || 16, k: o.k || 1, t: 0, d: o.d || 9 }); if (this.pulses.length > 4) this.pulses.shift(); }
  light(p, c, k = 1, r = 5) { const l = { p, c: C(c), k, r }; this.lights.push(l); return l; }

  // ————— 控制 —————
  ground(x, y) { this.ray.setFromCamera(new THREE.Vector2(x / view.w * 2 - 1, -(y / view.h) * 2 + 1), this.cam); const r = this.ray.ray; if (r.direction.y > -0.02) { const d = V3(r.direction.x, 0, r.direction.z).normalize(); return r.origin.clone().addScaledVector(d, 120).setY(0); } const p = V3(); r.intersectPlane(this.plane, p); return p; }
  /** 船尾走过的路，每三米多记一点：荷花照着它一株一株慢慢立起来 */
  track(t) { const b = this.boat, T = G.uTrk.value, x = b.pos.x - b.fwd.x * 3.4, z = b.pos.z - b.fwd.z * 3.4; if (Math.hypot(T[0].x - x, T[0].y - z) > 20) for (const q of T) q.set(x, z, t - 99); else if (Math.hypot(T[1].x - x, T[1].y - z) > 3.4) { const l = T.pop(); T.unshift(l); } T[0].set(x, z, t); }
  steering(dt) {
    let steer = null, thr = 0, helm = 0; const I = this.input, b = this.boat; this.away = (I.act && !this.brush) || I.axis().some(q => Math.abs(q) > 0.04) ? 0 : (this.away || 0) + dt;
    if (this.mo.at) return { steer, thr: this.mo.at.t < this.mo.at.T ? 0.12 : 0 }; const up = I.grab > 0; if (up) this.away = 9; /* 手在船上时，船自己走 */ if (this.mode !== 'play' || this.ui.modal && this.away < 0) return { steer, thr }; const own = this.away === 0; if (!(I.hold && I.p.size === 1)) this.aim = null;
    if (!this.hold && !I.act) { const q = this.cave.lead(this.away); if (q) { this.lane = 0; return q; } }
    let [h, v] = I.axis(); if (Math.abs(h) < 0.04) h = 0; if (Math.abs(v) < 0.04) v = 0;
    const v0 = this.v0; this.v0 = v; if (h || v) { helm = h; steer = b.yaw; /* 只打方向时保持原来的船速，弯才匀 */ if (v > 0.3 && !(v0 > 0.3) && this.away === 0 && b.speed < 5) { /* 一按就先摇一把：听得见，也看得见 */ if (b.speed >= 0) b.speed += 0.5; if (this.time - (this.v1 || 0) > 0.8) { this.v1 = this.time; b.rowing = Math.max(b.rowing, 0.8); this.audio.oar(0.07, 0.1); } } thr = v > 0 ? lerp(0.45, 1, v) : v < -0.15 ? v : clamp(b.speed / b.maxSpeed, 0.42, 1); }
    else if (!up && !I.grab && I.hold && I.p.size === 1 && !this.brush && this.heldT > 0.2 && !this.ui.modal) { /* 指哪往哪：方向在按下时定住，手指挪动才改，镜头转动不算 */ const A = this.aim; if (!A || Math.hypot(I.x - A.x, I.y - A.y) > 5) { const p = this.ground(I.x, I.y), dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz); this.aim = { x: I.x, y: I.y, yaw: d > 3 ? Math.atan2(-dx, -dz) : null, thr: clamp((d - 2) / 7, 0.6, 1) /* 远近差不多快；只有贴着船按才慢些 */ }; } if (this.aim.yaw != null) { steer = this.aim.yaw; thr = this.aim.thr; } }
    else if (this.hold || I.act && !up) thr = 0;
    else if (this.away > 2.2 || b.speed < 2.6 && this.away > 0.7) { // 放手：随水走
      thr = 2.9 / b.maxSpeed; const dir = Math.atan2(way(b.pos.z - 6) - way(b.pos.z - 18), 12); if (Math.abs(angDiff(b.yaw, dir)) > 0.12) this.lane = b.pos.x - way(b.pos.z); /* 先把船头摆顺，摆顺时在哪就算哪，不往回拐 */
      const z = b.pos.z - 30, br = band(sOf(z), BRIDGE - 20, BRIDGE + 20, 50), m = Math.max(0, hw(z) * 0.5 - 2) * (1 - br), tx = way(z) + clamp(this.lane, -m, m);
      const df = angDiff(b.yaw, Math.atan2(b.pos.x - tx, 30)), mx = clamp(Math.abs(df) * 0.7, 0.3, 0.8); /* 偏得多就转快些，快顺了再慢下来 */ const s0 = b.yaw + clamp(df, -mx, mx), fw = b.fwd; steer = this.dodge(s0); /* 回正慢慢来；前头有石头、快到岸边时才照常转 */ const soft = steer === s0 && Math.max(height(b.pos.x + fw.x * 9, b.pos.z + fw.z * 9), height(b.pos.x + fw.x * 16, b.pos.z + fw.z * 16)) < -0.9; return { steer, soft, thr: I.space ? 0 : thr * this.ctl.thr * this.tog.pace() }; } // 停在哪条水道上，就沿着它与河岸平行地往前走
    this.lane = b.pos.x - way(b.pos.z);
    if (I.act && I.space) thr = 0; return { steer, helm, thr: thr * this.ctl.thr, own };
  }
  dodge(steer) { const b = this.boat; for (const c of this.stream.near()) for (const q of c.block) { const ex = q.x - b.pos.x, ez = q.z - b.pos.z; if (ez < 0 && ez > -18 && Math.abs(ex) < q.r + 3.2) steer += (ex > 0 ? 0.45 : -0.45) * smooth(-18, -9, ez); } return steer; }
  cast(x, y) { this.ray.setFromCamera(new THREE.Vector2(x / view.w * 2 - 1, -(y / view.h) * 2 + 1), this.cam); return this.ray.ray; }
  /** 船上的东西，先于岸上的 */
  /** 手按在船身上了没有：沿船身取三点 */
  grabs(x, y) { if (this.mode !== 'play' || this.ui.modal || this.mo.sl) return false; const r = this.cast(x, y), b = this.boat; return [-2.4, 0, 2.4].some(k => r.distanceToPoint(V3(b.pos.x + b.fwd.x * k, 0.9 + b.lift, b.pos.z + b.fwd.z * k)) < 1.5); }
  onBoat(ray) {
    const b = this.boat, a = this.audio, W = (x, y, z) => V3(x, y, z).applyMatrix4(b.tilt.matrixWorld), S = []; const add = (p, r, f) => { const d = ray.distanceToPoint(p); if (d < r) S.push([d / r, f, p]); }; const D = n => a.deg(n), one = (k, d, v) => { a.inst(k, D(d), { v }); this.touch.remember(d, k, b.pos); };
    add(b.cat.getWorldPosition(V3()).add(V3(0, 0.15, 0)), 0.4, p => { a.purr(); b.pet.pet(); this.count('pet'); this.persist(); for (let i = 0; i < 10; i++) this.spark(p, { v: V3(Math.random() - 0.5, 1 + Math.random(), Math.random() - 0.5), c: '#ffb8a8', s: 0.22, life: 1.8 }); });
    add(b.lampPos, 0.42, p => { one('bell', 5 + Math.floor(Math.random() * 4), 0.3); this.burst(p, 10, { c: '#ffb060', sp: 1.2, s: 0.18 }); this.lampLight.k = 3; this.co.glow(); }); add(W(0, 0.46, -1.75), 0.5, () => { a.gliss(Math.random() < 0.5, 10, 0.26, 'zheng'); }); add(W(0.35, 0.55, -2.88), 0.26, p => { a.drop(0.2, 0, 0, 0.3); a.chime(D(9), 0.06); for (let i = 0; i < 6; i++) this.spark(p, { v: V3(0, 0.7 + Math.random() * 0.4, 0), c: '#e8f0f0', s: 0.3, life: 2.4, a: 0.4 }); });
    add(b.tilt.localToWorld(this.yr.ip.clone().add(V3(0, 0.1, 0))), 0.17, () => this.ui.incense()); { const i = this.save.gifts.length; if (i) add(W(0.495, 0.12, 2.555), 0.24, () => { a.any('tap', 5, { v: 0.1, rate: 1.5 }); one('harp', 4 + i % 5, 0.25); }); } add(W(STOVE[0], 0.35, STOVE[1]), 0.24, () => { this.mo.stove(); }); add(W(0, 2.05, 2.9), 0.42, () => { a.clack(0.12); one('yin', 3 + (Math.random() * 4 | 0), 0.3); });
    const Gs = b.guests, now = () => a.ctx?.currentTime || 0, voice = { snowman: () => one('bell', 8, 0.2), leaf: () => { a.leafDrop(0.8, 0.3); one('harp', 4, 0.3); }, umbrella: () => { for (let i = 0; i < 6; i++) a.leafDrop(0.3 + Math.random() * 0.4, 0.2, 0, now() + i * 0.09); }, star: p => { one('bell', 10, 0.24); a.drop(0.12, 0, now() + 3.3, 0.3); this.starT = 0; this.burst(p, 8, { c: '#ffe8a8', sp: 0.8, s: 0.12 }); } };
    for (const id in voice) if (Gs[id].on && Gs[id].k > 0.5) add(Gs[id].g.getWorldPosition(V3()), { umbrella: 0.75, leaf: 0.5 }[id] || 0.32, p => { Gs[id].j = 1; voice[id](p); });
    if (!S.length) return false; S.sort((x, y) => x[0] - y[0]); S[0][1](S[0][2]); return true;
  }
  handleTaps(dt) {
    const I = this.input, T = this.touch; if (this.ui.modal || (this.mode !== 'play' && this.mode !== 'title')) { I.taps.length = 0; this.px = null; return; }
    for (const t of I.taps.splice(0)) { const ray = this.cast(t.x, t.y); if (this.onBoat(ray)) continue; const it = T.pick(ray); const p = ray.direction.y < -0.02 ? this.ground(t.x, t.y) : null, dw = p ? p.distanceTo(ray.origin) : 1e9; if (it && (it.o || it) && ray.origin.distanceTo(V3((it.o || it).x, (it.o || it).y, (it.o || it).z)) < dw + 6) { T.hit(it, 0.62, { own: true }); T.last = it; } else if (p && dw < 95) T.water(p); }
    // 按下后先动，是拂；先停，是行舟
    if (I.grab === 2) { this.brush = false; this.px = null; return; } /* 转视角时不拂响东西 */
    if (I.hold && I.p.size === 1) { const q = [...I.p.values()][0]; if (this.pid !== q.t) { this.pid = q.t; this.heldT = 0; this.brush = this.ctl.brush || false; this.px = [I.x, I.y]; } this.heldT += dt; if (!I.grab && this.heldT < 0.3 && Math.hypot(I.x - q.sx, I.y - q.sy) > 16) this.brush = true; } else { this.brush = false; this.heldT = 0; if (!I.p.size && I.idle > 0.4) this.px = null; }
    const x = I.hold ? I.x : I.hx, y = I.hold ? I.y : I.hy; if (!this.px) { this.px = [x, y]; return; } const [ox, oy] = this.px, L = Math.hypot(x - ox, y - oy); if (L < 3) return; this.px = [x, y]; if (!I.hold && this.engine.mobile) return; const n = Math.min(5, Math.ceil(L / 26));
    for (let i = 1; i <= n; i++) { const it = T.pick(this.cast(ox + (x - ox) * i / n, oy + (y - oy) * i / n), 60); if (it !== T.last) { T.last = it; if (it) T.hit(it, I.hold ? (this.brush ? 0.52 : 0.3) : 0.16, { own: I.hold && this.brush }); } }
    if (this.brush && I.hold && L > 5) { const r = this.cast(x, y); if (r.direction.y < -0.05) { const p = this.ground(x, y); if (p.distanceTo(this.boat.pos) < 95) { this.water.drop(p.x, p.z, 0.5, 0.14); this.swept = (this.swept || 0) + L; if (T.last) this.swept = 0; else if (this.swept > 62) { this.swept = 0; T.water(p, 0.32); } } } }
  }
  // ————— 相机 —————
  camTarget(dt) {
    const b = this.boat, asp = this.cam.aspect, port = smooth(1.15, 0.6, asp); const S = this.camS; const I = this.input; const nb = smooth(9, 20, Math.abs(sOf(b.pos.z) - BRIDGE)), mx = lerp(0.3, 4, nb); /* 过桥洞时收着些，镜头不撞石头 */ const gr = S.gr = damp(S.gr || 0, I.grab === 2 ? 1 : 0, I.grab === 2 ? 14 : 2.2, dt), fo = 3 + 3 * nb + 22 * nb * (I.grab === 2 ? gr : 0); /* 手拖着的时候镜头紧跟着手，松开才慢下来 */ this.engine.calm = I.grab === 2; S.ox = damp(S.ox, clamp(I.orbX, -mx, mx), fo, dt); S.oy = damp(S.oy, Math.min(I.orbY, this.cave.u > -14 ? 0.5 : lerp(0.12, 2, nb)), fo, dt); if (I.back) { I.orbX = damp(I.orbX, 0, 1.5, dt); I.orbY = damp(I.orbY, 0, 1.5, dt); if (Math.hypot(I.orbX, I.orbY) < 0.003) { I.orbX = I.orbY = 0; I.back = false; } } else if (b.speed > 2 && !I.p.size) { I.orbX = damp(I.orbX, 0, 0.35, dt); I.orbY = damp(I.orbY, 0, 0.35, dt); } if (Math.abs(I.orbX) > Math.PI) { const k = Math.sign(I.orbX) * TAU; I.orbX -= k; S.ox -= k; }
    S.yaw += b.turn * dt * 0.8; /* 船一转镜头同时转，不慢半拍 */ S.yaw += angDiff(S.yaw, b.yaw) * (1 - Math.exp(-2.3 * dt)); let y = S.yaw + S.ox, /* 正对船尾：船居中、不歪 */ el = clamp(0.235 + S.oy + port * 0.03, 0.03, 1.42), hi = smooth(0.75, 1.4, el), D = (1 + 0.5 * hi) * lerp(13.5, 16.5, port) * I.zoom * (1 + b.speed * 0.008); const [bD, bE, bL] = this.mo.breath(); el = clamp(el + bE, 0.035, 1.42); D *= bD; const p = V3(b.pos.x + Math.sin(y) * Math.cos(el) * D, 1.6 + Math.sin(el) * D + b.lift, b.pos.z + Math.cos(y) * Math.cos(el) * D); const T = terrain; if (!(this.cave.u > -12)) { for (let i = 0; i < 6; i++) { let over = 0; for (const f of [1, 0.75, 0.5]) over = Math.max(over, T.height(lerp(b.pos.x, p.x, f), lerp(b.pos.z, p.z, f)) + 1.3 - lerp(2, p.y, f)); if (over <= 0) break; p.x = lerp(p.x, b.pos.x, 0.12); p.z = lerp(p.z, b.pos.z, 0.12); p.y += Math.min(over, 0.9); } }
    const la = 7 - 5.6 * hi, l = V3(b.pos.x - Math.sin(y) * la, (2.3 + port * 0.4) * (1 - 0.8 * hi) + b.lift + bL, b.pos.z - Math.cos(y) * la); /* 船始终在画面正中 */ return { p, l, fov: lerp(47, 63, port) };
  }
  snapCam() { this.camS.fp = null; this.updateCam(0.001); }
  updateCam(dt) {
    const S = this.camS, t = this.time, c = this.camTarget(dt); S.fp ??= c.p.clone(); S.fl ??= c.l.clone(); if (this._snap !== S.fp) { this._snap = S.fp; S.fl.copy(c.l); } const gk = 24 * (S.gr || 0); S.fp.lerp(c.p, 1 - Math.exp(-(3.2 + gk) * dt)); if (this.boat.lift > 0.5) S.fp.y = c.p.y; S.fl.lerp(c.l, 1 - Math.exp(-(3.5 + gk) * dt)); S.fl.y = c.l.y;
    const want = S.shot ? 1 : 0; S.w = S.shotK ? damp(S.w, want, S.shotK, dt) : want; let p = S.fp.clone(), l = S.fl.clone(), fov = c.fov; const s = S.shot || S.lastShot; if (s && S.w > 0.001) { const q = typeof s === 'function' ? s(t, dt) : s; p.lerp(q.p, S.w); l.lerp(q.l, S.w); fov = lerp(fov, q.fov || fov, S.w); if (S.shot) S.lastShot = S.shot; }
    const TT = terrain; if (!this.cave.cam(p, l)) p.y = Math.max(p.y, Math.min(TT.height(p.x, p.z), 14) + 1.4);
    p.x += Math.sin(t * 0.31) * 0.09; p.y += Math.sin(t * 0.43) * 0.07; this.cam.position.copy(p); this.cam.up.set(0, 1, 0); this.cam.lookAt(l); if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }
  shot(s, k = 0.8) { this.camS.shotK = k; this.camS.shot = s; if (!s) this.camS.shotK = k; }

  // ————— 主循环 —————
  step(dt) {
    this.time += dt; const t = this.time; G.uTime.value = t; this.aura = [];
    const ts = this.tasks; this.tasks = []; for (const k of ts) { if (k.tk !== this.token) { k.rej(ABORT); continue; } let done = false; try { done = k.check(dt); } catch (e) { k.rej(e); continue; } if (done) k.res(); else this.tasks.push(k); }
    const b = this.boat, cv = this.cave; { const T = this.touch, I = T.items; if (cv.on) T.items = cv.its; this.handleTaps(dt); if (T.items === cv.its) T.items = I; } this.blk = []; for (const c of this.stream.near()) { if (Math.abs(c.z0 - 30 - b.pos.z) < 60) this.blk.push(...c.block); for (const f of c.tick) f(t); }
    b.update(dt, t, { ...this.steering(dt), terrain, water: this.water, drift: 0, blockers: this.blk }); G.uHull.value.set(b.pos.x, b.pos.z, b.yaw, b.lift < 0.5 ? 1 + clamp(Math.abs(b.speed) / 2.2) : 0); this.track(t); b.onBeat ??= (sd, T) => { /* 声音跟着橹走：往外推重一点，往回带轻一点；刚按下那一声还没散就不叠 */ if (this.mode !== 'play' || this.time - (this.v1 || -9) < 0.9) return; this.audio.oar((sd > 0 ? 0.12 : 0.085) * (0.85 + 0.3 * Math.random()) * (this.away > 3 ? 0.6 : 1) * (0.55 + 0.45 * clamp(Math.abs(b.speed) / 5)) * clamp(b.rowing * 1.2), 0.08 + sd * 0.1, false, clamp(T, 0.8, 2.6)); };
    const s = this.s; if (this.ps > LOOP - 60 && s < 60 && this.mode === 'play') { this.save.loops++; this.yr.lap(); this.roll.lap(); this.keep(); } this.ps = s; this.alm.update(dt, this); if (this.mode === 'play') this.chimes.update(dt, s); if (this.mode === 'play') this.env.tick(dt, s); this.env.at(s, this.alm.show); this.alm.env(this.env.cur); this.sea.update(dt, t, s, this.env.cur); this.yr.env(this.env.cur); this.mo.env(this.env.cur); cv.env(this.env.cur); this.far.env(this.env.cur, s, dt); this.env.apply(); this.settle(dt, s); this.stream.update(b.pos.z, this.manual && !this.real ? 30 : 2.6); this.stream.warm(this.mode === 'title', this.engine.post.uVeil.value > 0.6 ? 14 : 6); this.water.update(dt, b.pos.x, b.pos.z); this.life.update(dt, t, s); this.far.update(dt, t, s); this.wild.update(dt, t, s); this.bot.update(dt, t); this.let.update(dt, t); this.yr.update(dt, t, s); this.co.update(dt, t); this.tog.update(dt, t); this.mo.update(dt, t, s); cv.tick(dt, t, s); if ((this.keepT = (this.keepT || 0) + dt) > 8) { this.keepT = 0; this.keep(); }
    for (const l of this.skyList) { l.y += l.v * dt; l.v = damp(l.v, 1.35, 0.2, dt); /* 越高风越大，顺着风斜斜地飘；刚放手时还软着，慢慢鼓起来 */ const A = G.uAir.value, h = 0.25 + 0.55 * smooth(4, 40, l.y); l.x += (Math.sin(t * 0.4 + l.ph) * 0.35 + A.x * h) * dt; l.z += (A.y * h * 0.5 - 0.3) * dt; l.o = smooth(-0.6, 3, l.y - l.y0) * smooth(112, 92, l.y); l.g = (0.55 + 0.45 * smooth(0, 4, l.y - l.y0)) * smooth(110, 70, l.y); l.rz = Math.sin(t * 0.63 + l.ph) * 0.075 - A.x * 0.05; l.rx = Math.sin(t * 0.47 + l.ph * 1.7) * 0.06 + A.y * 0.04; } if (this.skyList.some(l => l.y > 110)) { this.skyList = this.skyList.filter(l => { if (l.y < 110) return true; l.it.dead = true; return false; }); this.touch.sweep(); }
    this.skyL.set(this.skyList, t); this.koi.update(dt, t); this.touch.update(dt); this.rain.update(b.pos, null, dt, this.env.wx.air * 0.55 + 0.5 * (this.life.gA || 0)); this.engine.shC.set(b.pos.x, 0, b.pos.z).addScaledVector(b.fwd, 15);
    this.hits = this.hits.filter(h => (h[6] += dt) < 1.4); for (const h of this.hits) this.aura.push([h[0], h[1], h[2], h[3] * (1 + h[6] * 0.7), h[4], h[5] * Math.pow(1 - h[6] / 1.4, 2) * Math.min(1, h[6] * 14 + 0.3)]); if (b.guests.star.on) { /* 星子歇在碗里，白天只一点微光；碰一下，它浮起来绕一圈，再落回水里 */
      const N = this.env.cur.night, u = this.starT == null ? 1 : Math.min(1, (this.starT += dt) / 3.4), up = Math.sin(u * Math.PI) ** 1.3, w = u * 11, K = b.guests.star.k, p = b.tilt.localToWorld((this._st ??= V3()).copy(b.guests.star.g.position).add(V3(0.17 * up * Math.sin(w), 0.085 + 0.62 * up, 0.17 * up * Math.cos(w)))); if (u >= 1) this.starT = null; this.aura.push([p.x, p.y, p.z, (0.26 + 0.04 * Math.sin(t * 2.1) + 0.2 * up) * (0.75 + 0.35 * N), '#ffe8b0', K * (0.3 + 0.55 * N + 0.5 * up)]); }
    this.lampLight.k = damp(this.lampLight.k, Math.max(lerp(0.05, 1.35, G.uNight.value ** 1.6), 1.3 * this.yr.k), 1.2, dt);
    // 光
    this.lampLight.p.copy(b.lampPos); const gf = b.gs || 0, fl = (0.93 + 0.07 * Math.sin(t * 7.3) * Math.sin(t * 3.1)) * (1 - gf * (0.22 + 0.16 * Math.sin(t * 13.1) * Math.sin(t * 5.7))); const L = this.lights.filter(l => l.k > 0.01).map(l => ({ l, d: l.p.distanceToSquared(this.cam.position) / (l.k * l.r) })).sort((a, z) => a.d - z.d); for (let i = 0; i < NL; i++) { const l = L[i]?.l; if (l) { G.uPL.value[i].set(l.p.x, l.p.y, l.p.z, l.r); G.uPC.value[i].copy(l.c).multiplyScalar(l.k * fl); } else G.uPC.value[i].setRGB(0, 0, 0); } { /* 所有灯合起来照得到的范围：圈外的像素不必算灯 */ const B = G.uPB.value, U = L.slice(0, NL); let x = 0, y = 0, z = 0, R = 0; for (const { l } of U) { x += l.p.x; y += l.p.y; z += l.p.z; } const n = U.length || 1; x /= n; y /= n; z /= n; for (const { l } of U) R = Math.max(R, Math.hypot(l.p.x - x, l.p.y - y, l.p.z - z) + 7 * l.r); B.set(x, y, z, R * R); }
    this.pulses = this.pulses.filter(p => p.t < p.d); for (let i = 0; i < 4; i++) { const p = this.pulses[i]; if (p) { p.t += dt; p.r += p.sp * dt; G.uPulse.value[i].set(p.x, p.z, p.r, p.k / (1 + (p.r / 9) ** 2) /* 越往外越弱，十来米就看不见了 */ * smooth(0, 0.3, p.t) * smooth(p.d, p.d * 0.5, p.t)); } else G.uPulse.value[i].w = 0; }
    // 光点
    const g = this.glow; g.begin(); const lp = b.lampPos; g.put(lp.x, lp.y, lp.z, 3.6, 3.6, 0, 1, 0.55, 0.2, 0.42 * fl * this.lampLight.k / 1.35); const cc = this._c ??= new THREE.Color(); for (const [x, y, z, s2, c, a] of this.aura) { cc.set(c); g.put(x, y, z, s2, s2, 0, cc.r, cc.g, cc.b, a); }
    this.sparks = this.sparks.filter(q => (q.t += dt) < q.life); for (const q of this.sparks) { q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.v.y += q.g * dt; q.p.addScaledVector(q.v, dt); q.p.x += Math.sin(t * 1.7 + q.tw) * 0.2 * dt; const a = Math.min(1, q.t * 6) * (1 - q.t / q.life); g.put(q.p.x, q.p.y, q.p.z, q.s, q.s, 0, q.c.r, q.c.g, q.c.b, q.a * a * 1.6); } this.skyL.halo(g, this.skyList, this.cam.position); cv.halo(g, t); this.life.halo(g, t); g.end();
    this.updateCam(dt); this.audio.tick(dt); this.ui.tick(dt, t);
  }
  frame(now) {
    if (this.manual) return; requestAnimationFrame(this.frame); const raw = now - (this.lastT || now); this.lastT = now; const r0 = Math.min(raw / 1000, 0.05); /* 步长对齐屏幕刷新：这一帧隔了几格就走几格的路，掉帧时船在屏上也还是匀速；零头记着，慢慢还 */ if (r0 > 0.0035 && r0 < 0.05) { const P = this.vs ??= r0; this.vs = r0 < P * 0.8 ? P + (r0 - P) * 0.2 : r0 < P * 1.3 ? P + (r0 - P) * 0.03 : P * 1.0004; } const P = this.vs || 1 / 60, sn = r0 >= 0.05 ? r0 : Math.max(1, Math.round(r0 / P)) * P; this.debt = clamp((this.debt || 0) + r0 - sn, -0.04, 0.04); const pay = this.debt * 0.06, dt = Math.max(0.001, sn + pay); this.debt -= pay; this.step(dt); this.engine.render(); this.roll.after(dt); this.engine.adapt(raw);
  }
  run() { requestAnimationFrame(this.frame); }
}
export { ABORT };
