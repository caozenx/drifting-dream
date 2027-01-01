import { dropOf, plink, caveIR } from './plink.js';
import { rng, clamp } from '../core/util.js';
import PITCH from './pack/pitch.json';
const FILES = import.meta.glob('./pack/*.mp3', { eager: true, query: '?inline', import: 'default' });

/**
 * 声音：全部来自真实录音。
 *   乐器 —— 筝（越南箏 Đàn tranh）、竖琴、木笛（当远处的箫）、手钟、管钟
 *   自然 —— 湖岸拍水、溪、林中风与鸟、雨、檐滴、蛙、蟋蟀、蝉、雷、鹤、鸮、水花、踩叶声
 * 唯一的合成音是猫的呼噜与环境混响。
 * 所有音高都落在当地的五声音阶里；调式随河流的位置渐渐变化，在换和弦的缝隙里切换，听不出接缝。
 */

const MODES = { gong: [0, 2, 4, 7, 9], shang: [0, 2, 5, 7, 10], zhi: [0, 2, 5, 7, 9], yu: [0, 3, 5, 7, 10] };
/** 各河段的调：相邻两段只差一两个音，转调时像光线变了 */
export const KEYS = {
  mist: { root: 50, mode: 'gong', bar: 7.6 }, peach: { root: 50, mode: 'gong', bar: 6.4 }, bamboo: { root: 57, do: 36, mode: 'yu', bar: 7.4 }, lotus: { root: 57, mode: 'zhi', bar: 6.8 },
  reed: { root: 52, mode: 'yu', bar: 7.6 }, town: { root: 52, mode: 'shang', bar: 7 }, maple: { root: 52, mode: 'yu', bar: 8 }, snow: { root: 54, do: 40, mode: 'shang', bar: 9.5 }, sand: { root: 52, mode: 'yu', bar: 9 }, star: { root: 50, mode: 'gong', bar: 8.4 },
};
/** 稀疏的乐句：[音级, 拍位]，留白比音多 */
const PHRASES = [[[5, 0], [7, .9], [8, 1.7]], [[9, 0], [8, .7], [7, 1.3], [5, 2.4]], [[3, 0], [5, 1], [6, 1.6], [8, 3]], [[10, 0], [8, 1.2]], [[7, 0], [8, .35], [7, .8], [5, 1.6], [3, 2.8]], [[5, 0], [8, 1.4], [10, 2.6]], [[12, 0], [10, .6], [9, 1.1], [7, 2.2]], [[6, 0], [5, .8], [3, 2]]];
const CHORDS = [[0, 3, 5], [-2, 3, 6], [1, 4, 7], [0, 3, 7], [-1, 2, 5]];
const BEDS = ['lap', 'brook', 'fall', 'woods', 'dawn', 'wind', 'rain', 'leafrain', 'frog', 'cricket', 'night', 'cicada'];
/** 可以各自调的几样声音；推过中间，走到哪里都有它，可当白噪音 */
export const MIX = { rain: [['rain', 'leafrain'], 'rain', 0.6], water: [['lap', 'brook', 'fall'], 'brook', 0.36], wind: [['wind', 'woods'], 'wind', 0.34], bug: [['frog', 'cricket', 'night', 'cicada', 'dawn'], 'cricket', 0.26], qin: [[], '', 0] };
const GRP = {}; for (const k in MIX) for (const b of MIX[k][0]) GRP[b] = k;
const TRIM = { xiao: 0.5, bell: 0.42, zheng: 1, yin: 1, harp: 0.95, deep: 0.7 };
const INST = {}; for (const id in PITCH) { const [k] = id.split('_'); (INST[k] ??= []).push([PITCH[id], id]); }

export class Audio {
  constructor() { this.on = false; this.vol = 0.8; this.musicOn = true; this.seed = rng(Date.now() & 0xffff); this.duck = 1; this.B = {}; this.S = KEYS.mist; this.want = 'mist'; this.key = 'mist'; this.energy = 0; this.ambP = {}; this.live = {}; this.voices = 0; this.hidden = false; this.quiet = 0; this.revived = 0; this.lastPhrase = -1; this.lv = { rain: 0.5, water: 0.5, wind: 0.5, bug: 0.5, qin: 0.5 }; this.sk = this.se = 0; }

