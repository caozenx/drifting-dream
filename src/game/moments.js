import { STOVE } from '../world/boat.js';
import { BRIDGE } from '../world/river.js';
import { V3, clamp, damp, lerp, smooth, TAU, angDiff, R, rr } from '../core/util.js';
import * as THREE from 'three';
import { G, solidMaterial } from '../core/glsl.js';
import { MOOR, berth, bollard, ropeGeo } from '../world/landings.js';
import { way, sOf, height, heading, band, L } from '../world/river.js';

const IN = { cave: true };
/** 船上的片刻：靠岸、煮茶、升到上头看、伴睡，以及久不动时镜头自己的呼吸 */
export class Moments {
  constructor(g) { this.g = g; this.near = null; this.at = null; this.rainK = 0; this.tea = { st: 0, t: 0, h: 0, cup: 0 }; this.upT = 0; this.rising = false; this.high = false; this.br = 0; this.brT = 0; this.vw = [1, 0, 0]; this.vv = this.vk = 0; this.sl = null; this.evT = 4; }
  reset() { this.at = null; this.rk = 0; if (this.rope) this.rope.visible = false; this.near = null; this.upT = 0; this.rising = false; this.high = false; this.br = 0; }

  // —— 靠岸 ——
  spot(s) { const cv = this.g.cave; if (cv.u > 0) return null; if (cv.near(s)) return IN; for (const q of MOOR) { const d = ((q.s - s) % L + L) % L; if (d < 58 || d > L - 14) return q; } return null; }
  moor() {
    if (this.near?.cave) return this.g.cave.enter(); const q = this.near, g = this.g, b = g.boat; if (!q || this.at) return; const z = b.pos.z - ((((q.s - sOf(b.pos.z)) % L) + L + L / 2) % L - L / 2), sd = q.sd, x = berth(z, sd), p0 = b.pos.clone(), d = Math.hypot(x - p0.x, z - p0.z);
    this.at = { q, x, z, p0, y0: b.yaw, y1: heading(z), t: 0, T: Math.max(6, d / 2.6), pole: bollard(q, z, x), sd }; if (!this.rope) { this.rope = new THREE.Mesh(ropeGeo(), solidMaterial()); this.rope.visible = false; this.rope.frustumCulled = false; g.scene.add(this.rope); } this.rk = 0; this.evT = 4; g.audio.oar(0.08); g.shot(t => this.look(t), 0.5); g.ui.moor(2);
  }
  /** 每处的镜头都单独摆过；手指或鼠标还能绕着船看一圈 */
  look(t) {
    const m = this.at || this.was, q = m.q, g = this.g, b = g.boat.pos, I = g.input, port = g.cam.aspect < 0.9, c = port && q.pcam || q.cam, k = port && q.plook || q.look, o = I.orbX * 0.8 + Math.sin(t * 0.045) * 0.09, z = I.zoom * (port && !q.pcam ? 1.18 : 1), Y = V3(0, 1, 0);
    const p = V3(m.sd * c[0] * z, 0, -c[2] * z).applyAxisAngle(Y, m.y1 + o), l = V3(m.sd * k[0], 0, -k[2]).applyAxisAngle(Y, m.y1 + o * 0.45); return { p: V3(m.x + p.x, c[1] + (port ? 0.5 : 0) + I.orbY * 6 + Math.sin(t * 0.06) * 0.25, m.z + p.z), l: V3(m.x + l.x, k[1], m.z + l.z), fov: port ? q.pfov || q.fov + 16 : q.fov };
  }
  /** 停稳了抛一根缆，系在桩上；走时先收回来 */
  tie(dt) { const r = this.rope; if (!r) return; const m = this.at || this.was, on = this.at && this.at.t > this.at.T; const k0 = this.rk || 0; this.rk = clamp(k0 + (on ? dt / 0.9 : -dt / 0.5)); if (on && k0 < 1 && this.rk >= 1) this.g.audio.clack(0.05, m.sd * 0.3); r.visible = this.rk > 0.02; if (!r.visible || !m) return; const a = V3(m.sd * 0.42, 0.86, -3.0).applyMatrix4(this.g.boat.tilt.matrixWorld), e = this.rk * this.rk * (3 - 2 * this.rk), b = a.clone().lerp(m.pole, e); b.y += Math.sin(e * Math.PI) * 0.5; r.position.copy(a); r.lookAt(b); const d = a.distanceTo(b); r.scale.set(1, Math.min(1, d * 0.45), d); }
  leave() { if (!this.at) return; this.was = this.at; this.at = null; const g = this.g; g.lane = g.boat.pos.x - way(g.boat.pos.z); g.shot(null, 0.7); g.away = 9; g.audio.oar(0.08); g.input.orbX = g.input.orbY = 0; g.ui.moor(0); this.cool = 40; }
  moored(dt, t) {
    const m = this.at, g = this.g, b = g.boat, a = g.audio; m.t += dt; const k = clamp(m.t / m.T), e = k * k * (3 - 2 * k), v = Math.hypot(m.x - m.p0.x, m.z - m.p0.z) / m.T * 6 * k * (1 - k); b.pos.x = lerp(m.p0.x, m.x, e); b.pos.z = lerp(m.p0.z, m.z, e); b.speed = v; const dir = Math.atan2(-(m.x - m.p0.x), -(m.z - m.p0.z)), via = m.p0.z > m.z + 4 ? clamp(angDiff(m.y0, dir), -0.7, 0.7) * Math.sin(k * Math.PI) * 0.8 : 0; b.yaw = m.y0 + angDiff(m.y0, m.y1) * e + via; b.turn = 0;
    if (k < 1) return; this.evT -= dt; if (this.evT > 0) return; const kd = m.q.k, pn = clamp(m.sd * 0.4, -0.6, 0.6);
    if (kd === 'bell' || kd === 'snow') { this.evT = rr(15, 24); a.bell(0.3, pn); g.pulse(b.pos.x + m.sd * 24, b.pos.z - 6, { sp: 10, k: 0.2, d: 8 }); }
    else if (kd === 'tea') { this.evT = rr(4, 9); const q = R(); if (q < 0.4) a.clack(rr(0.04, 0.08), pn); else if (q < 0.7) a.pour(0.05, pn, 1.6); else { const d = rr(4, 7) | 0; [0, 1, -1].forEach((o, i) => a.inst('xiao', a.deg(d + o), { t: a.ctx?.currentTime + i * 0.9, v: 0.06, atk: 0.2, dur: 1.5, pan: pn })); } }
    else if (kd === 'rain') { this.evT = rr(0.25, 0.8); a.leafDrop(rr(0.4, 1), rr(0.05, 0.12), rr(-0.5, 0.5)); }
    else if (kd === 'peach') { this.evT = rr(7, 13); if (R() < 0.6) a.shot(R() < 0.5 ? 'thrush_1' : 'thrush_2', { v: 0.09, pan: pn }); else a.inst('harp', a.deg(rr(5, 10) | 0), { v: 0.1 }); }
    else if (kd === 'bamboo') { this.evT = 0.3; for (const c of g.stream.near()) if (c.knock && c.knock !== this.kn) { this.kn = c.knock; a.clack(0.13, pn); a.drop(0.05, pn, 0.1, 0.5); } }
    else if (kd === 'moon') { this.evT = rr(16, 26); const d = rr(4, 7) | 0; [0, 2, 1, -1].forEach((o, i) => a.inst('xiao', a.deg(d + o), { t: a.ctx?.currentTime + i * 1.2, v: 0.07, atk: 0.3, dur: 2.0, pan: pn })); }
    else { this.evT = rr(7, 14); g.meteor(); }
  }

