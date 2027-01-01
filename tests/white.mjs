// 雾里远处会不会白成一片：沿河各处拍图，并量「远水」和「远岸」差多少亮度。node tests/white.mjs [网页] [前缀]
import { chromium } from 'playwright-core';
const F = process.argv[2] || process.cwd() + '/dist/index.html', N = process.argv[3] || 'wh';
const J = [[250, 8, 'mist', 0.6], [250, 10, 'mist', 1], [900, 12, 'mist', 1], [1200, 7, 'mist', 0.8], [1420, 17.5, 'mist', 1], [1850, 10, 'snow', 1], [2500, 9, 'mist', 1], [1100, 10, 'rain', 1], [2500, 22, 'mist', 1]];
const br = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const one = async ([s, h, w, k], i) => { const p = await br.newPage({ viewport: { width: 960, height: 560 } }); await p.goto(`file://${F}?dbg&manual&s=${s}&h=${h}&w=${w}&k=${k}&now=2026-10-14`); await p.waitForFunction(() => window.__g?.boat, null, { timeout: 40000 });
  const r = await p.evaluate(async () => { const g = __g, e = g.engine; while (g.mode !== 'play') { g.step(1 / 20); await new Promise(r => setTimeout(r)); } for (let i = 0; i < 90; i++) { g.step(1 / 30); if (i % 10 === 0) await new Promise(r => setTimeout(r)); } e.post.uVeil.value = 0; document.getElementById('boot')?.remove(); document.querySelectorAll('body > :not(canvas)').forEach(x => x.style.opacity = 0); e.render(); e.render(); const c = g.env.cur; return ['fog', 'mist', 'mistH', 'fogP', 'fogN', 'hill'].map(k => k + ' ' + (+c[k]).toFixed(4)).join('  ') + '  low #' + c.low.getHexString(); });
  await p.screenshot({ path: `tests/out/${N}_${i}.png` }); await p.close(); return `${i} s${s} ${h}时 ${w} ${k}: ${r}`; };
for (let i = 0; i < J.length; i += 3) (await Promise.all(J.slice(i, i + 3).map((j, q) => one(j, i + q)))).forEach(r => console.log(r)); await br.close();
