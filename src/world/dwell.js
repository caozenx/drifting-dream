import * as THREE from 'three';
import { C, V3, GeoBuilder, prim, mat, clamp } from '../core/util.js';
import { solidMaterial, variant } from '../core/glsl.js';
import { personBy, armGeo } from './critters.js';
import { run } from '../core/blob.js';
import { LIFE } from './shore.js';

/**
 * 院子里的人。不赶时辰，也不总在：
 *   喝茶 —— 清早和傍晚，石桌边对坐，隔一阵端起杯子抿一口
 *   晒笸箩 —— 晴日里守着，雨点一落就端进屋，雨停了再端出来
 *   喂鸡 —— 早晚各一回
 * 人都从屋门进出，不会凭空出现。身架共用，衣裳换着四套颜色。
 */
const WHO = [['#6f7f6c', '#4c4436', '#a4605a', '#e0d4b8'], ['#7a6c58', '#3c4438', '#5f7f8c', '#e8dcc8'], ['#5c6478', '#8a7a5c', '#b08a50', '#6a4438'], ['#8a8474', '#5a4a3c', '#7d6a94', '#e0d0b8']].flatMap(([a, b, c, d]) => [{ robe: a, sash: b, old: true }, { robe: c, sash: d }]);
const BY = { walk: i => personBy({ ...WHO[i], pose: 'walk' }), tea: i => personBy({ ...WHO[i], pose: 'sit', hold: 'wave' }), carry: i => personBy({ ...WHO[i], pose: 'walk', hold: 'carry' }), stand: i => personBy({ ...WHO[i] }), feed: i => personBy({ ...WHO[i], hold: 'basket' }), arm: i => armGeo(WHO[i].robe) };
const G3 = Object.fromEntries(['walk', 'tea', 'carry', 'stand', 'feed', 'arm'].map(k => [k, i => { const q = BY[k](i); return q.next ? run(q) : q; }])); // 现用现取；BY 是分步做的
export const dwellers = [() => BY.walk(0), () => BY.walk(1), () => BY.tea(0), () => BY.tea(1), () => BY.arm(0), () => BY.arm(1), () => BY.carry(1), () => BY.stand(1), () => BY.feed(1)];
let _cup; const cup = () => { if (!_cup) { const b = new GeoBuilder(); b.add(prim.taper(8, 1.35), mat(0, 0, 0, 0, 0, 0, 0.034, 0.055, 0.034), C('#e6e8e0'), { stroke: 0, snow: 0 }); _cup = b.build(); } return _cup; };
const smooth = k => k * k * (3 - 2 * k);
const DAY = { tea: (h, q) => (h > 16.2 + q && h < 20.4 + q) || (h > 7 + q && h < 9.6), sun: h => h > 8.2 && h < 17.4, feed: (h, q) => (h > 6.6 && h < 9) || (h > 15 + q && h < 18) };

