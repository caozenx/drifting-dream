import * as THREE from 'three';
import { C, TAU, clamp, lerp, smooth, rng, ridge, fbm, noise2, GeoBuilder } from '../core/util.js';
import { G, COMMON, farMaterial, solidMaterial, variant } from '../core/glsl.js';
import { L, cx, hw, land } from './river.js';

/**
 * 雪岭尽头的大雪山，接着对岸的坡地一路长上去；山脚一道缓坡上，十几汪温泉一汪漫进一汪。
 * 山只有一座，走近一公里才分帧雕出来；热气由 wild 里的烟统一画。
 */
const S0 = 2410, S1 = 2705, NU = 92, NS = 112, WID = 275, X = (s, u) => cx(-s) + hw(-s) + u;
const PK = [[112, 2572, 132, 98], [176, 2632, 108, 92], [140, 2500, 74, 74], [78, 2622, 44, 60], [206, 2520, 92, 84]].map(([u, s, h, w]) => ({ x: X(s, u), z: -s, h, w }));
/* 泉池：[离岸, 沿河, 高出池脚多少, 半径]。从山腰往河边一级级落下来，大小错着 */
const POOL = [[92, 2478, 25.5, 4.6], [84, 2472, 22.6, 6.4], [87, 2483, 21.4, 3.2], [74, 2468, 19.2, 5.2], [76, 2478, 17.6, 4.0], [65, 2473, 15.0, 7.2], [66, 2461, 13.8, 3.4], [55, 2466, 11.4, 5.0], [56, 2477, 10.6, 3.6], [47, 2471, 8.2, 6.6], [45, 2459, 7.2, 3.0], [37, 2464, 5.0, 5.4], [37, 2475, 4.2, 3.4], [29, 2468, 2.4, 6.0], [27, 2457, 1.5, 3.6]].map(([u, s, y, r], i) => ({ x: X(s, u), z: -s, y, r, i }));
export const SPRINGS = POOL;
const edge = (p, a) => p.r * (1 + 0.13 * Math.sin(a * 2 + p.i * 1.7) + 0.08 * Math.sin(a * 3 + p.i * 2.9) + 0.045 * Math.sin(a * 7 + p.i));
let base = 0; const level = p => base + p.y * 0.66, tilt = p => 0.03 + 0.085 * smooth(3, 12, p.y); /* 高处的池子往河这边微微倾着，从船上望得见一线水光 */

