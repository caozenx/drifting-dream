import { clamp } from './util.js';
import { view } from './view.js';

/** 统一输入：一指按住=行舟/蓄息；按着船拖=转视角，松手回正；双指或右键拖动=环顾；键盘同理 */
export class Input {
  constructor(el) {
    this.el = el; this.keys = new Set(); this.p = new Map(); this.hold = false; this.x = 0; this.y = 0; this.taps = []; this.orbX = 0; this.orbY = 0; this.grab = 0; /* 1 按在船上 2 正拖着转视角 */ this.back = false; this.zoom = 1; this.last = performance.now(); this.presses = 0; this.enabled = true; this.space = false; this.hx = view.w / 2; this.hy = view.h / 2; this.stick = [0, 0]; this.tilt = null;
    const act = () => { this.last = performance.now(); };
    /* 碰了河面，就不再是在打字：把还留着的输入焦点收掉，输入法也就不会再弹出来 */
    el.addEventListener('pointerdown', () => { const a = document.activeElement; if (a && a !== document.body) a.blur?.(); });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => { const m = view.xy(e); act(); try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件无捕获 */ } this.p.set(e.pointerId, { x: m.x, y: m.y, sx: m.x, sy: m.y, t: performance.now(), b: e.button }); if (e.button === 0 && this.p.size === 1) { this.hold = true; this.x = m.x; this.y = m.y; this.presses++; this.grab = this.onGrab?.(m.x, m.y) ? 1 : 0; } else { this.hold = false; this.grab = 0; this.back = false; } });
    el.addEventListener('pointermove', e => { const m = view.xy(e); this.hx = m.x; this.hy = m.y; const q = this.p.get(e.pointerId); if (!q) return; act(); const dx = m.x - q.x, dy = m.y - q.y; q.x = m.x; q.y = m.y; if (this.grab && this.p.size === 1) { this.x = m.x; this.y = m.y; if (this.grab === 1) { if (Math.hypot(m.x - q.sx, m.y - q.sy) < 12) return; this.grab = 2; this.back = false; this.onDrag?.(); } /* 左右最多转到侧面；往下拉升到头顶俯看为止 */ this.orbX = clamp(this.orbX - dx * 4.4 / clamp(view.w, 420, 1000), -1.4, 1.4); this.orbY = clamp(this.orbY + dy * 3.6 / clamp(view.h, 420, 900), -0.18, 1.2); return; } if (this.p.size >= 2 || q.b === 2) { const k = this.p.size >= 2 ? 0.5 : 1; this.orbX -= dx * 0.0045 * k; this.orbY = clamp(this.orbY + dy * 0.003 * k, -0.22, 0.75); if (this.p.size === 2) { const [a, b] = [...this.p.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (this.pd) this.zoom = clamp(this.zoom * this.pd / d, 0.6, 1.7); this.pd = d; } } else { this.x = m.x; this.y = m.y; } });
    const up = e => { const m = view.xy(e); const q = this.p.get(e.pointerId); this.p.delete(e.pointerId); this.pd = 0; if (!this.p.size) this.hold = false; if (this.grab === 2) this.back = true; this.grab = 0; if (q && q.b === 0 && e.type === 'pointerup' && performance.now() - q.t < 320 && Math.hypot(q.x - q.sx, q.y - q.sy) < 12) this.taps.push({ x: m.x, y: m.y }); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); this.zoom = clamp(this.zoom * (1 + Math.sign(e.deltaY) * 0.05), 0.6, 1.7); }, { passive: false });
    /* 触控板双指横滑在 Mac 上是“后退／前进”：琴面、菜单上都拦住，弹琴时碰到才不会把整页退走又重开。能上下滚的地方照常滚 */
    addEventListener('wheel', e => { if (e.defaultPrevented || e.ctrlKey) return; if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.target.closest?.('.body,.paper,textarea')) e.preventDefault(); }, { passive: false });
    // 只有真在打字时才让开；拖过音量滑块后焦点还留在滑块上，方向键照样归船。按键看位置不看字符，中文输入法、大小写都不影响
    const typing = e => { const t = e.target; if (t.readOnly || t.matches?.('input,textarea') && !t.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })) return false; return t.isContentEditable || t.matches?.('textarea, input:not([type=range]):not([type=checkbox]):not([type=button])'); };
    const name = e => { const c = e.code || ''; return c.startsWith('Key') ? c.slice(3).toLowerCase() : c.startsWith('Arrow') || c === 'Enter' ? c.toLowerCase() : c === 'Space' ? ' ' : (e.key || '').toLowerCase(); };
    addEventListener('keydown', e => { if (typing(e)) return; if (e.metaKey || e.ctrlKey || e.altKey) { this.keys.clear(); return; } act(); const k = name(e); if ((k === ' ' || k === 'enter') && !e.target.matches?.('button')) { if (!this.space) this.presses++; this.space = true; e.preventDefault(); } if (k.startsWith('arrow')) { e.preventDefault(); if (e.target.matches?.('input')) e.target.blur(); } this.keys.delete(k); this.keys.add(k); this.onKey?.(k, e); });
    addEventListener('keyup', e => { const k = name(e); if (k === ' ' || k === 'enter') this.space = false; this.keys.delete(k); if (e.key === 'Meta' || e.key === 'Control' || e.key === 'Alt') this.keys.clear(); /* 按着 ⌘ 时系统不报别的键松开 */ });
    addEventListener('blur', () => { this.keys.clear(); this.space = false; this.hold = false; if (this.grab === 2) this.back = true; this.grab = 0; this.p.clear(); });
  }
  get idle() { return (performance.now() - this.last) / 1000; }
  get act() { return (this.hold && this.p.size < 2 && !this.grab) || this.space; }
  /** 前后左右：键盘、摇杆、倾斜手机合在一起，-1..1 */
  axis() { const [h, v] = this.keyAxis(), T = !this.tilt ? [0, 0] : this.tilt; return [clamp(h + this.stick[0] + T[0], -1, 1), clamp(v + this.stick[1] + T[1], -1, 1)]; }
  /** 倾斜开船：先拿稳三秒校准，取这段时间的平均握姿为平；之后左右倾转向，前倾快、后倾退。
   *  tell(3|2|1) 倒数，tell(0) 开始，tell(-1) 收不到信号。转了屏会重新校准 */
  async tiltOn(tell) {
    const D = window.DeviceOrientationEvent; if (!D) return tell(-1); try { if (D.requestPermission && await D.requestPermission() !== 'granted') return tell(-1); } catch { return tell(-1); }
    this.tiltOff(); const T = this.tilt = [0, 0], R = Math.PI / 180, CAL = 3000; let S = [], N = null, ang = null, t0 = 0, said = 0, tp = 0;
    const wrap = d => d > 180 ? d - 360 : d < -180 ? d + 360 : d, bend = (x, r) => { const k = clamp((Math.abs(x) - 3) / r, 0, 1); return Math.sign(x) * k ** 1.3; }; // 三度以内算手抖，往外先柔后快
    this.tf = e => {
      if (e.beta == null || this.tilt !== T) return; const now = performance.now(), b = e.beta * R, c = e.gamma * R, ux = -Math.cos(b) * Math.sin(c), uy = Math.sin(b), uz = Math.cos(b) * Math.cos(c), a0 = (screen.orientation?.angle ?? window.orientation ?? 0) + (view.rot ? 90 : 0), a = a0 * R, sx = ux * Math.cos(a) - uy * Math.sin(a), sy = ux * Math.sin(a) + uy * Math.cos(a), roll = Math.asin(clamp(-sx, -1, 1)) / R, pitch = Math.atan2(sy, uz) / R;
      if (ang !== a0) { ang = a0; N = null; S = []; t0 = now; said = 0; T[0] = T[1] = 0; }
      if (!N) { S.push([now, roll, pitch]); const left = Math.ceil((CAL - (now - t0)) / 1000); if (left > 0) { if (left !== said) tell(said = left); return; }
        const U = S.filter(q => now - q[0] < 2000), p0 = U[0][2], m = k => U.reduce((v, q) => v + k(q), 0) / U.length; N = [m(q => q[1]), p0 + m(q => wrap(q[2] - p0))]; S = []; tp = now; tell(0); return; } // 头一秒手还在点按钮，不算
      const k = 1 - Math.exp(-(now - tp) / 110); tp = now; T[0] += (bend(roll - N[0], 14) - T[0]) * k; T[1] += (bend(wrap(N[1] - pitch), 17) - T[1]) * k; if (Math.hypot(...T) > 0.05) this.last = now;
    };
    addEventListener('deviceorientation', this.tf); this.tw = setTimeout(() => { if (ang == null) { this.tiltOff(); tell(-1); } }, 1800);
  }
  tiltOff() { clearTimeout(this.tw); if (this.tf) removeEventListener('deviceorientation', this.tf); this.tf = null; this.tilt = null; }
  /** 相反的两个键都按着，听后按的那个 */
  keyAxis() { let h = 0, v = 0; for (const k of this.keys) { if (k === 'd' || k === 'arrowright') h = 1; else if (k === 'a' || k === 'arrowleft') h = -1; else if (k === 'w' || k === 'arrowup') v = 1; else if (k === 's' || k === 'arrowdown') v = -1; } return [h, v]; }
}