  // —— 煮茶：一碰炉子，火旺起来，水声由细到沸；再碰一下，斟一盏 ——
  stove() { const q = this.tea, g = this.g, a = g.audio; if (q.st === 0) { q.st = 1; q.t = 0; a.shot('tib_1', { v: 0.05, rate: 0.7 }); a.kettle(0.001); g.lampLight.k = 1.8; } else if (q.st === 2) this.pour(); }
  pour() { const q = this.tea, g = this.g, a = g.audio; q.st = 3; q.t = 0; a.kettle(0); a.pour(0.22, 0, 3); g.count('tea'); g.wait(3.2).then(() => { [5, 7, 9].forEach((d, i) => a.inst('harp', a.deg(d), { t: a.ctx?.currentTime + i * 0.22, v: 0.2 })); q.cup = 75; }).catch(() => {}); }
  brew(dt) {
    const q = this.tea, g = this.g, a = g.audio, b = g.boat, W = (x, y, z) => V3(x, y, z).applyMatrix4(b.tilt.matrixWorld);
    { /* 炉里总有一点炭火，明明暗暗 */ const p = W(STOVE[0], 0.18, STOVE[1] + 0.15); g.aura.push([p.x, p.y, p.z, 0.62, '#ff8a3c', (0.14 + 0.2 * g.env.cur.night) * (0.85 + 0.15 * Math.sin(g.time * 5.3) * Math.sin(g.time * 2.1))]); }
    if (q.st) { q.t += dt; const h = q.st === 1 ? clamp(q.t / 32) : q.st === 2 ? 1 : 0; q.h = damp(q.h, h, 1.4, dt); g.steamK = Math.max(g.steamK || 1, 1 + 3.4 * q.h * q.h); if (q.st < 3) { a.kettle(Math.max(0.01, q.h)); if (R() < dt * (0.6 + 22 * q.h * q.h)) a.drop(rr(0.012, 0.04) * (0.3 + q.h), 0.1, 0, 0.15 + 0.5 * q.h * R()); const p = W(STOVE[0], 0.2, STOVE[1] + 0.14); g.aura.push([p.x, p.y, p.z, 0.6 + 0.5 * q.h, '#ff8a3c', 0.25 + 0.35 * q.h + 0.06 * Math.sin(g.time * 13)]); }
      if (q.st === 1 && q.t > 34) { q.st = 2; q.t = 0; a.chime(a.deg(9), 0.07); } if (q.st === 2 && q.t > 40) this.pour(); /* 忘了也不会烧干，船夫替你斟 */ if (q.st === 3 && q.t > 6) { q.st = 0; q.h = 0; } }
    if (q.cup > 0) { q.cup -= dt; this.cupT = (this.cupT || 0) - dt; if (this.cupT < 0) { this.cupT = 0.22; const p = W(0.35, 0.56, -2.88); g.spark(p, { v: V3(rr(-0.05, 0.05), rr(0.28, 0.45), 0), c: '#eef4f4', s: 0.24, life: 2.6, a: 0.3 * smooth(0, 20, q.cup) }); } }
  }