/** at：院里的位置；via：绕过墙角的一点；door：屋门。都是世界坐标 [x,y,z] */
export function dwell(ch, { act, who, at, via, door, face, seed = 0, top }) {
  const wear = who + 2 * (seed % 4);
  const M = variant(solidMaterial(), 'DR'), m = new THREE.Mesh(G3.walk(wear), M), q = (seed % 5) * 0.12; m.visible = false; m.rotation.order = 'YXZ'; ch.group.add(m); ch.small.push(m);
  const P = [door, via, at].map(p => V3(...p)), L1 = P[0].distanceTo(P[1]), L2 = P[1].distanceTo(P[2]), L = L1 + L2, ph = seed * 1.7 + who * 3.1; let arm = null, bag = null;
  if (act === 'tea') { arm = new THREE.Mesh(G3.arm(wear), M); arm.position.set(0.17, 0.88, 0); arm.rotation.order = 'ZXY'; const c = new THREE.Mesh(cup(), M); c.position.set(0.02, 0.5, -0.05); c.rotation.x = 1.4; arm.add(c); m.add(arm); arm.visible = false; }
  if (top) { bag = new THREE.Mesh(top, M); ch.group.add(bag); ch.small.push(bag); bag.visible = false; }
  let u = -1, bz = 1e9, fresh = 0, seenAt = -1, last = 0, yaw = 0, hold = 0; const put = v => { if (m.userData.g !== v) { m.userData.g = v; m.geometry = G3[v](wear); } };
  ch.tick.push(t => { const dt = clamp(t - last, 0, 0.1), b = LIFE.boat?.pos; last = t; if (!b || LIFE.hour == null) return; if (Math.abs(b.z - bz) > 20) u = -1; bz = b.z; /* 船是一下子换到这里的 */ if (fresh < 8) { fresh++; u = -1; } const far = Math.abs(b.z - at[2]) > 74, h0 = Math.round(LIFE.hour * 4) + (LIFE.rain > 0.1 ? 1000 : 0); if (far && u >= 0 && seenAt === h0) return; seenAt = h0;
    const wet = LIFE.rain > (u > L * 0.5 ? 0.1 : 0.04), on = !wet && DAY[act](LIFE.hour, q); if (u < 0 || far) { u = on ? L : 0; yaw = face; }
    /* 雨来了要先愣一下，才起身 */ if (on === u > L / 2) hold = 0.6 + who * 0.9; else hold -= dt; const go = on ? 1 : -1, moving = (on ? u < L : u > 0) && hold <= 0; if (moving) u = clamp(u + go * dt * (wet ? 1.35 : 0.8), 0, L);
    const seen = u > 0.02; m.visible = seen; if (bag) { bag.visible = seen; } if (!seen) return; const k = u < L1 ? u / L1 : (u - L1) / L2, A = P[u < L1 ? 0 : 1], B = P[u < L1 ? 1 : 2], there = u >= L - 1e-3;
    m.position.lerpVectors(A, B, k); if (!there) { put(bag ? 'carry' : 'walk'); m.position.y += Math.abs(Math.sin(t * 5)) * 0.022; const w = go > 0 ? Math.atan2(A.x - B.x, A.z - B.z) : Math.atan2(B.x - A.x, B.z - A.z); let e = w - yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); yaw += clamp(e * 6, -5, 5) * dt; m.rotation.set(0, yaw, 0); if (arm) arm.visible = false; }
    else { let e = face - yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); yaw += clamp(e * 6, -4, 4) * dt; put(act === 'tea' ? 'tea' : act === 'feed' ? 'feed' : 'stand');
      if (act === 'tea') { arm.visible = true; m.position.y -= 0.07; const c = (t * 0.11 + ph) % 1, s = smooth(clamp(c / 0.1)) * smooth(clamp((0.34 - c) / 0.1)); arm.rotation.set(-1.78 + 1.0 * s, 0, 0.3 * s); m.rotation.set(-0.05 * s + 0.018 * Math.sin(t * 0.8 + ph), yaw + 0.07 * Math.sin(t * 0.31 + ph), 0); }
      else if (act === 'feed') { const c = (t * 0.23 + ph) % 1, s = Math.sin(clamp(c / 0.35) * Math.PI); m.rotation.set(-0.16 * s, yaw + 0.5 * Math.sin(t * 0.17 + ph), 0); }
      else { const c = (t * 0.09 + ph) % 1, s = smooth(clamp(c / 0.12)) * smooth(clamp((0.5 - c) / 0.12)); m.rotation.set(-0.3 * s - 0.03 * s * Math.sin(t * 3.2), yaw + 0.06 * Math.sin(t * 0.4), 0); } }
    if (bag) { if (there) bag.position.set(top.userData.x, top.userData.y, top.userData.z); else bag.position.set(m.position.x - Math.sin(yaw) * 0.62, m.position.y + 0.96, m.position.z - Math.cos(yaw) * 0.62); } });
}
