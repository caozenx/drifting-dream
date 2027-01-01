import { clamp } from '../core/util.js';
import { sOf } from '../world/river.js';
import { scene } from './terms.js';
import { now } from './almanac.js';

/** 缩小、压成图：交给后台线程做，河面不停顿。老浏览器就在这边做 */
const JOB = `onmessage=async e=>{const{b,W,H}=e.data;try{const c=new OffscreenCanvas(W,H),x=c.getContext('2d',{alpha:false,willReadFrequently:true});x.drawImage(b,0,0,W,H);b.close();postMessage(await c.convertToBlob({type:'image/jpeg',quality:.86}))}catch(q){postMessage(null)}}`;
async function press(cv, X, Y, w, h) {
  if (typeof OffscreenCanvas !== 'undefined' && OffscreenCanvas.prototype.convertToBlob) { const b = await createImageBitmap(cv, X, Y, w, h), u = URL.createObjectURL(new Blob([JOB], { type: 'text/javascript' })), k = new Worker(u); return new Promise((ok, no) => { k.onmessage = e => ok(e.data); k.onerror = no; setTimeout(no, 9000); k.postMessage({ b, W: CW, H: CH }, [b]); }).finally(() => { k.terminate(); URL.revokeObjectURL(u); }); }
  const c = document.createElement('canvas'); c.width = CW; c.height = CH; c.getContext('2d', { alpha: false }).drawImage(cv, X, Y, w, h, 0, 0, CW, CH); return new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
}

/** 每一处最入画的一段：[从, 到]。走进这段、镜头又正着时，把眼前那一帧收下来 */
const SPAN = [[8, 60], [100, 330], [500, 600], [665, 760], [820, 1010], [1110, 1260], [1350, 1480], [1560, 1680], [1770, 1930], [2060, 2270], [2490, 2690]];
/** 画框的尺寸；收下来的那一帧稍大一些 */
const CW = 1080, CH = 720, BOAT = new Set([0, 4, 6, 9]), SIDE = [0, 1, 0, 1, 0, 0, 0, 1, 1, 0];
const DB = 'drifting-dream', ST = 'scroll';
const db = () => new Promise((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore(ST); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const tx = async (mode, f) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction(ST, mode), r = f(t.objectStore(ST)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };

/**
 * 一圈成一卷：一路上经过每一处时，留下当时真正看见的那一帧（不另外渲染），
 * 连同那时的节气、时辰、天气。走完一圈，裱成一幅从右往左展开的手卷。
 */
export class Scroll {
  constructor(g) { this.g = g; this.f = new Map(); this.t = 0; this.busy = false; this.pick = -1; if ('indexedDB' in window) tx('readonly', s => s.get('now')).then(v => { if (Array.isArray(v)) for (const q of v) if (q?.b instanceof Blob && q.i >= 0 && q.i < 10 && !this.f.has(q.i)) this.f.set(q.i, q); }).catch(() => {}); }
  get n() { return this.f.size; }
  save() { tx('readwrite', s => s.put([...this.f.values()], 'now')).catch(() => {}); }
  /** 每帧画完之后来看一眼，合适就收 */
  after(dt) {
    const g = this.g; if (this.busy || g.mode !== 'play' || (this.t += dt) < 0.5) return; this.t = 0; const s = sOf(g.boat.pos.z), i = SPAN.findIndex(([a, b]) => s >= a && s <= b); if (i < 0) { this.pick = -1; return; }
    if (this.pick === i) return; const [a, b] = SPAN[i], late = (s - a) / (b - a), S = g.camS; /* 先等好时候：正着看、没停着面板、没沉在水下；快过去了就将就 */
    if (g.ui.modal || g.mo.rising || S.w > 0.05 || g.mo.sl || g.cave.on || g.yr.k > 0.5 || G0(g) || Math.abs(S.oy) > 0.35 || Math.abs(S.ox) > (late > 0.7 ? 1.4 : 0.6) || late < 0.12 && this.f.has(i)) return; this.pick = i; this.take(i);
  }
  /** 四处带着船，其余只取一侧的岸，免得十幅里都是同一只船。眼前这一帧原样交给后台，这边不等 */
  take(i) {
    const g = this.g, W = g.engine.canvas.width, H = g.engine.canvas.height, tr = CW / CH, tall = W / H < 1.1; let w, h, X, Y;
    if (BOAT.has(i)) { if (W / H > tr) { h = H; w = h * tr; } else { w = W; h = w / tr; } X = (W - w) / 2; Y = (H - h) * (tall ? 0.6 : 0.52); } else if (tall) { w = W; h = w / tr; X = 0; Y = Math.max(0, H * 0.53 - h); } else { w = Math.min(W * 0.43, H * 0.62 * tr); h = w / tr; X = SIDE[i] ? W - w : 0; Y = clamp(H * 0.36 - h * 0.5, 0, H - h); }
    const q = scene(g.env.hour, g.env.cur), d = now(), m = { i, t: q.t, w: q.w[0], n: g.alm.name[0], d: `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`, at: Date.now() }; this.busy = true;
    press(g.engine.canvas, X | 0, Y | 0, w | 0, h | 0).then(b => { this.busy = false; if (!b) return; m.b = b; this.f.set(i, m); this.save(); }).catch(() => { this.busy = false; });
  }
  /** 走完一圈，「拓」里就多出「长卷」；不提示 */
  lap() { if (this.n >= 7 && !this.g.save.juan) { this.g.save.juan = 1; this.g.persist(); } }
  get ready() { return (this.g.save.juan || this.g.save.loops > 0) && this.n >= 3; }
  /** 裱成一幅手卷 */
  async mount(names) { const { mount } = await import('./mount.js'); return mount([...this.f.values()].sort((a, b) => a.i - b.i), names, BOAT); }
}
const G0 = g => g.engine.post.uVeil.value > 0.05;