  // —— 升到上头看：按住船，不松手。船自己顺水走，镜头慢慢升起来往下看 ——
  /** 升上去时，近处总有一两群鱼正好游过 */
  school(y) { const g = this.g, P = g.boat.pos, c = Math.cos(y), s = Math.sin(y), sn = sOf(P.z), cold = G.uSnow.value > 0.3, K = cold ? ['dark'] : G.uNight.value > 0.6 && sn > 2410 ? ['star', 'star', 'grass'] : ['koi', 'fry', 'silver']; K.forEach((k, i) => { const f = [-6, -2.5, -9][i], r = [3.4, -3.2, -1.5][i], x = P.x + s * f + c * r, z = P.z + c * f - s * r; if (height(x, z) < -1) g.wild.shoal.add(k, x, z, y + rr(-0.6, 0.6)); }); }
  /** 从「坐」里选了俯看：一直在上头，点一下才落回来 */
  aloft(on) { const g = this.g; this.high = on; if (!on) return; const d = () => { removeEventListener('pointerup', d, true); this.high = false; }; setTimeout(() => { if (this.high) addEventListener('pointerup', d, true); }, 700); g.ui.hint('点一下，就落回船边¦Tap to come back down', 3.5); }
  rise(dt) {
    const g = this.g, I = g.input, b = g.boat; let on = false; if (g.mode === 'play' && !(g.cave.u > -14) && !g.ui.modal && !this.at && !this.sl && I.hold && I.p.size === 1 && I.grab === 1 && g.heldT > 0.2) on = true; this.upT = on ? this.upT + dt : 0;
    if (this.high && (g.mode !== 'play' || this.at || this.sl || g.cave.u > -14)) this.high = false; const want = (this.upT > 1 || this.high && !g.ui.modal) && (this.rising || Math.abs(sOf(b.pos.z) - BRIDGE) > 16); if (want && !this.rising) { this.rising = true; this.upY = b.yaw; this.school(b.yaw); g.shot((t, d = 0) => { const P = b.pos, port = g.cam.aspect < 0.9, H = port ? 29 : 23; this.upY += angDiff(this.upY, b.yaw) * (1 - Math.exp(-0.9 * d)); const y = this.upY + Math.sin(t * 0.07) * 0.05, s = Math.sin(y), c = Math.cos(y); return { p: V3(P.x + s * 5.5, H + Math.sin(t * 0.11) * 0.5, P.z + c * 5.5), l: V3(P.x - s * 2.2, 0, P.z - c * 2.2), fov: port ? 60 : 50 }; }, 1.25); }
    if (this.rising && !want) { this.rising = false; g.shot(null, 1.5); }
  }

