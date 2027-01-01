import * as THREE from 'three';
import { GeoBuilder, V3, C, lerp, smooth, noise2, prim, mat, stick, rng } from '../core/util.js';
import { el, limb, field } from '../core/blob.js';
import { rgb, mix } from './critters.js';
import { solidMaterial } from '../core/glsl.js';
import { CELL, way, heading } from './river.js';

/**
 * 卷羽鹈鹕：身长约一米七，翅展近三米。银白的身子，脑后一蓬乱羽，橙红的喉囊，翅尖深灰。
 * 原点在水线，髋在原点略上；站着时脚底在原点下 LEG。
 * 骨：0 身 1/2/3 颈 4 头与上喙 5 下喙 6/7 左翅 8/9 右翅 10/11 左腿 12/13 右腿 14 尾 15 鱼 16 喉囊 17 收着的翅羽（张翅时藏起来）
 */
export const LEG = 0.285, SIZE = 1.16;
const HIP = [0.072, 0.02, 0.1], KNEE = [0.078, -0.115, 0.145], W0 = [0.125, 0.235, -0.1], ARM = 0.56, HAND = 0.3, two = f => [-1, 1].flatMap(f);
const JAW = [0, 0.694, -0.405], BILL = [[0, 0.722, -0.42], [0, 0.703, -0.52], [0, 0.676, -0.64], [0, 0.65, -0.775]];

/** 一片羽毛：微微拱起的薄叶子。two 是两面都看得见的（张开的翅、尾），贴在身上的只做外面一层 */
const LEAF = {};
export const leaf = two => LEAF[+two] ??= (() => { const n = 8, P = [], W = [], I = []; for (const u of two ? [1, -1] : [1]) { const o = P.length / 3; P.push(0, u, 0); W.push(0, u, 0); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), l = Math.hypot(0.5, 1); P.push(x, 0, z); W.push(0.5 * x / l, u / l, 0.5 * z / l); const p = o + 1 + i, q = o + 1 + (i + 1) % n; u > 0 ? I.push(o, p, q) : I.push(o, q, p); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(W, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); return g; })();

