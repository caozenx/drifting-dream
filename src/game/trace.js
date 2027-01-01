/** 这一页是怎么开起来的：正常打开、刷新、后退前进，还是上次没好好收尾就断了。只记在本标签页里，调试小窗里看 */
const KEY = 'boat-trace', now = () => Date.now();
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = o => { try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch { /* 无存储就不记 */ } };
export const trace = { at: now(), why: '', lost: 0 };
export function startTrace(g) {
  const p = read(), nav = performance.getEntriesByType?.('navigation')[0]?.type, how = { reload: '刷新', back_forward: '后退或前进', navigate: '打开' }[nav] || '打开';
  if (p.t) { const d = new Date(p.t), two = n => String(n).padStart(2, '0'); trace.why = `${how}${document.wasDiscarded ? '（浏览器回收过）' : ''}，上次停在 ${two(d.getHours())}:${two(d.getMinutes())} ${p.on}${p.bye ? '' : '，没有正常收尾'}${p.lost ? '，显卡断过' : ''}`; }
  const put = bye => write({ t: now(), on: g.ui?.qinOn ? '抚琴' : g.mode === 'play' ? '行船' : '开场', bye, lost: trace.lost });
  put(0); setInterval(() => put(0), 4000); addEventListener('pagehide', () => put(1)); addEventListener('pageshow', e => { if (e.persisted) put(0); });
  g.engine.renderer.domElement.addEventListener('webglcontextlost', () => { trace.lost++; put(0); });
}