  // —— 伴睡：前一半画面渐暗、别的声音渐远，后一半只剩雨 ——
  sleep(min, listen = false) { const g = this.g; g.ui.closeAll(); this.sl = { t0: performance.now(), L: min * 60, k: 0, end: 0, listen, s: g.s, last: performance.now() }; if (listen) this.hold(true); g.ui.sleep(true, listen); g.audio.keepOn = true; if (!listen) navigator.wakeLock?.request('screen').then(w => { if (this.sl) this.lock = w; else w.release(); }).catch(() => {}); clearInterval(this.st); this.st = setInterval(() => this.sleepTick(), 1000); }
  wake() { if (!this.sl) return; if (this.sl.listen) this.hold(false); this.sl = null; clearInterval(this.st); this.lock?.release().catch(() => {}); this.lock = null; const g = this.g; g.audio.keepOn = false; g.audio.setSleep(0, 0); g.ui.sleep(false); g.engine.sleep = false; this.up = 1; }
  /** 用钟表算，不靠画面：锁屏或切到后台时声音照样按时淡下去 */
  sleepTick() { const q = this.sl; if (!q) return; const t = (performance.now() - q.t0) / 1000; q.k = q.listen ? smooth(3.5, 8, t) : smooth(0, q.L * 0.5, t); q.end = smooth(q.L - (q.listen ? 25 : 60), q.L, t); this.g.audio.setSleep(q.listen ? 0 : q.k, q.end); if (q.listen) this.listen(q); if (document.hidden) this.g.audio.mix(); this.g.engine.sleep = q.k > 0.999; }
  /** 只听：画面全黑。切到后台或锁屏时没有画面来推着船走，就按钟表算它到了哪，声音照着那里的来 */
  listen(q) {
    const g = this.g, a = g.audio, now = performance.now(), dt = Math.min(5, (now - q.last) / 1000); q.last = now; if (!document.hidden) { if (q.hid) { q.hid = 0; let d = q.s - g.s; if (d < -L / 2) d += L; if (Math.abs(d) > 40 && q.k > 0.99) g.place(q.s); } else q.s = g.s; return; }
    q.hid = 1; q.s = (q.s + 2.9 * dt) % L; const c = g.env.cur; g.env.tick(dt, q.s); g.env.at(q.s); g.alm.env(c); g.life.sound(q.s, c); a.tick(dt); if ((q.oar = (q.oar || 0) - dt) < 0) { q.oar = rr(3, 5); a.oar(0.07, rr(-0.15, 0.15)); } if (R() < dt * 0.02) a.splash(rr(0.1, 0.2), rr(-0.6, 0.6)); if (R() < dt * 0.012) a.bell(0.14, rr(-0.6, 0.6)); g.yr.echo(dt, q.s);
  }
  /** 让手机把它当成正在放的音乐：锁屏后尽量不停 */
  hold(on) {
    const n = navigator; this.g.audio.keep('listen', on);
    this.g.audio.session(); const m = n.mediaSession; if (!m) return; try { m.metadata = on ? new MediaMetadata({ title: '游船清梦', artist: 'Drifting Dream' }) : null; m.playbackState = on ? 'playing' : 'none'; m.setActionHandler('pause', on ? () => this.wake() : null); } catch { /* 不支持也无妨 */ }
  }
  dark() { if (this.sl) this.dk = this.sl.k; else this.dk = damp(this.dk || 0, 0, 1.4, 0.016); return this.dk; }