export function pelicanSpec({ Z0, ball, line }) {
  const w = rgb('#dddad3'), g = rgb('#b4b5b6'), d = rgb('#84868b'), cream = rgb('#efdfb4'), skin = rgb('#e9b98c'), red = rgb('#dd5a26'), org = rgb('#ee9440');
  const parts = [
    [0, el(0, 0.13, 0.07, 0.175, 0.165, 0.37, 0.1, [0.08, 0, 0])], [0, el(0, 0.13, -0.17, 0.13, 0.145, 0.16, 0.08)], ...two(s => [[0, el(s * 0.098, 0.17, 0.12, 0.085, 0.118, 0.33, 0.06, [0.1, 0, 0])], [0, el(s * 0.07, 0.07, 0.11, 0.05, 0.07, 0.09, 0.05)]]),
    [14, limb([0, 0.16, 0.4], [0, 0.17, 0.52], 0.062, 0.022, 0.06)],
    [1, limb([0, 0.16, -0.24], [0, 0.34, -0.355], 0.093, 0.06, 0.08)], [2, limb([0, 0.34, -0.355], [0, 0.54, -0.3], 0.057, 0.045, 0.035)], [3, limb([0, 0.54, -0.3], [0, 0.69, -0.325], 0.045, 0.043, 0.03)],
    [4, el(0, 0.73, -0.36, 0.046, 0.047, 0.07, 0.03)], [4, el(0, 0.722, -0.42, 0.033, 0.026, 0.045, 0.03)], [3, el(0, 0.7, -0.285, 0.036, 0.05, 0.034, 0.03)],
    [16, el(0, 0.677, -0.49, 0.027, 0.014, 0.085, 0.03, [-0.2, 0, 0])], [5, el(0, 0.65, -0.645, 0.016, 0.009, 0.1, 0.03, [-0.2, 0, 0])],
  ];
  const col = (x, y, z, nx, ny) => {
    if (y > 0.6 && (z < -0.455 || z < -0.405 && y < 0.702)) return mix(mix(red, org, smooth(-0.44, -0.74, z)), red, 0.35 * noise2(z * 90, x * 120));
    const ax = Math.abs(x); if (y > 0.685 && z < -0.345 && ax > 0.018 && y < 0.755) return mix(skin, rgb('#d98a6a'), noise2(z * 60, y * 60) * 0.6);
    const streak = noise2(ax * 60 + y * 22, z * 7), back = smooth(0.2, 0.8, ny) * smooth(-0.2, 0.05, z), c = mix(w, g, 0.22 * streak + 0.38 * back * (0.5 + streak)); return y > 0.24 && y < 0.38 && z < -0.3 && ny < 0.5 ? mix(c, cream, 0.5) : mix(c, d, 0.16 * smooth(0.55, 0.95, streak) * back);
  };
  const r = rng(11), bits = [], V = (x, y, z) => V3(x, y, z), M = new THREE.Matrix4(), blade = (b, p, along, nor, l, wd, c, th = 0.0045, two = false) => { const Z = along.clone().normalize(), X = new THREE.Vector3().crossVectors(nor, Z).normalize(), Y = new THREE.Vector3().crossVectors(Z, X); M.makeBasis(X, Y, Z).setPosition(p.clone().addScaledVector(Z, l * 0.5)); b.add(leaf(two), M.clone().multiply(mat(0, 0, 0, 0, 0, 0, wd, th, l * 0.54)), C(c), Z0); };
  /* 头：眼、上喙、喙尖的钩、脑后乱蓬蓬的卷羽 */
  bits.push([4, b => {
    line(b, BILL.map(([x, y, z]) => [x, y + 0.004, z]), 0.0165, 0.0095, '#8b8c8c', Z0); for (const s of [-1, 1]) line(b, BILL.map(([, y, z], i) => [s * [0.017, 0.0175, 0.0165, 0.007][i], y - 0.003, z]), 0.0075, 0.0055, '#c9a25c', Z0);
    stick(b, V(0, 0.652, -0.765), V(0, 0.632, -0.792), 0.0115, 0.0035, C('#e58a34'), { n: 7, ...Z0 });
    for (const s of [-1, 1]) { ball(b, s * 0.0395, 0.739, -0.392, 0.0092, '#e6dca8'); ball(b, s * 0.0452, 0.7395, -0.3945, 0.0054, '#15110d'); ball(b, s * 0.0492, 0.7425, -0.3975, 0.0018, '#ffffff', { ...Z0, emis: 0.2 }); }
    for (let i = 0; i < 46; i++) { const a = r.range(-1.2, 1.2), up = r(), l = r.range(0.04, 0.095), x = Math.sin(a) * 0.036, y = 0.7 + up * 0.066, z = -0.335 + Math.cos(a) * 0.034 + 0.03 * (1 - up), k = r.range(-0.5, 0.5); line(b, [[x, y, z], [x * 1.3 + k * 0.012, y + 0.014 * up, z + l * 0.5], [x * 1.5 + k * 0.035, y + r.range(-0.03, 0.03), z + l * 0.86], [x * 1.4 + k * 0.03, y + r.range(-0.02, 0.055), z + l]], 0.0036, 0.0009, i % 3 ? '#f4f2ec' : '#d4d4d2', Z0); }
  }]);
  bits.push([5, b => { for (const s of [-1, 1]) line(b, [[s * 0.026, 0.69, -0.415], [s * 0.029, 0.678, -0.5], [s * 0.022, 0.657, -0.63], [s * 0.003, 0.637, -0.768]], 0.0075, 0.005, '#d9803a', Z0); }]);
  /* 腿与蹼 */
  for (const s of [-1, 1]) { const L = s < 0 ? 10 : 12, kx = s * KNEE[0]; bits.push([L, b => stick(b, V(s * HIP[0], HIP[1], HIP[2]), V(kx, KNEE[1], KNEE[2]), 0.03, 0.0165, C('#dcdad4'), { n: 8, ...Z0 })], [L + 1, b => {
    const y = -LEG + 0.006, z = 0.115; ball(b, kx, KNEE[1], KNEE[2], 0.0175, '#6c6862'); stick(b, V(kx, KNEE[1], KNEE[2]), V(kx, y + 0.01, z), 0.0135, 0.0125, C('#716c66'), { n: 7, ...Z0 }); const tip = [[-0.062, -0.085], [-0.012, -0.118], [0.04, -0.098]].map(([a, c]) => V(kx - s * a * -1, y, z + c)); for (const p of tip) { stick(b, V(kx, y + 0.005, z), p, 0.0085, 0.005, C('#6c6862'), { n: 5, ...Z0 }); } stick(b, V(kx, y + 0.005, z), V(kx - s * 0.03, y, z + 0.035), 0.0065, 0.004, C('#6c6862'), { n: 5, ...Z0 });
    const q = new THREE.BufferGeometry(), P = [kx, y + 0.005, z, ...tip[0].toArray(), ...tip[1].toArray(), ...tip[2].toArray()]; q.setAttribute('position', new THREE.Float32BufferAttribute([...P, ...P], 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6, 4, 5, 6, 4, 6, 7]); b.add(q, mat(), C('#837b72'), Z0); }]); }
  /* 尾羽 */
  bits.push([14, b => { for (let i = 0; i < 11; i++) { const a = (i - 5) * 0.13; blade(b, V(Math.sin(a) * 0.05, 0.172 - Math.abs(a) * 0.02, 0.46), V(Math.sin(a), 0.05, Math.cos(a)), V(0, 1, 0), 0.19 - Math.abs(a) * 0.03, 0.024, i % 2 ? '#e4e3de' : '#cfcfcd', undefined, true); } }]);
  /* 收着的翅：从肩到尾一层层盖下来，越往后越长，末端露出深灰的飞羽。羽片贴着真正的体表铺 */
  const own = parts.filter(p => p[0] === 0).map(p => p[1]), skinAt = (sd, y, z) => { let x = 0.34; for (let i = 0; i < 40; i++) { const q = field(own, x, y, z); if (q < 0.0008 || x < 0.02) break; x -= q * 0.8; } const h = 0.006, e = (a, b2, c2) => field(own, x + a, y + b2, z + c2) - field(own, x - a, y - b2, z - c2); return [V(sd * x, y, z), V(sd * e(h, 0, 0), e(0, h, 0), e(0, 0, h)).normalize()]; };
  bits.push([17, b => { for (const s of [-1, 1]) {
    const row = (n, q, y0, y1, z0, z1, l, wd, C0, C1, lift, dy = -0.16) => { for (let i = 0; i < n; i++) { const k = i / (n - 1), [p, nn] = skinAt(s, lerp(y0, y1, k) + 0.004 * Math.sin(i * 2.3 + q), lerp(z0, z1, k)), al = V(0, dy, 1); al.addScaledVector(nn, -al.dot(nn) - 0.1); blade(b, p.addScaledVector(nn, lift), al, nn, l * (0.94 + 0.1 * Math.sin(i * 1.7 + q)), wd, (i + q) % 2 ? C0 : C1, 0.0045); } };
    row(9, 0, 0.1, 0.075, -0.02, 0.22, 0.21, 0.027, '#a9abae', '#8b8d92', 0.004, -0.02); row(12, 1, 0.13, 0.11, -0.13, 0.26, 0.19, 0.027, '#cfcfcd', '#bcbdbe', 0.007); row(14, 2, 0.17, 0.15, -0.2, 0.27, 0.165, 0.027, '#dddcd8', '#c9c9c8', 0.01); row(14, 3, 0.21, 0.19, -0.23, 0.26, 0.14, 0.026, '#e6e5e0', '#d3d3d1', 0.013); row(13, 4, 0.245, 0.228, -0.23, 0.24, 0.12, 0.026, '#ecebe5', '#dad9d6', 0.015); row(10, 5, 0.276, 0.262, -0.19, 0.2, 0.115, 0.025, '#efeee9', '#dfdeda', 0.013);
    for (let i = 0; i < 7; i++) blade(b, V(s * (0.15 - i * 0.014), 0.2 - i * 0.014, 0.19 + i * 0.016), V(-s * (0.24 + 0.03 * i), -0.07 + 0.012 * i, 1), V(s * 0.85, 0.5, 0.1), 0.33 - i * 0.008, 0.022, i < 2 ? '#c9cacb' : i < 4 ? '#85878c' : '#414348', 0.005); } }]);
  /* 张开的翅：臂上三层覆羽与次级飞羽，手上十枚深灰的初级飞羽，翅尖一根根分开 */
  for (const s of [-1, 1]) { const W = s < 0 ? 6 : 8, [x0, y0, z0] = W0, UP = V(0, 1, 0), fe = (b, x, y, z, a, l, wd, c) => blade(b, V(s * x, y, z), V(s * Math.sin(a), -0.02, Math.cos(a)), UP, l, wd, c, undefined, true);
    bits.push([W, b => { line(b, [[s * (x0 - 0.05), y0 - 0.01, z0 + 0.02], [s * (x0 + ARM * 0.45), y0 + 0.012, z0 - 0.055], [s * (x0 + ARM), y0, z0]], 0.043, 0.027, '#e9e8e2', Z0);
      for (let i = 0; i < 15; i++) { const k = i / 14; fe(b, x0 - 0.03 + k * (ARM + 0.02), y0 - 0.006, z0 + 0.0, 0.02 + 0.06 * k, 0.335 + 0.02 * Math.sin(i * 2.1), 0.032, i % 3 ? '#b7b8ba' : '#a5a7aa'); }
      for (let i = 0; i < 13; i++) { const k = i / 12; fe(b, x0 - 0.02 + k * ARM, y0 + 0.003, z0 - 0.02, 0.04, 0.225, 0.033, i % 2 ? '#dddcd8' : '#cfcfcd'); }
      for (let i = 0; i < 11; i++) { const k = i / 10; fe(b, x0 - 0.01 + k * ARM, y0 + 0.012, z0 - 0.035, 0.05, 0.13, 0.036, i % 2 ? '#efede7' : '#e2e1dc'); } }],
    [W + 1, b => { const X = x0 + ARM; line(b, [[s * X, y0, z0], [s * (X + HAND * 0.5), y0 + 0.004, z0 - 0.005], [s * (X + HAND), y0, z0 + 0.03]], 0.027, 0.012, '#dddcd6', Z0);
      for (let i = 0; i < 10; i++) { const k = i / 9; fe(b, X + HAND * k * 0.98, y0 - 0.004 + 0.002 * i, z0 + 0.01 + 0.02 * k, 0.12 + 1.02 * Math.pow(k, 1.15), 0.33 + 0.16 * Math.sin(k * 2.3), 0.027 - 0.008 * k, k < 0.25 ? '#7d7f84' : '#3b3d42'); }
      for (let i = 0; i < 8; i++) { const k = i / 7; fe(b, X + HAND * k * 0.92, y0 + 0.006, z0 - 0.005 + 0.02 * k, 0.1 + 0.7 * k, 0.17, 0.027, i % 2 ? '#d3d3d1' : '#bfc0c0'); } }]); }
  /* 叼着的鱼 */
  bits.push([15, b => { const y = 0.683, z = -0.6; b.add(prim.sphere(10, 7), mat(0, y, z, 0, 0, 0, 0.095, 0.026, 0.016), C('#a9b9c0'), { ...Z0, stroke: 0.2 }); for (const s of [-1, 1]) b.add(prim.sphere(6, 4), mat(0.11, y + s * 0.015, z, 0, 0, s * 0.7, 0.03, 0.01, 0.005), C('#8c9ca4'), Z0); ball(b, -0.078, y + 0.006, z - 0.012, 0.004, '#14181c'); }]);
  return { parts, s: SIZE, cell: 0.0185, col, bits, opt: { crisp: [5, 16], wide: [5, 16] }, J: [[0, HIP[1], HIP[2], -1], [0, 0.17, -0.22, 0], [0, 0.34, -0.355, 1], [0, 0.54, -0.3, 2], [0, 0.7, -0.33, 3], [...JAW, 4], ...two(s => [[s * W0[0], W0[1], W0[2], 0], [s * (W0[0] + ARM), W0[1], W0[2], s < 0 ? 6 : 8]]), ...two(s => [[s * HIP[0], HIP[1], HIP[2], 0], [s * KNEE[0], KNEE[1], KNEE[2], s < 0 ? 10 : 12]]), [0, 0.16, 0.42, 0], [0, 0.683, -0.6, 4], [0, 0.692, -0.44, 5], [0, 0.17, 0.1, 0]] };
}
/** 一侧翅膀开多少（0 收 1 全开）、抬多高、手翅再抬多高、手翅往后收多少 */
export const wingPose = (rig, s, o, f, f2, back = 0, tw = 0) => { const { r, k } = rig, b = s < 0 ? 6 : 8, K = 0.001, h = o < 0.03 ? K : 0.35 + 0.65 * smooth(0, 0.6, o), put = (a, x, y, z) => { a[0] = x; a[1] = y; a[2] = z; }; put(r[b], tw, -s * 1.42 * (1 - o), s * f); put(r[b + 1], 0, s * 1.15 * (1 - o) * o - s * back, s * f2); put(k[b], h, o < 0.03 ? K : 1, o < 0.03 ? K : 0.45 + 0.55 * o); };

