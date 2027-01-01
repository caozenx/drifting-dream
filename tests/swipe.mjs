// 双指横滑会不会被当成后退；刷新后有没有记下上次怎么停的。node tests/swipe.mjs
import { chromium } from 'playwright-core';
const br = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] }), p = await br.newPage({ viewport: { width: 1440, height: 860 } }), E = []; p.on('pageerror', e => E.push(e.message));
const ok = (n, v, x = '') => console.log(v ? 'PASS' : 'FAIL', n, x), U = `file://${process.cwd()}/dist/index.html?dbg&s=300&h=10`;
await p.goto(U); await p.waitForFunction(() => window.__g?.wild && !document.getElementById('boot'), null, { timeout: 30000 }); await p.evaluate(() => { window.__w = []; addEventListener('wheel', e => setTimeout(() => __w.push(e.defaultPrevented))); });
const roll = async (x, y, dx, dy) => { await p.evaluate(() => { __w.length = 0; }); await p.mouse.move(x, y); await p.mouse.wheel(dx, dy); await p.waitForTimeout(250); return p.evaluate(() => __w.at(-1)); };
ok('河面横滑拦住', await roll(700, 300, -200, 0)); await p.evaluate(() => __g.ui.openQin()); await p.waitForTimeout(900); ok('琴面横滑拦住', await roll(700, 740, -200, 5));
await p.waitForTimeout(4200); await p.evaluate(() => __g.ui.closeQin()); await p.evaluate(() => __g.ui.openBook()); await p.waitForTimeout(900); ok('菜单横滑拦住', await roll(700, 400, -200, 0)); ok('菜单上下照常滚', (await roll(700, 400, 0, 200)) === false);
await p.evaluate(() => { __g.ui.closeBook(); __g.ui.openQin(); }); await p.waitForTimeout(4500); await p.reload(); await p.waitForFunction(() => window.__g?.wild, null, { timeout: 30000 }); await p.evaluate(() => __g.ui.probe(true)); await p.waitForTimeout(1300); const t = await p.evaluate(() => document.querySelector('.probe').textContent.split('\n').pop()); ok('调试小窗写明上次怎么停', /刷新，上次停在 .*抚琴/.test(t), t); ok('没有报错', !E.length, E.join()); await br.close();
