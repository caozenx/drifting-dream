import * as THREE from 'three';
import { V3, C, lerp, smooth, noise2, prim, mat, stick, rng } from '../core/util.js';
import { el, limb, field } from '../core/blob.js';
import { rgb, mix } from './critters.js';
import { leaf } from './pelican.js';

/**
 * 船头的鸬鹚：身长约九十厘米，翅展一米五。蓝黑的身子，古铜色的背和翅，每片羽毛镶一道黑边；
 * 脸颊白，喉皮黄，喙尖带钩，眼睛碧绿，十几根硬尾羽。骨的排法和鹈鹕一样，原点在水线，髋就在原点上。
 * （竹筏上那几只用的是 beasts.js 里简一点的一种。）
 */
export const LEG = 0.125, SIZE = 1.12;
const HIP = [0.036, 0.0, 0.02], KNEE = [0.041, -0.055, 0.045], W0 = [0.06, 0.088, -0.2], ARM = 0.33, HAND = 0.19, two = f => [-1, 1].flatMap(f);

export function cormorantSpec({ Z0, ball, line }) {
  const ink = rgb('#131a21'), sheen = rgb('#27404c'), bz = rgb('#4d4536'), white = rgb('#ece7da'), skin = rgb('#dfa436');
  const parts = [
    [0, el(0, 0.035, -0.085, 0.076, 0.076, 0.195, 0.08, [0.06, 0, 0])], [0, el(0, 0.042, -0.2, 0.066, 0.073, 0.095, 0.07)], ...two(s => [[0, el(s * 0.046, 0.056, -0.06, 0.037, 0.053, 0.165, 0.05)], [0, el(s * 0.036, 0.004, 0.012, 0.03, 0.042, 0.05, 0.04)]]),
    [14, limb([0, 0.046, 0.085], [0, 0.047, 0.14], 0.038, 0.015, 0.05)],
    [1, limb([0, 0.07, -0.25], [0, 0.155, -0.315], 0.052, 0.032, 0.05)], [2, limb([0, 0.155, -0.315], [0, 0.265, -0.302], 0.0295, 0.0245, 0.02)], [3, limb([0, 0.265, -0.302], [0, 0.345, -0.322], 0.024, 0.0225, 0.02)],
    [4, el(0, 0.364, -0.346, 0.0235, 0.023, 0.041, 0.018)], [4, el(0, 0.36, -0.384, 0.0135, 0.0125, 0.022, 0.014)], [3, el(0, 0.35, -0.318, 0.021, 0.024, 0.022, 0.018)],
    [16, el(0, 0.3445, -0.366, 0.0145, 0.011, 0.027, 0.01)],
  ];
  const col = (x, y, z, nx, ny) => {
    const n = noise2(z * 150 + x * 90, y * 170 + x * 60);
    if (y > 0.3 && z < -0.3) { if (z < -0.352 && y < 0.3585) return mix(skin, rgb('#c98a2c'), n * 0.6); if (y < 0.353 - (z + 0.35) * 0.35 && y > 0.322 && z < -0.322) return mix(white, rgb('#cfc8b8'), n * 0.5); }
    if (y < 0.03 && y > -0.03 && z > -0.015 && z < 0.04 && Math.abs(x) > 0.05) return mix(white, ink, 0.25 + 0.4 * n); // 腿侧一小块白
    const c = mix(ink, sheen, smooth(0.4, 0.95, n) * 0.3 + 0.25 * smooth(0.2, 0.9, ny)); return z > -0.2 && y > 0.07 ? mix(c, bz, 0.4) : c;
  };
  const r = rng(23), bits = [], V = (x, y, z) => V3(x, y, z), M = new THREE.Matrix4();
  const blade = (b, p, along, nor, l, wd, c, th = 0.003, two = false) => { const Z = along.clone().normalize(), X = new THREE.Vector3().crossVectors(nor, Z).normalize(), Y = new THREE.Vector3().crossVectors(Z, X); M.makeBasis(X, Y, Z).setPosition(p.clone().addScaledVector(Z, l * 0.5)); b.add(leaf(two), M.clone().multiply(mat(0, 0, 0, 0, 0, 0, wd, th, l * 0.54)), C(c), Z0); };
  /* 头：带钩的长喙、碧眼、枕后几丝短羽 */
  bits.push([4, b => {
    line(b, [[0, 0.3625, -0.388], [0, 0.3585, -0.42], [0, 0.3555, -0.455]], 0.0092, 0.0056, '#b3aa94', Z0); line(b, [[0, 0.369, -0.384], [0, 0.3635, -0.42], [0, 0.3595, -0.455]], 0.0046, 0.0034, '#4c4a44', Z0); line(b, [[0, 0.357, -0.453], [0, 0.3545, -0.465], [0, 0.345, -0.467]], 0.0054, 0.0016, '#8a826f', Z0);
    for (const s of [-1, 1]) { ball(b, s * 0.0195, 0.3685, -0.3655, 0.0066, '#2aa084'); ball(b, s * 0.0233, 0.369, -0.3672, 0.0038, '#0b0e10'); ball(b, s * 0.0255, 0.3712, -0.369, 0.0013, '#ffffff', { ...Z0, emis: 0.2 }); line(b, [[s * 0.0155, 0.3615, -0.379], [s * 0.019, 0.3595, -0.362]], 0.0052, 0.003, '#dca53a', Z0); }
    for (let i = 0; i < 12; i++) { const a = r.range(-0.9, 0.9), x = Math.sin(a) * 0.018, y = 0.354 + r() * 0.026, l = r.range(0.006, 0.014); line(b, [[x, y, -0.312], [x * 1.2, y - 0.003, -0.303 + l * 0.5], [x * 1.25, y - 0.01, -0.3 + l]], 0.0024, 0.0006, i % 4 ? '#1a242c' : '#8d8f8c', Z0); }
  }]);
  bits.push([5, b => { line(b, [[0, 0.3485, -0.372], [0, 0.3475, -0.41], [0, 0.3495, -0.452]], 0.0078, 0.0036, '#c9b98e', Z0); }]);
  /* 腿短而粗，四趾都连着蹼 */
  for (const s of [-1, 1]) { const L = s < 0 ? 10 : 12, kx = s * KNEE[0]; bits.push([L, b => stick(b, V(s * HIP[0], HIP[1], HIP[2]), V(kx, KNEE[1], KNEE[2]), 0.021, 0.0115, C('#161c22'), { n: 7, ...Z0 })], [L + 1, b => {
    const y = -LEG + 0.004, z = 0.02, c = '#1d1f20'; ball(b, kx, KNEE[1], KNEE[2], 0.0118, c); stick(b, V(kx, KNEE[1], KNEE[2]), V(kx, y + 0.006, z), 0.0098, 0.0085, C(c), { n: 6, ...Z0 }); const tip = [[-0.026, -0.046], [0.004, -0.074], [0.036, -0.076]].map(([a, d]) => V(kx + s * a, y, z + d)), bk = V(kx - s * 0.028, y, z + 0.004);
    for (const p of [...tip, bk]) { stick(b, V(kx, y + 0.004, z), p, 0.0062, 0.0036, C(c), { n: 5, ...Z0 }); const d = p.clone().sub(V(kx, y, z)).normalize(); stick(b, p, p.clone().addScaledVector(d, 0.009).setY(y - 0.002), 0.0032, 0.0008, C('#3a3833'), { n: 4, ...Z0 }); }
    const q = new THREE.BufferGeometry(), P = [kx, y + 0.004, z, ...[bk, ...tip].flatMap(v => v.toArray())]; q.setAttribute('position', new THREE.Float32BufferAttribute([...P, ...P], 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute([...Array(5).fill([0, 1, 0]), ...Array(5).fill([0, -1, 0])].flat(), 3)); q.setIndex([0, 1, 2, 0, 2, 1, 0, 2, 3, 0, 3, 2, 0, 3, 4, 0, 4, 3]); b.add(q, mat(), C('#2a2c2c'), Z0); }]); }
  /* 硬尾：一根根看得清，末端圆 */
  bits.push([14, b => { for (let i = 0; i < 12; i++) { const a = (i - 5.5) * 0.085; blade(b, V(Math.sin(a) * 0.045, 0.048 - Math.abs(a) * 0.012 + (i % 2) * 0.002, 0.11), V(Math.sin(a), 0, Math.cos(a)), V(0, 1, 0), 0.19 - Math.abs(a) * 0.07, 0.0125, i % 2 ? '#1b2126' : '#262d31', undefined, true); } }]);
  /* 收着的翅和背：古铜色的羽片，底下垫一片黑的，露出一圈边 */
  const own = parts.filter(p => p[0] === 0).map(p => p[1]), skinAt = (sd, y, z) => { let x = 0.16; for (let i = 0; i < 40; i++) { const q = field(own, x, y, z); if (q < 0.0005 || x < 0.008) break; x -= q * 0.8; } const h = 0.004, e = (a, b2, c2) => field(own, x + a, y + b2, z + c2) - field(own, x - a, y - b2, z - c2); return [V(sd * x, y, z), V(sd * e(h, 0, 0), e(0, h, 0), e(0, 0, h)).normalize()]; };
  const top = (b, x, z, l, wd, c) => { let y = 0.2; for (let i = 0; i < 40; i++) { const q = field(own, x, y, z); if (q < 0.0005) break; y -= q * 0.8; } const h = 0.004, nn = V(field(own, x + h, y, z) - field(own, x - h, y, z), field(own, x, y + h, z) - field(own, x, y - h, z), field(own, x, y, z + h) - field(own, x, y, z - h)).normalize(), al = V(x * 0.6, 0, 1); al.addScaledVector(nn, -al.dot(nn) - 0.06); const p = V(x, y, z).addScaledVector(nn, 0.003); blade(b, p, al, nn, l, wd, '#0e1114'); blade(b, p.addScaledVector(nn, 0.0013), al, nn, l * 0.9, wd * 0.74, c); };
  bits.push([0, b => { /* 背心：一片压一片，从后往前铺 */ for (let j = 0; j < 9; j++) { const z = 0.055 - j * 0.032, n = j % 2 ? 6 : 7; for (let i = 0; i < n; i++) top(b, (i - (n - 1) / 2) * 0.0195, z, 0.055, 0.0145, j > 7 ? '#2c3436' : (i + j) % 2 ? '#5e5140' : '#4f4638'); } }]);
  bits.push([17, b => { for (const s of [-1, 1]) {
    const row = (n, q, y0, y1, z0, z1, l, wd, A, B, lift, dy = -0.12) => { for (let i = 0; i < n; i++) { const k = i / (n - 1), [p, nn] = skinAt(s, lerp(y0, y1, k) + 0.002 * Math.sin(i * 2.3 + q), lerp(z0, z1, k)), al = V(0, dy, 1); al.addScaledVector(nn, -al.dot(nn) - 0.07); const L = l * (0.94 + 0.1 * Math.sin(i * 1.7 + q)); blade(b, p.addScaledVector(nn, lift), al, nn, L, wd, '#0e1114'); blade(b, p.addScaledVector(nn, 0.0013), al, nn, L * 0.9, wd * 0.74, (i + q) % 2 ? A : B); } };
    row(7, 0, 0.036, 0.03, -0.12, 0.03, 0.115, 0.0145, '#2f2f2c', '#26292a', 0.0015, -0.02); row(8, 1, 0.056, 0.048, -0.19, 0.045, 0.085, 0.0155, '#54493a', '#473f34', 0.003); row(9, 2, 0.075, 0.064, -0.215, 0.055, 0.07, 0.0155, '#5f5240', '#51483a', 0.0045); row(9, 3, 0.093, 0.08, -0.215, 0.055, 0.06, 0.015, '#665844', '#574c3c', 0.0055); row(8, 4, 0.108, 0.094, -0.2, 0.05, 0.055, 0.0145, '#5c5040', '#4c4538', 0.006);
    for (let i = 0; i < 6; i++) blade(b, V(s * (0.066 - i * 0.006), 0.062 - i * 0.005, 0.0 + i * 0.01), V(-s * (0.24 + 0.03 * i), -0.03 + 0.01 * i, 1), V(s * 0.85, 0.5, 0.1), 0.175 - i * 0.004, 0.0115, i % 2 ? '#1b2024' : '#24292c', 0.0032); } }]);
  /* 张开的翅：黑的飞羽一根根分开，覆羽古铜镶黑边 */
  for (const s of [-1, 1]) { const W = s < 0 ? 6 : 8, [x0, y0, z0] = W0, UP = V(0, 1, 0), fe = (b, x, y, z, a, l, wd, c) => blade(b, V(s * x, y, z), V(s * Math.sin(a), -0.02, Math.cos(a)), UP, l, wd, c, undefined, true);
    bits.push([W, b => { line(b, [[s * (x0 - 0.03), y0 - 0.006, z0 + 0.015], [s * (x0 + ARM * 0.45), y0 + 0.006, z0 - 0.03], [s * (x0 + ARM), y0, z0]], 0.024, 0.015, '#1c2429', Z0);
      for (let i = 0; i < 13; i++) { const k = i / 12; fe(b, x0 - 0.02 + k * (ARM + 0.015), y0 - 0.004, z0, 0.02 + 0.06 * k, 0.185 + 0.01 * Math.sin(i * 2.1), 0.0175, i % 2 ? '#23292c' : '#2d3232'); }
      for (const [n, l, dz, w, u] of [[12, 0.125, -0.012, 0.0185, 0.002], [11, 0.082, -0.022, 0.019, 0.0065], [10, 0.048, -0.028, 0.019, 0.0105]]) for (let i = 0; i < n; i++) { const k = i / (n - 1), x = x0 - 0.012 + k * ARM; fe(b, x, y0 + u, z0 + dz, 0.04, l, w, '#101315'); fe(b, x, y0 + u + 0.0016, z0 + dz, 0.04, l * 0.9, w * 0.72, (i + n) % 2 ? '#5d5040' : '#4c4437'); } }],
    [W + 1, b => { const X = x0 + ARM; line(b, [[s * X, y0, z0], [s * (X + HAND * 0.5), y0 + 0.002, z0 - 0.003], [s * (X + HAND), y0, z0 + 0.02]], 0.015, 0.007, '#1a2126', Z0);
      for (let i = 0; i < 10; i++) { const k = i / 9; fe(b, X + HAND * k * 0.98, y0 - 0.003 + 0.0012 * i, z0 + 0.006 + 0.014 * k, 0.12 + 0.98 * Math.pow(k, 1.15), 0.19 + 0.06 * Math.sin(k * 2.3), 0.0155 - 0.004 * k, i % 2 ? '#1c2226' : '#282e31'); }
      for (let i = 0; i < 7; i++) { const k = i / 6, x = X + HAND * k * 0.9, a = 0.1 + 0.7 * k; fe(b, x, y0 + 0.003, z0 - 0.004 + 0.014 * k, a, 0.095, 0.016, '#101315'); fe(b, x, y0 + 0.0046, z0 - 0.004 + 0.014 * k, a, 0.085, 0.0115, '#453e33'); } }]); }
  /* 横叼着的鱼 */
  bits.push([15, b => { const y = 0.351, z = -0.432; b.add(prim.sphere(10, 7), mat(0, y, z, 0, 0, 0, 0.07, 0.0185, 0.0115), C('#a9b9c0'), { ...Z0, stroke: 0.2 }); b.add(prim.sphere(8, 5), mat(0, y - 0.006, z, 0, 0, 0, 0.06, 0.012, 0.012), C('#dfe5e4'), Z0); for (const s of [-1, 1]) b.add(prim.sphere(6, 4), mat(0.082, y + s * 0.011, z, 0, 0, s * 0.7, 0.022, 0.0075, 0.004), C('#8c9ca4'), Z0); ball(b, -0.056, y + 0.004, z - 0.009, 0.003, '#14181c'); }]);
  return { parts, s: SIZE, cell: 0.0112, col, bits, opt: { crisp: [16] }, J: [[0, HIP[1], HIP[2], -1], [0, 0.07, -0.235, 0], [0, 0.155, -0.315, 1], [0, 0.265, -0.302, 2], [0, 0.35, -0.325, 3], [0, 0.351, -0.366, 4], ...two(s => [[s * W0[0], W0[1], W0[2], 0], [s * (W0[0] + ARM), W0[1], W0[2], s < 0 ? 6 : 8]]), ...two(s => [[s * HIP[0], HIP[1], HIP[2], 0], [s * KNEE[0], KNEE[1], KNEE[2], s < 0 ? 10 : 12]]), [0, 0.046, 0.1, 0], [0, 0.351, -0.432, 4], [0, 0.35, -0.352, 4], [0, 0.06, -0.06, 0]] };
}