  async start(Ctx = window.AudioContext || window.webkitAudioContext, ctx) {
    if (this.on) { this.wake(); return; }
    if (!ctx) this.session(); const c = this.ctx = ctx || new Ctx({ latencyHint: 'playback' }); this.on = true; this.build();
    this.master.gain.setValueAtTime(0, c.currentTime); this.master.gain.linearRampToValueAtTime(this.vol, c.currentTime + 1);
    if (!ctx) { c.resume?.(); { /* iPhone 要在点按的当下真的出一声（哪怕是静音）才肯放开 */ const q = c.createBufferSource(); q.buffer = c.createBuffer(1, 1, 22050); q.connect(c.destination); q.start(0); } c.onstatechange = () => { if (c.state !== 'running') setTimeout(() => this.wake(), 300); }; for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'focus', 'pageshow']) addEventListener(e, () => this.wake(), { passive: true }); }
    this.ready = this.load(); if (ctx) await this.ready;
  }
  /** 告诉手机这是在放音乐：iPhone 侧边拨到静音时，网页声音默认也会一起没了。新系统直接声明；老系统靠一段循环的无声小录音带着 */
  session() {
    const n = navigator; try { if (n.audioSession) { n.audioSession.type = 'playback'; return; } } catch { /* 旧系统没有 */ }
    if (!/iP(hone|ad|od)/.test(n.userAgent) && !(n.platform === 'MacIntel' && n.maxTouchPoints > 1)) return;
    if (!this.au) { const N = 8000, b = new DataView(new ArrayBuffer(44 + N)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + N, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, N, true); for (let i = 0; i < N; i++) b.setUint8(44 + i, 128); this.au = new window.Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }))); this.au.loop = true; this.au.setAttribute('playsinline', ''); }
    this.au.play().catch(() => {});
  }
  /** 系统来电、切后台、蓝牙断开都会让浏览器悄悄停掉声音：只要页面还在前台，就把它叫醒 */
  wake() { if (this.on && !this.hidden && this.ctx.state !== 'running' && this.ctx.state !== 'closed') { if (this.au?.paused) this.au.play().catch(() => {}); this.ctx.resume?.().catch(() => {}); } }
  suspend(hidden) { if (this.keepOn || this.kp?.size) return; /* 伴睡时切到后台也不停 */ this.hidden = hidden; if (!this.on) return; if (hidden) { this.au?.pause(); this.ctx.suspend?.(); } else this.wake(); }

  build() {
    const c = this.ctx; this.out?.disconnect(); const G = v => { const g = c.createGain(); g.gain.value = v; return g; };
    this.master = G(this.vol); const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 2; comp.attack.value = 0.02; comp.release.value = 0.4;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.ratio.value = 20; lim.attack.value = 0.002; lim.knee.value = 2; this.limiter = lim; this.out = lim; const mk = G(1.7);
    this.master.connect(comp).connect(mk).connect(lim).connect(c.destination); this.meter = c.createAnalyser(); this.meter.fftSize = 1024; lim.connect(this.meter); this.mbuf = new Float32Array(1024);
    this.muf = c.createBiquadFilter(); this.muf.type = 'lowpass'; this.muf.Q.value = 0.3; this.muf.frequency.value = 18000; this.muf.connect(this.master);
    this.rev = c.createConvolver(); this.rev.buffer = this.irb ??= this.ir(3.8, 2.6); const rg = G(0.8); this.rev.connect(rg).connect(this.muf);
    // 桥洞的回声：三次定时反射，不用反馈回路，永远不会失控
    this.echo = G(0); for (const [t, v, f] of [[0.21, 0.5, 2600], [0.43, 0.32, 1900], [0.66, 0.18, 1400]]) { const d = c.createDelay(1), g = G(v), l = c.createBiquadFilter(); d.delayTime.value = t; l.type = 'lowpass'; l.frequency.value = f; this.echo.connect(d).connect(l).connect(g).connect(this.muf); }
    const bus = (v, wet, e = 1) => { const g = G(v), w = G(wet); g.connect(this.muf); g.connect(w).connect(this.rev); if (e) g.connect(this.echo); return g; };
    this.music = bus(this.musicOn ? 0.8 : 0, 0.42); this.sfx = bus(0.95, 0.42); this.dry = bus(0.95, 0.14); this.amb = bus(0.9, 0.03, 0);
    /* 手边的声音：不受远处那层“闷”的影响 */ { const g = this.near = G(0.95), w = G(0.1); g.connect(this.master); g.connect(w).connect(this.rev); }
    this.voices = 0; this.epoch = (this.epoch || 0) + 1; // 重建后重新计数，免得旧的计数把新声音挡在门外
    this.A = {}; this.live = {}; for (const k of BEDS) { const g = G(0); g.connect(this.amb); this.A[k] = g; } this.levels(0.05);
  }
  /** 谁还需要声音在后台继续：香、只听 */
  keep(n, on) { (this.kp ??= new Set())[on ? 'add' : 'delete'](n); if (!on && document.hidden) this.suspend(true); }
  /** 录音里的一小截 */
  slice(id, { off = null, dur = 1, v = 0.3, rate = 1, pan = 0, t = 0, lp = 0, out } = {}) { const b = this.on && this.B[id]; if (!b) return; this._play(b, { v, rate, pan, t, lp, dur, off: off ?? Math.random() * Math.max(0, b.duration - dur * rate - 0.2), atk: Math.min(0.25, dur * 0.12), out: out || this.sfx }); }
  gainOf(k) { const v = this.lv[k] ?? 0.5; return v < 0.5 ? v * 2 : 1 + (v - 0.5) * 0.8; }
  setLevel(k, v) { this.lv[k] = v; this.nextMix = 0; if (k === 'qin') this.levels(0.2); }
  /** 伴睡：k 别的声音退去多少，e 最后连雨也停 */
  setSleep(k, e) { this.sk = k; this.se = e; this.levels(k || e ? 1.2 : 2); }
  levels(tc = 0.5) { if (!this.on || !this.music) return; const t = this.ctx.currentTime, q = 1 - this.sk, S = (g, v) => g.gain.setTargetAtTime(v, t, tc); S(this.music, this.musicOn ? 0.8 * this.duck * this.gainOf('qin') * q : 0); S(this.sfx, 0.95 * q); S(this.dry, 0.95 * q); S(this.master, this.vol * (1 - this.se)); }
  /** 各层环境声这一刻该有多大 */
  mix() { const now = this.ctx.currentTime, r0 = this.lv; for (const k of BEDS) { const g = GRP[k], M = MIX[g]; let v = (this.ambP[k] || 0) * this.gainOf(g); if (M[1] === k && r0[g] > 0.5) v = Math.max(v, (r0[g] - 0.5) * 2 * M[2]); v = k === 'rain' ? Math.max(v, 0.42 * this.sk) : v * (1 - this.sk) * (k === 'lap' ? 1 + (this.swell || 0) : 1); if (v > 0.012) this.bedOn(k); this.A[k].gain.setTargetAtTime(v, now, 1.2); if (v <= 0.012 && this.live[k] && !this.live[k].wait) { this.live[k].off = (this.live[k].off || 0) + 0.5; if (this.live[k].off > 8) this.bedOff(k); } else if (this.live[k]) this.live[k].off = 0; } }
  /** 离线版的采样内嵌在页面里，服务器版单独存放。乐器常驻；环境床用到哪段河才解码哪段，走远了就放掉内存 */
  async bytes(id) {
    const uri = FILES[`./pack/${id}.mp3`]; if (!uri) return null;
    if (uri.startsWith('data:')) { const s = atob(uri.slice(uri.indexOf(',') + 1)), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
    for (let k = 0; k < 3; k++) { try { const r = await fetch(uri); if (r.ok) return await r.arrayBuffer(); } catch { /* 网络抖动，再试 */ } await new Promise(r => setTimeout(r, 600 * (k + 1))); } return null; // 服务器版：声音单独存放
  }
  async decode(id) { try { const u = await this.bytes(id); return u && await this.ctx.decodeAudioData(u); } catch (e) { console.warn('采样未能解码', id, e); return null; } }
  /** 服务器版：标题页停留时先把常用的声音取到浏览器缓存里 */
  async warm() { for (const id of ['b_lap', 'b_dawn', 'b_brook', 'splash_1', 'drop_2', 'harp_C3', 'harp_G3', 'harp_C5']) { const u = FILES[`./pack/${id}.mp3`]; if (u && !u.startsWith('data:')) await fetch(u).then(r => r.arrayBuffer()).catch(() => {}); } }
  async load() {
    const rank = id => /^(zheng|splash|oar|drop|b_lap)/.test(id) ? 0 : /^(harp|yin|oriole|robin|warbler|thrush|xiao)/.test(id) ? 1 : 2;
    const ids = Object.keys(FILES).map(k => k.slice(7, -4)).filter(id => !id.startsWith('b_')).sort((a, b) => rank(a) - rank(b));
    for (let i = 0; i < ids.length; i += 6) await Promise.all(ids.slice(i, i + 6).map(async id => { const b = await this.decode(id); if (b) this.B[id] = b; }));
  }
  async bedOn(k) {
    if (this.live[k]) return; const L = this.live[k] = { wait: true }; const b = await this.decode('b_' + k); if (this.live[k] !== L) return; if (!b) { setTimeout(() => { if (this.live[k] === L) delete this.live[k]; }, 8000); return; }
    const c = this.ctx, sr = b.sampleRate, x = Math.min(b.length * 0.2, sr * 3) | 0, n = b.length - x, o = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) { const a = b.getChannelData(Math.min(ch, b.numberOfChannels - 1)), d = o.getChannelData(ch), sh = b.numberOfChannels > 1 ? 0 : ch * (n * 0.43 | 0); for (let i = 0; i < n; i++) { let v; if (i < x) { const f = i / x * Math.PI / 2; v = a[i] * Math.sin(f) + a[n + i] * Math.cos(f); } else v = a[i]; d[(i + sh) % n] = v; } }
    const s = c.createBufferSource(); s.buffer = o; s.loop = true; s.connect(this.A[k]); s.start(0, Math.random() * o.duration); L.src = s; L.wait = false;
  }
  bedOff(k) { const L = this.live[k]; if (!L || L.wait) return; try { L.src.stop(); L.src.disconnect(); } catch { /* 已停 */ } delete this.live[k]; }

  /** 静坐时水声跟着呼吸走，要比平常跟得紧 */
  lapNow() { if (this.on && this.A.lap) this.A.lap.gain.setTargetAtTime(Math.max(0.05, (this.ambP.lap || 0.1) * this.gainOf('water') * (1 - this.sk) * (1 + this.swell)), this.ctx.currentTime, 0.45); }
  setVol(v) { this.vol = v; this.levels(0.2); }
  setMusic(on) { this.musicOn = on; this.setDuck(this.duck, 0.6); }
  setDuck(d, k = 1.2) { this.duck = Math.max(0.35, d); this.levels(k); }
  setMuffle(k, s = 2) { if (Math.abs(k - (this.mufK ?? 0)) < 0.02) return; this.mufK = k; if (this.on) this.muf.frequency.setTargetAtTime(18000 * Math.pow(0.3, k), this.ctx.currentTime, s); }
  setEcho(k) { if (Math.abs(k - (this.echoK ?? 0)) < 0.03) return; this.echoK = k; if (this.on) this.echo.gain.setTargetAtTime(k * 0.8, this.ctx.currentTime, 0.3); }
  ir(len, decay) { const c = this.ctx, n = len * c.sampleRate | 0, b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n, k = 0.5 * (1 - t) * (1 - t) + 0.04; lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = lp * Math.pow(1 - t, decay) * Math.min(1, i / 700); } } return b; }

  // —— 放一个声音 ——
  _play(buf, { v, rate = 1, pan = 0, t = 0, lp = 0, out, atk = 0, dur = 0, bend = 0, off = 0 }) {
    if (this.voices > 46) return null; const c = this.ctx, at = Math.max(c.currentTime, t || 0), s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner();
    if (!isFinite(v) || !isFinite(rate) || !isFinite(pan)) return null; s.buffer = buf; s.playbackRate.setValueAtTime(clamp(rate, 0.25, 4), at); if (bend) { s.playbackRate.setValueAtTime(rate * Math.pow(2, bend / 12), at); s.playbackRate.exponentialRampToValueAtTime(rate, at + 0.2); }
    g.gain.setValueAtTime(atk ? 0 : v, at); if (atk) g.gain.linearRampToValueAtTime(v, at + atk); if (dur) { g.gain.setValueAtTime(v, at + Math.max(atk, dur * 0.55)); g.gain.linearRampToValueAtTime(0, at + dur); }
    p.pan.value = clamp(pan, -0.85, 0.85); let n = s; if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = lp; n = s.connect(f); }
    n.connect(g).connect(p).connect(out); this.voices++; const ep = this.epoch; s.onended = () => { if (ep === this.epoch) this.voices--; p.disconnect(); }; s.start(at, off); if (dur) s.stop(at + dur + 0.05); return s;
  }
  /** 采样乐器：kind ∈ zheng yin harp xiao bell deep；m 为 midi。轻触音色暗，重触音色亮 */
  inst(kind, m, { t = 0, v = 0.4, pan = 0, dur = 0, bend = 0, out, atk = 0 } = {}) {
    if (!this.on || v < 0.003) return; let best = null, bd = 99; for (const q of INST[kind] || INST.zheng) if (this.B[q[1]]) { const d = Math.abs(q[0] - m); if (d < bd) { bd = d; best = q; } }
    if (!best) return; if (out !== this.music) v *= this.gainOf('qin'); const pl = kind === 'zheng' || kind === 'yin' || kind === 'harp'; this._play(this.B[best[1]], { v: v * (TRIM[kind] ?? 1), rate: Math.pow(2, (m - best[0]) / 12), pan, t, dur, bend, atk, out: out || this.sfx, lp: pl ? 1800 + 16000 * clamp(v * 1.7) : 0 }); this.energy = Math.min(1.6, this.energy + v * 0.8);
  }
  shot(id, { v = 0.5, rate = 1, pan = 0, t = 0, lp = 0, out, atk = 0 } = {}) { const b = this.on && this.B[id]; if (b && v > 0.002) this._play(b, { v, rate, pan, t, lp, atk, out: out || this.dry }); }
  any(id, n, o) { this.shot(`${id}_${1 + Math.random() * n | 0}`, o); }

  // —— 茶 ——
  _hiss() { return this.nbuf ??= (() => { const c = this.ctx, x = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = x.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return x; })(); }
  /** 壶里的水：起初细细一线，越热越低越密，沸了便咕嘟起来。k = 0 熄火 */
  kettle(k) {
    if (!this.on) return; const c = this.ctx, t = c.currentTime; let q = this.ket; if (q && q.ep !== this.epoch) q = this.ket = null; if (!k) { if (q) { q.g.gain.setTargetAtTime(0, t, 0.5); q.n.stop(t + 3); this.ket = null; } return; }
    if (!q) { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); n.buffer = this._hiss(); n.loop = true; f.type = 'bandpass'; f.Q.value = 1.6; g.gain.value = 0; l.frequency.value = 9; lg.gain.value = 0; l.connect(lg).connect(g.gain); n.connect(f).connect(g).connect(this.dry); n.start(); l.start(); n.onended = () => { l.stop(); g.disconnect(); }; q = this.ket = { n, f, g, l, lg, ep: this.epoch }; }
    q.f.frequency.setTargetAtTime(2600 - 2050 * k * k, t, 0.4); q.g.gain.setTargetAtTime(0.012 + 0.075 * k * k, t, 0.4); q.lg.gain.setTargetAtTime(0.035 * k * k, t, 0.4); q.l.frequency.setTargetAtTime(7 + 8 * k + Math.random() * 3, t, 0.2);
  }
  /** 斟茶：水柱落进盏里，越满音越高 */
  pour(v = 0.2, pan = 0, d = 3) {
    if (!this.on) return; const c = this.ctx, t = c.currentTime + 0.05, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); n.buffer = this._hiss(); n.loop = true; f.type = 'bandpass'; f.Q.value = 5; f.frequency.setValueAtTime(620, t); f.frequency.exponentialRampToValueAtTime(1700, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.55, t + 0.25); g.gain.setValueAtTime(v * 0.55, t + d - 0.35); g.gain.linearRampToValueAtTime(0, t + d); p.pan.value = pan; n.connect(f).connect(g).connect(p).connect(this.dry); n.start(t); n.stop(t + d + 0.1);
    for (let i = 0; i < d * 9; i++) this.shot(Math.random() < 0.5 ? 'drop_2' : 'drop_4', { v: v * (0.25 + Math.random() * 0.35), t: t + 0.2 + i / 9 + Math.random() * 0.08, rate: 1 + 0.9 * i / (d * 9) + Math.random() * 0.2, pan });
  }

  // —— 自然小声 ——
  splash(v = 0.3, size = 0.5, pan = 0) { const id = size > 0.66 ? 'splash_2' : size > 0.33 ? 'splash_1' : 'splash_3'; this.shot(id, { v, rate: 1.3 - size * 0.45 + Math.random() * 0.15, pan }); }
  drop(v = 0.12, pan = 0, t = 0, big = 0.5, out = this.sfx) { this.shot(Math.random() < 0.5 ? 'drop_2' : 'drop_4', { v: v * 1.6, pan, t, rate: 1.7 - big * 0.8 + Math.random() * 0.35, out }); }
  /** 洞里的一滴水：h 落差，d 水深，far 离船多远（0 近 1 远）。越远直达声越小，回音越显 */
  cave(h, d, pan = 0, far = 0, v = 0.12) {
    if (!this.on) return; const c = this.ctx; let w = this.cv; if (!w || w.ep !== this.epoch) { const conv = c.createConvolver(), g = c.createGain(); conv.buffer = caveIR(c); g.gain.value = 0.85; conv.connect(g).connect(this.muf); w = this.cv = { conv, ep: this.epoch }; }
    const p = c.createStereoPanner?.() || c.createGain(), a = c.createGain(), s = c.createGain(); if (p.pan) p.pan.value = pan; a.gain.value = (1 - 0.65 * far) * (this.gainOf?.('water') ?? 1); s.gain.value = (0.55 + 0.35 * far) * (this.gainOf?.('water') ?? 1); p.connect(a).connect(this.muf); p.connect(s).connect(w.conv);
    const q = dropOf(h, d), t = c.currentTime + 0.01, o = plink(c, p, t, q, v); /* 垫一点真实录音的水花 */ this.shot(Math.random() < 0.5 ? 'drop_2' : 'drop_4', { v: v * 0.35, pan, rate: Math.max(0.8, Math.min(2.4, q.f / 640)), out: p }); o.onended = () => setTimeout(() => { p.disconnect(); a.disconnect(); s.disconnect(); }, 700);
  }
  /** 雨点打在叶上：檐滴的录音，叶大则慢放、沉一些 */
  leafDrop(size = 0.5, v = 0.12, pan = 0, t = 0) { this.any('tap', 5, { v: v * 1.3, pan, t, rate: 1.35 - size * 0.75 + Math.random() * 0.12, lp: 5200 - size * 2600 }); }
  rustle(v = 0.2, pan = 0, soft = 0.5, t = 0) { this.any('rustle', 3, { v, pan, t, rate: 0.8 + Math.random() * 0.35, lp: 9000 - soft * 6000, atk: 0.03 + soft * 0.08 }); }
  wings(n = 6, v = 0.1, pan = 0) { if (!this.on) return; const t = this.ctx.currentTime; for (let i = 0; i < Math.min(12, n * 2); i++) this.any('rustle', 3, { v: v * (1 - i / 16), pan: pan + Math.random() * 0.4 - 0.2, t: t + i * 0.105 + Math.random() * 0.05, rate: 1.5 + Math.random() * 0.5, lp: 3000, atk: 0.02 }); }