/* 沿河几处开阔水面上的旧木桩台：离航线多远（负左正右）、朝向 */
const ROOST = [[244, -10.5, 0.3], [1206, 11.5, 1.1], [2484, -13, 2.0]], TOP = 0.62;
let _roost; const roostGeo = () => { if (_roost) return _roost; const b = new GeoBuilder(), r = rng(31), o = { stroke: 0.9, snow: 1.3 }, wet = v => 0.55 + 0.45 * smooth(-0.05, 0.4, v.y);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3, x = Math.cos(a) * 0.44, z = Math.sin(a) * 0.44, h = i === 1 ? 1.18 : i === 3 ? 0.94 : TOP - 0.03; stick(b, V3(x * 1.35 + r.range(-0.1, 0.1), -3.4, z * 1.35), V3(x, h, z), 0.105, 0.085, C('#6a5a48').multiplyScalar(r.range(0.85, 1.05)), { n: 8, ...o, shade: wet }); b.add(prim.sphere(7, 5), mat(x, h, z, 0, 0, 0, 0.084, 0.022, 0.084), C('#9a8468'), o); }
  for (let i = 0; i < 6; i++) { const z = -0.42 + i * 0.168, l = Math.sqrt(0.36 - z * z * 0.7); b.add(prim.box(), mat(r.range(-0.04, 0.04), TOP - 0.02, z, 0, r.range(-0.03, 0.03), 0, l * 1.9, 0.045, 0.145), C('#8a765c').multiplyScalar(r.range(0.88, 1.08)), o); }
  for (const [y, k] of [[0.3, 1.03], [0.345, 1.02]]) b.add(new THREE.TorusGeometry(0.535 * k, 0.018, 5, 24), mat(0, y, 0, Math.PI / 2, 0, 0), C('#a08a5c'), o); return _roost = b.build(); };
export function roosts(ch, taken) { for (const [s, d, ry] of ROOST) if (s >= ch.s0 && s < ch.s0 + CELL) { const z = ch.z0 - (s - ch.s0), x = way(z) + d, m = ch.add(new THREE.Mesh(roostGeo(), solidMaterial())), tilt = new THREE.Object3D(), yaw = heading(z); m.position.set(x, 0, z); m.rotation.y = ry; tilt.position.set(x, 0, z); tilt.rotation.y = yaw; tilt.updateMatrixWorld(true); taken.push([x, z, 2.2]); ch.block.push({ x, z, r: 1.2 }); (ch.perch ??= []).push({ pos: tilt.position, tilt, yaw, fwd: V3(-Math.sin(yaw), 0, -Math.cos(yaw)), speed: 0, seat: V3(0, TOP + 0.005 + LEG * SIZE, 0), out: d < 0 ? -1.1 : 1.1, nudge() {} }); } }
