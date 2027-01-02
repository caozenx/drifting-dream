import { clamp, lerp, smooth, rng, R, rr } from '../core/util.js';
import { G } from '../core/glsl.js';
import { L, cx, hw } from '../world/river.js';

/** 立着的三座木塔（枫山寺里、枫林路边、雪岭古寺）：[河上的位置, 哪边, 离水多远, 多响] */
const TOWER = [[1606, 1, 55, 0.85], [1664, 1, 31, 1], [1923, 1, 60, 1]];
const FAR = 165, CLOSE = 30;

/**
 * 塔上的铜铎。风推着铃下的铜叶，铃舌才碰得响：风小时隔很久叮一两声，一阵风扫过，几只先后响起来，又先后歇下去。
 * 离得越近越清亮，远了只剩模糊的一点；在哪边就从哪边传来。每只铃的音高是铸成时就定了的，不随曲子变。
 */
export class Chimes {
  constructor(g) { this.g = g; this.t = TOWER.map((_, k) => { const r = rng(k * 31 + 7); return { T: rr(0.5, 2), P: [0, 2, 4, 7, 9, 12, 14, 16].map(p => 81.5 + k * 0.7 + p * 0.9 + r.range(-0.3, 0.3)) }; }); }
  update(dt, s) {
    const g = this.g, a = g.audio, b = g.boat; if (!a.on || g.cave.on) return;
    TOWER.forEach(([S, sd, off, loud], k) => {
      const q = this.t[k], d = ((S - s) % L + L * 1.5) % L - L / 2; if (Math.abs(d) > FAR) return;
      const z = b.pos.z - d, x = cx(z) + sd * (hw(z) + off), D = Math.hypot(x - b.pos.x, d, 12), n = Math.pow(smooth(FAR, CLOSE, D), 1.7); if (n < 0.01) return;
      const u = G.uGust.value, e = (z - u.x + x * 0.25) / 16, gust = Math.exp(-e * e) * Math.min(1, u.y), w = clamp(0.12 + 0.75 * G.uAirK.value + 0.7 * gust);
      if (gust > 0.35) { if (!q.on) { q.on = 1; q.T = Math.min(q.T, rr(0, 0.6)); } } else if (gust < 0.1) q.on = 0; if ((q.T -= dt) > 0) return; q.T = lerp(rr(5, 10), rr(3.2, 6.5), w);
      const f = b.fwd, pan = clamp((-(x - b.pos.x) * f.z + (z - b.pos.z) * f.x) / Math.max(20, D), -0.8, 0.8), N = 1 + Math.round(w * rr(0.5, 4)), T = a.ctx.currentTime, span = lerp(0.7, 2.6, w);
      for (let i = 0; i < N; i++) { const c = (i + 0.6 * R()) / N, h = Math.sin(Math.PI * (0.2 + 0.7 * c)), m = q.P[R() * q.P.length | 0]; let t = T + c * span, v = (0.35 + 0.65 * w) * h * rr(0.45, 1); for (let j = 0; j < 1 + (R() < 0.2 + 0.35 * w) + (R() < 0.2 * w); j++) { a.duo(m, v * n * loud, n, pan + rr(-0.07, 0.07), t); t += rr(0.16, 0.42); v *= rr(0.4, 0.7); } }
    });
  }
}