/** 橹在水里带过去的一声，是真的湖水声：T 是摇这半下要多久，划到一半、最快的时候最响。不连着放同一段 */
  oar(v = 0.09, pan = 0, far = false, T = 0) {
    if (!this.on) return; let k = 1 + Math.random() * 4 | 0; if (k >= this.oarK) k++; this.oarK = k; const rate = (T ? Math.min(1.12, Math.max(0.86, 1.25 / T)) : 0.95) * (0.95 + Math.random() * 0.1), out = far ? this.dry : this.near, g = Math.min(1.4, this.gainOf?.('water') ?? 1);
    this.shot('oar_' + k, { v: v * 1.5 * g, rate, lp: far ? 1300 : 2600, pan, t: this.ctx.currentTime + Math.max(0, T / 2 - 0.55 / rate), out }); if (Math.random() < 0.35) this.drop(v * 0.3 * g, pan, this.ctx.currentTime + (T || 1) * (0.9 + Math.random() * 0.2), 0.4, far ? this.sfx : out); /* 橹叶上偶尔滴下一两滴 */
  }
  /** 一粒雪落在篾篷上：极轻极短的一声沙 */
  flake(v = 0.01) {
    if (!this.on || this.voices > 30) return; const c = this.ctx, t = c.currentTime + Math.random() * 0.08, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), d = 0.018 + Math.random() * 0.05; n.buffer = this._hiss(); f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.value = 2600 + Math.random() * 3800; p.pan.value = Math.random() * 1.1 - 0.55;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.25); g.gain.exponentialRampToValueAtTime(v * 0.02, t + d); n.connect(f).connect(g).connect(p).connect(this.near); n.start(t, Math.random() * 1.8, d + 0.02); n.onended = () => p.disconnect();
  }
  clack(v = 0.2, pan = 0) { this.shot('clack', { v, pan, out: this.sfx }); }
  /** 驼铃：闷闷的一声，紧跟着半声 */
  camel(v = 0.2, pan = 0) { if (!this.on) return; const T = this.ctx.currentTime, b = this.B.bell_A4 || this.B.bell_D4; if (!b) return; const r = 0.5 + 0.02 * this.seed(); this._play(b, { v: v * 0.3, rate: r, pan, lp: 1500, out: this.sfx, t: T }); this._play(b, { v: v * 0.13, rate: r * 1.19, pan, lp: 1300, out: this.sfx, t: T + 0.24 }); }
  /** 鸣沙：沙子滑下来，整座沙山低低地嗡一声 */
  dune(v = 0.2, pan = 0) { const b = this.on && this.B.xiao_D3; if (b) for (const [r, k] of [[0.5, 1], [0.374, 0.7]]) this._play(b, { v: v * k, rate: r, pan, lp: 420, atk: 1.6, out: this.sfx }); }
  chime(m, v = 0.1, pan = 0, t = 0) { this.inst('bell', m, { v, pan, t }); }
  /** 檐角的铜铎：手钟的真实录音，收短了尾音。near 1 在塔下，0 在天边；越远高处的亮音越少 */
  duo(m, v = 0.1, near = 1, pan = 0, t = 0) {
    if (!this.on || this.voices > 30) return; v *= 0.2 * this.gainOf('wind'); if (v < 0.0025) return; let q = null; for (const p of INST.bell) if (this.B[p[1]] && (!q || Math.abs(p[0] - m) < Math.abs(q[0] - m))) q = p;
    if (q) this._play(this.B[q[1]], { v, rate: Math.pow(2, (m - q[0]) / 12), pan, t, lp: 1500 + 7500 * near * near, dur: 1.5 + 0.9 * Math.random(), out: this.sfx });
  }
  /** 远处寺里的钟：管钟与锣的真实录音放慢到钟的音高 */
  bell(v = 0.5, pan = 0) { if (!this.on) return; const o = { out: this.sfx, pan }; const b = this.B.deep_C3; if (b) this._play(b, { v: v * 0.6, rate: 0.42, ...o, lp: 1500 }); this.shot('gong', { v: v * 0.55, rate: 0.62, lp: 900, ...o }); }
  thunder(v = 0.5, far = 0.5, pan = 0) { this.shot(far > 0.5 ? 'thunder_2' : 'thunder_1', { v, pan, rate: 0.8 + Math.random() * 0.3, lp: 2600 - far * 1900, out: this.sfx }); }
  purr() { if (!this.on) return; const c = this.ctx, t = c.currentTime, b = this._hiss(); for (let k = 0; k < 4; k++) { const s = t + k * 0.95, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(), e = c.createGain(); n.buffer = b; f.type = 'lowpass'; f.frequency.value = 240; l.frequency.value = k % 2 ? 23 : 26; lg.gain.value = 0.5; g.gain.value = 0.5; l.connect(lg).connect(g.gain); e.gain.setValueAtTime(0, s); e.gain.linearRampToValueAtTime(0.3, s + 0.25); e.gain.linearRampToValueAtTime(0, s + 0.88); n.connect(f).connect(g).connect(e).connect(this.dry); n.start(s); l.start(s); n.stop(s + 0.9); l.stop(s + 0.9); } }

  // —— 环境：由河的位置决定，每半秒缓缓靠拢 ——
  setAmb(p) { this.ambP = p; }
  setKey(k) { this.want = k; }
  /** 音级 → midi。100 起是抚琴用的十二律：100 是最低那根弦的 do，每加一高半音 */
  deg(d, oct = 0) { const S = this.S; if (d >= 100) return (S.do || 38) + d - 100 + 12 * oct; const m = MODES[S.mode], o = Math.floor(d / 5); return S.root + m[((d % 5) + 5) % 5] + 12 * (o + oct); }
  gliss(up = true, n = 9, v = 0.14, kind = 'harp', gap = 0.075) { if (!this.on) return; const t = this.ctx.currentTime; for (let i = 0; i < n; i++) this.inst(kind, this.deg(up ? i + 3 : n + 2 - i), { t: t + i * gap + i * i * 0.002, v: v * (0.55 + 0.45 * i / n), pan: -0.5 + i / n }); }
  /** 第 i 根弦，按在第 k 个徽位：每往右一格高一个音，都落在五声里 */
  string(d, v = 0.6, t = 0) { const m = this.deg(d), h = clamp((m - 66) / 18), o = { pan: -0.35 + 0.7 * ((d - 100) % 12) / 11, t: t && this.ctx ? this.ctx.currentTime + t : 0 }; /* 越高越轻、越柔，底下垫一点竖琴的真音，余韵就不单薄 */ this.inst('zheng', m, { ...o, v: v * (0.7 - 0.2 * h) }); if (h > 0) this.inst('harp', m, { ...o, v: v * 0.34 * h }); }

  tick(dt = 0.016) {
    this.energy *= Math.exp(-dt * 1.4); if (!this.on) return; const c = this.ctx, now = c.currentTime, r = this.seed; if (c.state !== 'running') { this.wakeT = (this.wakeT || 0) + dt; if (this.wakeT > 1.5) { this.wakeT = 0; this.wake(); } return; }
    if (now > (this.nextMix || 0)) {
      this.nextMix = now + 0.5; this.mix();
      // 看护：输出若坏掉（NaN）或无故寂静十秒，整条声音链重建
      this.meter.getFloatTimeDomainData(this.mbuf); let e = 0; for (const x of this.mbuf) e += x * x; const bad = !isFinite(e), mute = this.vol > 0.05 && this.se < 0.5 && now > 12 && e < 1e-9; this.quiet = mute ? this.quiet + 0.5 : 0; if (bad || this.quiet > 10) { this.quiet = 0; this.revived++; this.build(); this.mufK = this.echoK = 0; }
    }
    if (now > (this.nextAmb || 0)) { // 鸟、滴水、鸮：一声一声地来，不是循环
      this.nextAmb = now + 1.6 + r() * 3.4; const p = this.ambP, bg = this.gainOf('bug'), bird = (p.birds || 0) * bg, pan = r() * 1.6 - 0.8, far = 0.3 + r() * 0.7;
      if (r() < bird) { const id = ['oriole_1', 'oriole_2', 'robin', 'warbler', 'warbler', 'thrush_1', 'thrush_2'][r() * 7 | 0]; this.shot(id, { v: 0.2 * far * (0.5 + bird), rate: 0.94 + r() * 0.12, pan, out: this.sfx, lp: 3500 + far * 9000 }); }
      if (r() < (p.owl || 0) * 0.3) this.shot('owl', { v: 0.12 * bg, pan, out: this.sfx }); if (r() < 0.25) this.drop(0.03 + r() * 0.04, pan, now + r(), r());
      if (r() < (p.crane || 0) * 0.2) this.shot(r() < 0.5 ? 'crane_1' : 'crane_2', { v: 0.07, pan, lp: 2200, out: this.sfx }); if (r() < (p.gust || 0) * 0.35) this.rustle(0.08 + r() * 0.08, pan, 0.8);
    }
    this.next ??= now + 2; if (this.next < now - 2) this.next = now + 0.4;
    while (this.next < now + (document.hidden ? 4 : 1)) {
      this.key !== this.want && KEYS[this.want] && (this.S = KEYS[this.want], this.key = this.want);
      const t0 = this.next, L = this.S.bar, b = this.bar = (this.bar ?? -1) + 1, ch = CHORDS[(b >> 1) % CHORDS.length], h = () => r() * 0.05, busy = this.energy > 0.5, dn = this.dens ?? 0.6, aw = this.away || 0;
      // 低处两三个琴音托底；玩的人在弹时，伴奏让开
      if (r() < 0.12 + dn * 1.5) this.inst('harp', this.deg(ch[0]) - 12, { t: t0 + h(), v: 0.16 + 0.14 * Math.min(1, dn * 1.4), pan: -0.15, out: this.music }); if (r() < 1.05 * dn) this.inst('harp', this.deg(ch[1]), { t: t0 + L * 0.25 + h(), v: 0.17, pan: 0.2, out: this.music }); if (r() < 0.85 * dn) this.inst('harp', this.deg(ch[2]), { t: t0 + L * 0.5 + h(), v: 0.15, pan: -0.3, out: this.music });
      if (!busy && r() < 0.06 + 0.8 * dn) { let i = r() * PHRASES.length | 0; if (i === this.lastPhrase) i = (i + 1) % PHRASES.length; this.lastPhrase = i; const kind = r() < 0.7 ? 'zheng' : 'harp', off = L * (0.12 + r() * 0.3), u = L / 7; for (const [d, q] of PHRASES[i]) this.inst(d <= 6 && kind === 'zheng' && r() < 0.3 ? 'yin' : kind, this.deg(d), { t: t0 + off + q * u + h(), v: 0.15 + r() * 0.1, pan: 0.1 + r() * 0.2, out: this.music, bend: r() < 0.12 ? -1 : 0 }); }
      /* 水镇里再添一声相和 */ if (!busy && dn > 0.85 && b % 2 && r() < 0.6) this.inst('zheng', this.deg(ch[1] + 5), { t: t0 + L * 0.72 + h(), v: 0.1, pan: 0.35, out: this.music });
      if (!busy && aw > 0.5 && b % 3 === 1) { /* 空水与雪里：极远的一两声箫 */ let q = L * 0.2, d = 5 + (r() * 3 | 0); for (let i = 0; i < 2; i++) { this.inst('xiao', this.deg(d), { t: t0 + q, v: 0.034, atk: 0.4, dur: 2.6, out: this.music, pan: -0.45 }); d -= 1 + (r() * 2 | 0); q += 2.4; } }
      if (!busy && aw < 0.5 && b % 6 === 4 && r() < 0.35 + 0.45 * dn) { let q = L * 0.15, d = 5 + (r() * 3 | 0); for (let i = 0; i < 4; i++) { const n = [1.5, 1, 2.2, 1.6][(i + b) % 4]; this.inst('xiao', this.deg(d), { t: t0 + q, v: 0.075, atk: 0.16, dur: n + 0.45, bend: i && r() < 0.35 ? -0.8 : 0, out: this.music, pan: 0.5 }); d += r() < 0.5 ? -1 : r() < 0.6 ? 1 : 2; q += n; } }
      this.next += L;
    }
  }
}