  env(c) { const q = this.sl && !this.sl.listen ? 0.5 * smooth(0.05, 0.5, this.sl.k) * (1 - clamp(c.snow * 3)) : 0, r = Math.max(this.rainK * 0.55, q); if (r > 0.01) { c.rain = Math.max(c.rain, r); c.wet = Math.max(c.wet, r); c.cloud = Math.max(c.cloud, r * 1.4); c.ray *= 1 - r; c.shadow *= 1 - r * 0.6; } const d = this.dark(); if (d > 0.004) { c.exposure *= 1 - 0.75 * d; c.bloom *= 1 - 0.5 * d; } }
  update(dt, t, s) {
    const g = this.g; this.cool = (this.cool || 0) - dt; this.rainK = damp(this.rainK, this.at?.q.k === 'rain' && this.at.t > this.at.T ? 1 : 0, 0.22, dt);
    this.tie(dt); if (this.at) { if (g.input.axis().some(q => Math.abs(q) > 0.3) || g.mode !== 'play') this.leave(); else this.moored(dt, t); }
    else { const n = g.mode === 'play' && !this.sl && !g.ui.modal ? (this.cool < 0 ? this.spot(s) : !g.cave.on && g.cave.near(s) ? IN : null) : null; if (n !== this.near) { this.near = n; g.ui.moor(n ? n.cave ? 3 : 1 : 0); } }
    this.brew(dt); this.rise(dt);
    /* 放手久了，镜头慢慢退远、又慢慢贴近水面；船始终在正中 */ const idle = g.mode === 'play' && g.away > 40 && g.away < 9000 && !(g.cave.u > 0) && !this.at && !this.rising && !g.ui.modal; this.br = damp(this.br, idle ? 1 : 0, idle ? 0.12 : 1.6, dt); this.brT = this.br > 0.002 ? this.brT + dt : 0;
    { const q = VIEW(s), on = g.mode === 'play' && g.away > 7 && g.away < 9000 && !(g.cave.u > -14) && !this.at && !this.rising && !g.ui.modal && !g.tog.mates; for (let i = 0; i < 3; i++) this.vw[i] = damp(this.vw[i], q[i], 0.35, dt); const to = on ? 1 : 0; this.vv = damp(this.vv, to, on ? 0.35 : 2.2, dt); this.vk = damp(this.vk, this.vv, on ? 0.45 : 2.2, dt); }
    const v = g.engine.post; if (this.sl) { v.uVeilCol.value.set('#04060a'); v.uVeil.value = smooth(0.7, 1, this.sl.k); } else if (this.up) { this.up = Math.max(0, this.up - dt / 3); v.uVeil.value = Math.min(v.uVeil.value, this.up); }
  }
  /** 给镜头的三个数：远近、高低、看向多高。放手之后随景慢慢变，一操作就回来 */
  breath() { const w = this.brT * TAU / 84, q = this.vw, k = this.vk; return [(1 + this.br * (0.1 - 0.16 * Math.cos(w))) * lerp(1, q[0], k), this.br * (0.02 - 0.07 * Math.cos(w)) + q[1] * k, q[2] * k]; }
}

/* 每处放手时的镜头：[从, 到, 渐变, 远近, 高低, 抬眼]。竹廊压低看竹梢，桥洞贴水，空水与星湖退远 */
const SHOTS = [[414, 450, 30, 1.45, -0.05, 0.4], [505, 610, 26, 1, -0.1, 2.6], [650, 684, 20, 1.05, -0.12, 3.4], [846, 914, 26, 0.84, -0.07, 0.3], [1088, 1126, 30, 1.5, -0.05, 0.4], [1376, 1420, 26, 0.84, -0.15, 1.5], [1514, 1558, 26, 1.4, -0.04, 0.4], [1880, 1980, 40, 1.22, 0.02, 0.4], [2454, 2500, 26, 1.45, -0.04, 0.6], [2540, 2690, 34, 1.75, 0.05, 1.6]];
const VIEW = s => { const o = [1, 0, 0]; for (const [a, b, f, d, e, l] of SHOTS) { const k = band(s, a, b, f); if (k > 0) { o[0] += (d - 1) * k; o[1] += e * k; o[2] += l * k; } } return o; };
