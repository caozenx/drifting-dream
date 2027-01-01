import { zoo } from './game/beasts.js';
import { lotusFlowers, plant } from './world/flora.js';
import { houseMesh } from './world/houses.js';
import { person } from './world/critters.js';
import { Mesh } from 'three';
import { solidMaterial } from './core/glsl.js';
import './moved.js';
import * as River from './world/river.js';
import './styles/fonts.css';
import './styles/main.css';
import { Game } from './game/game.js';
import { startTrace } from './game/trace.js';
import { setNow } from './game/almanac.js';
import { HOLD } from './game/env.js';
import { SEA } from './game/weather.js';

async function boot() {
  const el = document.getElementById('boot');
  const cv = document.getElementById('stage');
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) { el.innerHTML = '<p>此处水墨难以晕开<br><small>需要支持 WebGL2 的浏览器</small></p>'; return; }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  try { await Promise.race([Promise.all([document.fonts.load('40px "Ma Shan Zheng"', '游船清梦'), document.fonts.load('40px "Zhi Mang Xing"', '游船清梦'), document.fonts.load('16px "LXGW WenKai"', '游船清梦')]), new Promise(r => setTimeout(r, 2500))]); } catch { /* 字体失败则用系统字体 */ }
  const q = new URLSearchParams(location.search); if (q.has('now')) setNow(q.get('now')); if (q.has('dbg')) { if (q.has('h')) HOLD.h = +q.get('h'); if (q.has('w')) HOLD.w = q.get('w'); if (q.has('k')) HOLD.k = +q.get('k'); if (q.has('air')) HOLD.air = +q.get('air'); if (q.has('dir')) HOLD.dir = +q.get('dir') * Math.PI / 180; } 
  /* 重活拆成小段，干几毫秒就让出一帧：有的浏览器（iPhone 上尤其）网页一忙，加载动画就跟着停住 */
  let t0 = performance.now(); const breathe = async (ms = 7) => { if (performance.now() - t0 < ms) return; await new Promise(r => { let on = 0; const go = () => { if (!on++) r(); }; if (document.hidden) setTimeout(go); else { requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 200); } }); t0 = performance.now(); };
  await breathe(0); const g = new Game(); for (const _ of g.load(cv)) await breathe();
  startTrace(g); if (q.has('manual')) g.manual = true;
  const c = q.get('s');
  { const st = g.stream, z = -(c != null ? +c || 0 : g.alm.start()); for (let i = 0; i < 3000; i++) { st.update(z, 9); if (!st.job && !st.wait?.length && st.want(z).every(n => st.map.has(n))) break; await breathe(0); } }
  if (c != null) g.go(c, { instant: true }); else g.title();
  if (q.has('dbg')) { window.__g = g; g.zoo = zoo(g); g.lotusTest = lotusFlowers; g.plantTest = plant; window.__R = River; g.houseTest = houseMesh; g.personTest = o => new Mesh(person(o), solidMaterial()); window.__SEA = SEA; if (q.has('sea')) SEA.k = +q.get('sea'); }
  if (!g.manual) { await breathe(0); const ok = g.engine.precompile(g.scene); for (let i = 0; i < 240 && !ok(); i++) await breathe(0); } /* 着色器在后台编好了再开画 */
  g.run(); /* 等河面真的画出来了再淡开，中间不露黑底 */ let n = 0; const lift = () => { if (n++ < 6 && !document.hidden) return requestAnimationFrame(lift); el.classList.add('gone'); setTimeout(() => el.remove(), 3000); g.audio.warm(); /* 声音和其余的字等画面开了再取，不抢开场的网速 */ setTimeout(() => document.fonts.forEach(f => f.load().catch(() => {})), 2500); }; lift();
}
boot();
