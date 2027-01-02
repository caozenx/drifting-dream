/**
 * 背景的琴曲。每段河一支自己的慢曲，四句：起、承、转、合，落在主音上；弹两叠，歇一阵，再来。
 * 记谱：音级/拍数/指法。音级按当地的五声音阶数（0 是主音，5 是高八度），所以换调不用改谱。
 *   b 句头垫一根空弦  s 绰（从下滑上来）  z 注（从上滑下来）  y 吟（按着轻轻颤）  h 泛音（清、远）  g 走手（不再弹，滑到下一个音）
 * 曲调是照古琴的路数新写的，不是哪首传世琴曲。
 */
export const QU = {
  mist: ['0/2/b 3/1 4/1/s 5/3/y', '6/1.5 5/.5 4/1 3/1/z 4/1 3/3/y', '5/1/b 7/2/s 6/1 5/1 4/.5 5/.5 3/3/y', '4/1 3/1 1/1/s 0/1 -1/1 0/4/by'],
  peach: ['3/1/b 5/1.5 6/.5 7/2/y 5/1 6/2.5/y', '7/1 8/1/s 7/.5 6/.5 5/1 3/1 4/3/y', '5/.5/b 6/.5 5/1 3/1 4/1/z 3/.5 1/.5 2/3/y', '3/1 4/.5 3/.5 1/1/s 2/1 1/1 0/4/by'],
  bamboo: ['0/1.5/b 2/.5 3/2/y 4/1 3/3', '5/2/s 4/1 3/.5 2/.5 3/3/y', '3/1/b 5/1 6/2/y 5/.5 4/.5 3/1/g 4/3', '3/1 2/1/z 1/.5 2/.5 0/1 -2/1/s 0/4/by'],
  lotus: ['5/2/b 4/1 3/1/s 4/3/y', '3/1 2/1 3/.5 4/.5 5/1 3/3/y', '7/1.5/bs 6/.5 5/1 6/1 4/1/g 5/3', '4/1 3/.5 2/.5 1/1.5/s 2/.5 0/4/by'],
  reed: ['7/2/b 6/.5 5/.5 6/1/s 5/3/y', '5/1 4/1 3/1/z 4/1 2/3/y', '3/1/b 4/1 5/2/y 7/1 5/1/g 4/2.5', '3/1 2/1 0/1 1/1/s 0/4/by'],
  town: ['3/1/b 4/.5 5/.5 4/1 3/1 2/1 3/2.5/y', '5/1 6/.5 5/.5 4/1/s 3/1 1/1 2/2.5/y', '7/1/b 5/1 6/1/z 5/.5 4/.5 5/3/y', '4/.5 3/.5 2/1 3/1 1/1/s 0/4/by'],
  maple: ['5/2.5/bs 3/.5 4/1 2/3/y', '3/1 4/.5 3/.5 2/1/z 0/1 1/3/y', '2/1/b 3/1/s 5/2/y 6/1 5/1/g 4/2.5', '3/1.5 2/.5 1/1 -1/1/s 0/4/by'],
  snow: ['5/2/hb 8/2/h 7/3.5/h', '6/2/h 5/1/h 3/4/h', '3/2/b 4/1/s 5/4/y', '2/2/h 3/1/h 0/5/hb'],
  sand: ['0/2/b 3/2/s 2/1 3/3/y', '5/1.5 6/.5 5/1 3/1/z 4/3/y', '7/2/bs 6/1 5/.5 6/.5 5/1/g 3/3', '2/1.5 3/.5 1/1 0/1 -1/1/s 0/4/by'],
  star: ['3/2/hb 5/1/h 6/1/h 8/4/h', '7/1.5/y 6/.5 5/1 3/1 5/3/y', '4/1/b 5/1 7/2/s 6/1 3/3/y', '5/1/h 3/1/h 1/2/h 0/4/hb'],
};
const read = s => s.split(' ').map(q => { const [d, b, o = ''] = q.split('/'); return { d: +d, b: +b, o }; });
/** 一个音按下去以后音高怎么走（半音），每 1/40 秒一格：绰注滑进来，吟在站稳之后慢慢起、慢慢收，走手滑去下一个音 */
function path(o, to, T) {
  const n = Math.max(8, Math.ceil(T * 40)), L = new Float32Array(n), a = o.includes('s') ? -1.6 : o.includes('z') ? 1.4 : 0;
  for (let i = 0; i < n; i++) { const t = i / 40, u = Math.min(1, t / 0.24); let v = a * (1 - u) * (1 - u); if (o.includes('y') && t > 0.45) v += 0.17 * Math.sin((t - 0.45) * 26) * Math.min(1, (t - 0.45) / 0.5) * Math.exp(-(t - 0.45) * 0.75); if (to) { const g = Math.min(1, Math.max(0, (t - to.at) / 0.34)); v += to.by * g * g * (3 - 2 * g); } L[i] = v; }
  return L;
}
export class Qu {
  constructor(r) { this.r = r; this.i = 0; this.turn = 0; this.q = []; this.t = null; this.key = ''; }
  /** 把下一句排成一个个有时刻的音。拍子活：句中略赶，句尾放慢 */
  phrase(a, t0, far) {
    const r = this.r, N = read((QU[a.key] || QU.mist)[this.i]), beat = a.S.bar / 6.1, all = N.reduce((s, n) => s + n.b, 0), two = this.turn & 1, harm = two && this.i === 0; let t = t0, c = 0;
    N.forEach((n, i) => {
      const p = c / all, arch = 0.75 + 0.45 * Math.sin(Math.PI * Math.min(1, p * 1.15 + 0.1)), T = n.b * beat * (1 + 0.16 * p * p), h = harm || n.o.includes('h'), m = a.deg(n.d), last = i === N.length - 1, at = t + (r() - 0.5) * 0.05;
      if (!(i && N[i - 1].o.includes('g'))) { const nx = N[i + 1], go = n.o.includes('g') && nx, v = (0.2 + 0.03 * r()) * arch * (last ? 0.9 : 1);
        this.q.push({ t: at, m: h ? m + 12 : m, v: h ? v * 0.5 : v, h, path: h || !/[szyg]/.test(n.o) ? null : path(n.o, go ? { at: T, by: a.deg(nx.d) - m } : null, go ? T + nx.b * beat * 0.9 : Math.max(0.6, Math.min(3.2, T))) });
        if (n.o.includes('b')) this.q.push({ t: at - (last ? 0 : 0.06), m: a.deg(0) - 12, v: 0.17, low: 1 }); }
      /* 第二叠：长音处远远一声箫相和 */ if ((two || far) && n.b >= 2 && (this.i & 1 || far)) this.q.push({ t: at + 0.35, m: m + (m < 62 ? 12 : 0), v: far ? 0.036 : 0.045, xiao: Math.min(4.5, T + 0.7) });
      t += T; c += n.b;
    });
    this.q.sort((x, y) => x.t - y.t); return t;
  }
  /** dens 疏密 0..1，busy 玩的人正在弹，far 只剩远处的箫 */
  tick(a, now, ahead, dens, busy, far) {
    this.t ??= now + 2.5; if (this.t < now - 3) this.t = now + 1;
    if (this.key !== a.key) { this.key = a.key; this.i = 0; this.turn = 0; }
    if (this.t < now + ahead && !this.q.length) {
      if (busy || dens < 0.06) this.t = now + 2.2; /* 让着弹琴的人；空水处不响 */
      else { const end = this.phrase(a, this.t, far), b = a.S.bar / 6.1; let gap = b * (1.1 + 1.3 * (1 - dens)); if (++this.i > 3) { this.i = 0; this.turn++; gap = this.turn & 1 ? b * 4 : 9 + 16 * (1 - dens) + 5 * this.r(); } this.t = end + gap; }
    }
    while (this.q.length && this.q[0].t < now + ahead) { const n = this.q.shift(); if (n.t < now - 0.5) continue; const k = busy ? 0.45 : 1, t = Math.max(now, n.t), out = a.music;
      if (n.xiao) a.inst('xiao', n.m, { t, v: n.v * k, atk: 0.35, dur: n.xiao, out, pan: 0.45 });
      else if (n.h) { a.inst('harp', n.m, { t, v: n.v * k, out, pan: 0.05, lp: 5200 }); a.inst('zheng', n.m, { t, v: n.v * 0.35 * k, out, pan: 0.05, lp: 3000 }); }
      else if (n.low) { a.inst('zheng', n.m, { t, v: n.v * k, out, pan: -0.12, lp: 1500 }); a.inst('harp', n.m, { t, v: n.v * 0.6 * k, out, pan: -0.12, lp: 1400 }); }
      else a.inst('zheng', n.m, { t, v: n.v * k, out, pan: 0.04, path: n.path, lp: 2300 + 7000 * n.v });
    }
  }
}