function H(x, z, u) {
  let h = 0; for (const b of PK) { const d = Math.hypot(x - b.x, z - b.z) / (b.w * 1.18); h = Math.max(h, b.h * Math.pow(Math.max(0, 1 - d), 1.32)); }
  const q = 1 / 118, wx = 0.2 * (ridge(x * q * 1.9 + 3, z * q * 1.9 + 5, 2) - 0.5), wz = 0.2 * (ridge(x * q * 1.9 + 9, z * q * 1.9, 2) - 0.5), rd = ridge((x * q + wx) * 2.5 + 7, (z * q + wz) * 2.5, 5), r2 = ridge(x * q * 8 + 2, z * q * 8, 3);
  h = h * (0.66 + 0.5 * rd + 0.1 * (r2 - 0.4)) + 9 * rd * smooth(20, 90, h + 20) * smooth(0, 14, h);
  h *= smooth(10, 66, u) * smooth(WID, WID - 60, u) * smooth(S0, S0 + 42, -z) * smooth(S1, S1 - 50, -z); const g = land(x, z); let y = g - 1.6 + h;
  /* 泉边的坡顺着池子的高低走 */ let w = 0, a = 0, md = 1e9; for (const p of POOL) { const d = Math.hypot(x - p.x, z - p.z) - p.r, k = Math.exp(-Math.max(d, 0) * 0.28) + 1e-9; w += k; a += k * level(p); md = Math.min(md, d); } if (md < 26) { const k = smooth(24, 5, md); y = lerp(y, a / w - 1.3 - 0.05 * Math.max(md, 0) + 0.8 * (r2 - 0.5), k); for (const p of POOL) { const d = Math.hypot(x - p.x, z - p.z) - p.r; if (d < 2.6) y = Math.min(y, level(p) + tilt(p) * (x - p.x) - 1.0 - 0.3 * Math.max(0, d)); } } return [y, md];
}
function* mountain() {
  base = land(POOL[14].x, POOL[14].z) + 0.3; const n = (NU + 1) * (NS + 1), P = new Float32Array(n * 3), K = new Float32Array(n * 3), F = new Float32Array(n * 4), I = [], MD = new Float32Array(n), wet = C('#3f4438'), moss = C('#56603c'); let t = performance.now();
  for (let j = 0; j <= NS; j++) { const s = S0 + (S1 - S0) * j / NS; for (let i = 0; i <= NU; i++) { const k = j * (NU + 1) + i, u = 8 + (WID - 8) * Math.pow(i / NU, 1.12), x = X(s, u); P[k * 3] = x; const q = H(x, -s, u); P[k * 3 + 1] = q[0]; MD[k] = q[1]; P[k * 3 + 2] = -s; } if (performance.now() - t > 2.5) { yield; t = performance.now(); } }
  for (let j = 0; j < NS; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); yield; const N = g.attributes.normal, sn = C('#f2f4f6'), rk = C('#4e5358'), rk2 = C('#71747a'), c = new THREE.Color(), t2 = new THREE.Color(); if (N.getY(60) < 0) { for (let i = 0; i < I.length; i += 3) { const q = I[i]; I[i] = I[i + 1]; I[i + 1] = q; } g.setIndex(I); g.computeVertexNormals(); }
  for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], ny = g.attributes.normal.getY(i), v = fbm(x * 0.06, z * 0.06 + y * 0.03, 3), w = smooth(0.56, 0.80, ny + 0.24 * v + 0.14 * smooth(20, 110, y)), hot = smooth(9 + 5 * v, 2.5 + 2 * v, MD[i]); /* 泉边地暖，雪存不住，露出湿石与青苔 */ c.copy(rk).lerp(rk2, clamp(0.5 + v)).lerp(sn, w); c.lerp(t2.copy(wet).lerp(moss, clamp(0.5 + 1.1 * v)), hot); K[i * 3] = c.r; K[i * 3 + 1] = c.g; K[i * 3 + 2] = c.b; F[i * 4 + 2] = 0.55; F[i * 4 + 3] = 0.9 * (1 - hot); }
  g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setAttribute('aFx', new THREE.BufferAttribute(F, 4)); g.setAttribute('aCenter', g.attributes.position); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.computeBoundingSphere(); return g;
}
/** 池壁：泉水一层层结出来的石花，边沿圆厚，外面垂着钟乳似的褶 */
function basins() {
  const b = new GeoBuilder(), r = rng(5), M = 40, prof = [[-0.55, -0.55], [-0.28, -0.02], [0, 0.13], [0.26, 0.05], [0.5, -0.3], [0.72, -0.8], [1.15, -1.5], [1.9, -2.5], [3.0, -4.4]];
  for (const p of POOL) { const pos = [], idx = [], col = [], lv = level(p); for (let j = 0; j < prof.length; j++) for (let i = 0; i <= M; i++) { const a = i / M * TAU, fl = j > 3 ? 0.16 * Math.sin(a * 17 + p.i) * Math.sin(a * 5 + j * 0.3) + 0.1 * noise2(a * 6, j + p.i) : 0.03 * noise2(a * 9, p.i), R = edge(p, a) + prof[j][0] + fl; pos.push(p.x + Math.cos(a) * R, lv + prof[j][1] + tilt(p) * Math.cos(a) * R, p.z + Math.sin(a) * R); const k = j < 1 ? 0.78 : 0.96 - 0.05 * Math.max(0, j - 4) + 0.1 * noise2(a * 8, j * 0.7); const o = clamp(0.5 + 0.9 * noise2(a * 5, j * 0.35 + p.i)) * smooth(1, 4, j); col.push(k * lerp(0.84, 0.62, o), k * lerp(0.80, 0.48, o), k * lerp(0.70, 0.31, o)); /* 泉华：沿口乳白，往下被泉水染成赭黄 */ } for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, c = a + M + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); b.add(g, new THREE.Matrix4(), C('#ffffff'), { stroke: 0.55, snow: 0.12 }); }  return b.build();
}
/** 水面与池间薄薄的漫流。uv.x：离池心；uv.y：0 池水，1 漫流 */
function waters() {
  const P = [], U = [], I = [], M = 32; for (const p of POOL) { const o = P.length / 3, lv = level(p); P.push(p.x, lv, p.z); U.push(0, 0); for (let i = 0; i <= M; i++) { const a = i / M * TAU, R = edge(p, a) - 0.1; P.push(p.x + Math.cos(a) * R, lv + tilt(p) * Math.cos(a) * R, p.z + Math.sin(a) * R); U.push(1, 0); if (i < M) I.push(o, o + i + 2, o + i + 1); }
    /* 往低处挨得最近的那一汪流 */ let to = null, md = 1e9; for (const q of POOL) if (q.y < p.y - 0.6) { const d = Math.hypot(q.x - p.x, q.z - p.z) - q.r - p.r; if (d < md) { md = d; to = q; } } if (!to) continue; const a0 = Math.atan2(to.z - p.z, to.x - p.x), wd = 0.5 + 0.1 * p.r, e = P.length / 3, lt = level(to) + 0.04, n = 7, D = Math.max(0.9, md + 0.9); for (let j = 0; j <= n; j++) for (let i = 0; i <= 4; i++) { const a = a0 + (i / 4 - 0.5) * wd * 2 / p.r, k = j / n, R = edge(p, a) + 0.1 + D * k, y = lerp(lv + 0.16 + tilt(p) * Math.cos(a) * edge(p, a), lt, smooth(0, 1, k) ** 1.3) + (k > 0.05 && k < 0.95 ? 0.12 : 0); P.push(p.x + Math.cos(a) * R, y, p.z + Math.sin(a) * R); U.push(i / 4, 1 + k); } for (let j = 0; j < n; j++) for (let i = 0; i < 4; i++) { const a = e + j * 5 + i; I.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeBoundingSphere();
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: G, side: THREE.DoubleSide, transparent: true, vertexShader: COMMON + 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: COMMON + /* glsl */`varying vec2 vU; varying vec3 vW; void main(){ vec3 V=normalize(uCamPos-vW), li=uAmbCol*.9+uLightCol*.55; vec3 c; float al=1.;
    if(vU.y<.5){ float e=vU.x; vec2 q=vW.xz*.9; float n1=vn(q+uTime*.12), n2=vn(q*2.3-uTime*.17); vec3 n=normalize(vec3((n1-.5)*.16,1.,(n2-.5)*.16)); c=mix(vec3(.05,.36,.40),vec3(.36,.80,.72),smoothstep(.15,.98,e+(n1-.5)*.25))*li; float f=pow(1.-max(dot(n,V),0.),3.); c=mix(c,skyBase(reflect(-V,n)),.16+.55*f); c+=vec3(.9,.95,.9)*li*.22*smoothstep(.90,1.,e); c*=mix(1.,1.25,uNight); }
    else { float k=vU.y-1., s=vn(vec2(vU.x*14.,vW.y*1.6+uTime*1.5)); c=vec3(.86,.92,.90)*li; al=(.25+.6*s)*smoothstep(0.,.18,vU.x)*smoothstep(1.,.82,vU.x)*smoothstep(1.,.9,k); }
    gl_FragColor=vec4(applyFog(c,vW),al); }` }));
}
export class Alp {
  constructor(scene) { this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g); this.job = null; this.ok = false; this.smoke = []; }
  /** 趁标题画面先造好 */
  *early() { if (this.ok) return; this.job ??= this.build(); this.g.visible = false; while (!this.ok && !this.job.next().done) yield; }
  *build() { const g = yield* mountain(), M = variant(farMaterial(), 'ALP'), m = this.m = new THREE.Mesh(g, M); m.renderOrder = 0.6; this.g.add(m); yield; this.rim = new THREE.Mesh(basins(), solidMaterial()); this.g.add(this.rim); yield; this.wat = waters(); this.g.add(this.wat); this.smoke = POOL.filter(p => p.r > 3.3).map(p => ({ x: p.x, y: level(p) + 0.3, z: p.z, hot: p.r, ph: p.i * 1.7 })); this.ok = true; }
  /** d：山还在前头多远 */
  update(z, now) { const d = ((2550 + z) % L + L) % L, a = d > L - 330 ? d - L : d; if (!this.ok) { if (a > 1050) return; this.job ??= this.build(); const t = performance.now(); do { if (this.job.next().done) break; } while (now || performance.now() - t < 2); if (!this.ok) return; } const on = a < 900 && a > -330; this.g.visible = on; if (!on) return; const gz = z - a + 2550; if (gz !== this.gz) { for (const q of this.smoke) q.z += gz - (this.gz || 0); this.gz = gz; this.g.position.z = gz; } const near = a < 430; this.rim.visible = this.wat.visible = near; this.m.position.y = -130 * (1 - smooth(900, 690, a)); }
  get puffs() { return this.ok && this.g.visible && this.rim.visible ? this.smoke : []; }
}
