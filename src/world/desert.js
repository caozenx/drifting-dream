import * as THREE from 'three';
import { GeoBuilder, V3, C, TAU, mat, prim, stick, rng, noise2, fbm, clamp, lerp, smooth } from '../core/util.js';
import { G, COMMON, solidMaterial } from '../core/glsl.js';
import { Z0, sub, box, post, facade, rail, hip, lantern, GR } from './timber.js';
import { dougong } from './bracket.js';
import { pavilion } from './buildings.js';
import { CELL, SAND, MOON, sand, cx, hw, land as height } from './river.js';
import { tex } from './textures.js';

/**
 * 流沙：雪岭下来，先是砾石滩，再是沙山夹着一条河；水边留一线芦苇和胡杨。
 * 这里只放石窟之外的东西：烽燧、月牙泉边的亭、草木、沙脊上扬起的细沙。
 */
export const TOWER = { s: 2052, sd: -1, d: 27 };
const _c = {}, once = (k, f) => _c[k] ??= f();

/** 夯土烽燧：一层土一层芦苇地筑上去，风把棱角都磨圆了，顶上塌了一角 */
const towerGeo = () => once('tower', () => {
  const b = new GeoBuilder(), r = rng(8), NY = 58, NA = 44, H = 8.6, pos = [], col = [], idx = [], t = new THREE.Color(), A = C('#b8925f'), B = C('#8f6c45'), D = C('#6e5636'), SD = C('#c4a272');
  const P = (i, j) => { const a = i / NA * TAU, v = j / NY, y = -3.4 + v * (H + 3.4), w = lerp(3.9, 2.55, clamp(y / H)), /* 脚下塌下来的土，一坡一坡堆着，和沙丘接上 */ tal = 3.4 * Math.pow(smooth(2.5, -3.2, y), 1.35) * (0.45 + 1.1 * noise2(a * 1.3 + 11, 2.7)), c = Math.cos(a), s = Math.sin(a), q = w / Math.pow(Math.abs(c) ** 6 + Math.abs(s) ** 6, 1 / 6), lay = Math.abs(((y / 0.52) % 1 + 1) % 1 - 0.5), e = (fbm(a * 3 + 2, y * 0.5, 3) - 0.45) * 0.9 + (lay < 0.1 ? -0.12 : 0.05) * smooth(-0.6, 0.8, y) + 0.16 * (1 - (((y / 0.52) % 1 + 1) % 1)) * smooth(0.2, 1, y) /* 每一层夯土都比下一层收进一指，雪便搁得住 */ + tal - 0.7 * smooth(0.55, 0.75, noise2(a * 1.6 + 5, y * 0.32)), top = v > 0.99 ? (fbm(c * 1.7 + 4, s * 1.7, 3) - 0.62) * 3.4 - 1.5 * smooth(0.1, 0.9, c) : 0; return [c * (q + e), y + top * (v > 0.9 ? 1 : 0), s * (q + e), lay]; };
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) { const [x, y, z, l] = P(i % NA, j); pos.push(x, y, z); t.copy(A).lerp(B, clamp(0.3 + 1.1 * (fbm(i * 0.3, y * 0.7, 3) - 0.2))).lerp(D, l < 0.1 ? 0.6 * smooth(-0.4, 0.8, y) : 0).lerp(SD, smooth(1.5, -1.1, y)); col.push(t.r, t.g, t.b); }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, c = a + NA + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  const o = pos.length / 3; pos.push(0, H - 1.9, 0); col.push(B.r, B.g, B.b); for (let i = 0; i < NA; i++) idx.push(NY * (NA + 1) + i, o, NY * (NA + 1) + i + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); b.add(g, new THREE.Matrix4(), C('#ffffff'), { stroke: 0.9, snow: 3 });
  /* 夯层里露出来的苇秆与木骨 */ for (let i = 0; i < 46; i++) { const a = r() * TAU, y = 0.52 * (1 + (r() * 14 | 0)), q = lerp(3.9, 2.6, y / H) + r.range(-0.2, 0.1), k = Math.pow(Math.abs(Math.cos(a)) ** 6 + Math.abs(Math.sin(a)) ** 6, -1 / 6), p = V3(Math.cos(a) * q * k, y, Math.sin(a) * q * k); stick(b, p, p.clone().add(V3(Math.cos(a) * r.range(0.2, 0.5), r.range(-0.12, 0.05), Math.sin(a) * r.range(0.2, 0.5))), 0.02, 0.008, C('#a89060'), { n: 4, stroke: 0.3, snow: 2 }); }
  return b.build();
});

/** 脚下的坍土一点点贴到实际的坡面上，坡往下落它也跟着往下铺 */
const settle = (g, x, y, z, ry) => once('settled', () => {
  const p = g.attributes.position, c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i); if (py > 2.4) continue; const gy = height(x + c * px + s * pz, z - s * px + c * pz) - y; p.setY(i, lerp(py, gy - 0.3 * smooth(-1.6, -3.2, py), smooth(2.4, -2.4, py))); }
  p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); return g;
});

/** 依崖的楼阁：一层层飞檐贴着石壁往上收，最上一重檐探过崖顶。正面朝 +z */
export function* cliffHall() {
  if (_c.hall) return _c.hall;
  const b = new GeoBuilder(), r = rng(41), lamps = [], RW = { col: '#a05a3c', beam: '#8a4c32', board: '#b27a52', lat: '#74402a', plas: '#cdb28a' }, tile = '#77736a', mud = C('#b9966c'), V = 1.3, D = 2.4;
  const T = [[12.4, 3.5, ['plas', 'win', 'door', 'win', 'plas']], [10.6, 2.85, ['plas', 'win', 'door', 'win', 'plas']], [8.8, 2.8, ['win', 'door', 'win']], [6.9, 2.8, ['win', 'door', 'win']]];
  /* 砖石台基：一皮一皮错缝，当中五级踏步 */ const fz = 2.3; for (let k = 0; k < 4; k++) for (let i = 0; i < 14; i++) { const w = 15.4 / 14; box(b, -7.7 + (i + 0.5 + (k % 2) * 0.5) * w * (13.5 / 14), -0.28 + k * 0.28, fz - 0.28 - (k === 3 ? -0.05 : r() * 0.03), w * 0.95, 0.27, 0.6, C(k === 3 ? '#b8a482' : '#a08a6a').multiplyScalar(r.range(0.88, 1.08)), { stroke: 0.9, snow: k === 3 ? 1 : 0.3 }); } box(b, 0, 0.24, -0.6, 15.1, 1.1, 5.3, '#a8926f', { stroke: 0.8, snow: 1 });
  for (let i = 0; i < 5; i++) box(b, 0, 0.56 - i * 0.2, fz + 0.18 + i * 0.32, 3.2, 0.2, 0.36, C('#b3a07f').multiplyScalar(r.range(0.92, 1.05)), { stroke: 0.9, snow: 1 }); for (const s of [-1, 1]) box(b, s * 1.78, 0.2, fz + 0.75, 0.34, 0.26, 1.9, '#a8936f', { stroke: 0.8, snow: 1 }, 0.52);
  let y = 0.8; for (const [i, [w, H, kinds]] of T.entries()) { yield;
    const top = i === 3, n = kinds.length, bw = w / n, zf = -0.38 * i, zc = zf + V, Ye = y + H + 0.36;
    /* 里墙：隔扇、直棂窗、抹泥的壁 */ box(b, 0, y + H / 2, zf - D / 2 - 0.08, w - 0.1, H, D, '#8a6a4a', GR); facade(sub(b, 0, 0, zf), { w, H, bays: kinds, W: RW, r, y, lat: 3, lit: () => r() < 0.4, cr: 0.11, key: 300 + i * 20 });
    /* 两肋夯土墙，把楼夹在崖里 */ for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const h = (H + 1.1) / 5; box(b, s * (w / 2 + 0.52 - k * 0.03), y - 0.15 + (k + 0.5) * h, zf - 0.55 - k * 0.05, 0.86, h + 0.01, 3.1, mud.clone().multiplyScalar(r.range(0.9, 1.06)), { stroke: 0.95, snow: 0.4 }); }
    yield;
    /* 外廊：楼板、挑出来的梁头、檐柱 */ if (i) { const m = Math.round(w / 0.42); for (let k = 0; k < m; k++) box(b, -w / 2 + (k + 0.5) * w / m, y - 0.03, zf + V / 2 + 0.1, w / m - 0.015, 0.08, V + 0.34, C('#9a6844').multiplyScalar(r.range(0.84, 1.1)), { stroke: 0.9, snow: 1 }); box(b, 0, y - 0.15, zc + 0.12, w + 0.5, 0.17, 0.14, RW.beam); for (let k = 0; k <= n * 3; k++) box(b, -w / 2 + k * w / n / 3, y - 0.15, zc + 0.24, 0.12, 0.13, 0.22, RW.col, Z0); }
    for (let k = 0; k <= n; k++) { const x = -w / 2 + k * bw; post(b, x, y, zc, H, 0.15, C(RW.col).multiplyScalar(r.range(0.92, 1.08)), { base: !i }); box(b, x, y + H - 0.3, zf + V / 2, 0.13, 0.2, V, RW.beam, Z0); /* 一攒一攒的斗拱 */ dougong(b, x, y + H - 0.02, zc, 0.86, '#945036'); if (k < n) { for (const u of [1 / 3, 2 / 3]) dougong(b, x + bw * u, y + H - 0.02, zc, 0.66, '#a76644'); for (const e of [0, 1]) { const q = e ? -1 : 1, x1 = x + e * bw + q * 0.14; for (let d = 0; d < 3; d++) box(b, x1 + q * (0.1 + d * 0.13), y + H - 0.47 - 0.05 * (2 - d), zc, 0.15, 0.07 + 0.07 * (2 - d), 0.07, RW.lat, Z0); } } }
    box(b, 0, y + H - 0.1, zc, w + 0.55, 0.2, 0.2, RW.beam); box(b, 0, y + H - 0.37, zc, w, 0.13, 0.13, RW.col); box(b, 0, y + H - 0.235, zc, w, 0.1, 0.05, '#b98a5c', Z0); box(b, 0, Ye + 0.0, zc + 0.36, w + 0.9, 0.13, 0.13, RW.beam, Z0); box(b, 0, Ye - 0.03, zc, w + 0.5, 0.13, 0.15, RW.beam, Z0);
    if (i) for (let k = 0; k < n; k++) rail(b, -w / 2 + k * bw + 0.15, -w / 2 + (k + 1) * bw - 0.15, y + 0.02, zc + 0.02, RW, 0.78, 3);
    yield;
    /* 出檐：平缓，只在角上轻轻挑起；檐口一排瓦当 */ const hw = w + 2.9, hd = (D / 2 + V + 1.35) * 2, z = zf - D / 2, curl = 0.4; hip(b, { w: hw, d: hd, h: top ? 2.1 : 1.6, y: Ye + 0.06, z, curl, c: tile, rd: top ? 0.5 : 0.66, pitch: 0.33, wood: '#8c5236' });
    { const m = Math.round(hw / 0.33); for (let k = 0; k < m; k++) { const t = -1 + 2 * (k + 0.5) / m, e = Math.abs(t) ** 3.2 * curl, q = 1 + e * 0.11; b.add(prim.cyl(7), mat(t * hw / 2 * q, Ye + 0.1 + e, z + hd / 2 * q + 0.02, Math.PI / 2, 0, 0, 0.085, 0.06, 0.085), C(tile).multiplyScalar(r.range(0.95, 1.25)), { stroke: 0.5, snow: 0.4 }); } }
    for (const s of [-1, 1]) { const q = 1 + curl * 0.11, x = s * hw / 2 * q, zz = z + hd / 2 * q, yy = Ye + curl; /* 檐角小铜铎 */ b.add(prim.taper(7, 0.55), mat(x * 0.985, yy - 0.2, zz - 0.06, 0, 0, 0, 0.085, 0.17, 0.085), C('#6a6a4c'), Z0); if (i < 2) { const lx = s * bw * 0.5; lantern(b, lx, y + H - 0.42, zc + 0.02, 0.72, -0.85, '#e8743c'); if (!i) lamps.push([lx, y + H - 0.8, zc + 0.9]); } }
    y = Ye + 0.06 + 0.64; } yield;
  const g = b.build(); g.userData.lamps = lamps; return _c.hall = g;
}

const In = (ch, s) => s >= ch.s0 && s < ch.s0 + CELL, Z = (ch, s) => ch.z0 - (s - ch.s0);
/** 这一段有没有沙；沙丘上该长什么、摆什么 */
export function* desert(ch, { put, sp, taken, r, world }) {
  if (ch.s0 + CELL <= SAND.s0 || ch.s0 >= SAND.s1) return; const own = (g, m, x, y, z, ry = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.y = ry; ch.add(q); return q; }, at = (s, sd, d) => { const z = Z(ch, s), x = cx(z) + sd * (hw(z) + d); return [x, height(x, z), z]; };
  if (In(ch, TOWER.s)) { const [x, y, z] = at(TOWER.s, TOWER.sd, TOWER.d), m = own(settle(towerGeo(), x, y - 0.25, z, 0.5), solidMaterial(), x, y - 0.25, z, 0.5); m.userData.keep = true; taken.push([x, z, 7.5]); ch.items.push({ kind: 'house', x, y: y + 4, z, r: 4, deg: 2 });
    /* 一截矮墙顺着坡往下走，越远越矮，最后没进沙里 */ const b = new GeoBuilder(); for (let i = 0; i < 20; i++) { const k = i / 19, px = x - 1.2 - 2.2 * Math.sin(i * 0.12), pz = z - 3.6 - i * 0.84, h = 2.1 * (1 - k) ** 0.75 * (0.7 + 0.6 * noise2(i * 0.7, 3)); b.add(prim.box(), mat(px, height(px, pz) + h / 2 - 0.5, pz, 0, r.range(-0.1, 0.1), 0, r.range(0.75, 1.0), h + 1, 0.95), C('#b08a5a').multiplyScalar(r.range(0.88, 1.08)), { stroke: 0.95, snow: 2.4 }); if (i % 4 === 0) taken.push([px, pz, 1.8]); } const g = b.build(); ch.own.push(g); own(g, solidMaterial(), 0, 0, 0); yield; }
  if (In(ch, MOON.s + 17)) { /* 月牙泉边一座亭 */ const [x, , z] = at(MOON.s + 17, MOON.sd, 29), y = Math.max(0.9, height(x, z)), g = world.pav2 ??= pavilion(); g.position.set(x, y - 0.3, z); g.rotation.y = 0.4; ch.add(g); ch.keep2 = g; taken.push([x, z, 6]); ch.lamps.push({ x, y: y + 3.2, z }); ch.items.push({ kind: 'pavilion', x, y: y + 3, z, r: 3.6, deg: 3 }); yield; }
  const dry = (a, b, f = 20) => s => smooth(a - f, a, s) * smooth(b + f, b, s), dP = s => Math.max(0.35 * dry(2070, 2096)(s), dry(2216, 2322)(s)), dT = dry(2012, 2325), dB = dry(1996, 2318), noMoon = q => Math.hypot(q.x - at(MOON.s, MOON.sd, MOON.d)[0], q.z - Z(ch, MOON.s)) > 12;
  /* 胡杨：水边三三两两，一棵有一棵的样子，不成行 */ yield* put(ch, 'poplar', sp(9, { dMin: 2.5, dMax: 15, sMin: 0.72, sMax: 1.25, gap: 6.5, dens: dP, avoid: 3 }).filter(noMoon));
  yield* put(ch, 'tama', sp(6, { dMin: 1.5, dMax: 12, sMin: 0.6, sMax: 1.2, gap: 3.4, dens: dT, avoid: 1, hMax: 2.2 }).filter(noMoon));
  yield* put(ch, 'thorn', sp(20, { dMin: 3, dMax: 30, sMin: 0.6, sMax: 1.5, gap: 1.8, dens: dB, avoid: 0.5, hMax: 7 }).filter(noMoon));
  /* 枯了的老胡杨，斜斜地立在沙里 */ for (const [s, sd, d, q] of [[2078, 1, 17, 0.8], [2212, -1, 19, 0.95], [2306, 1, 20, 0.75]]) if (In(ch, s)) { const [x, y, z] = at(s, sd, d); yield* put(ch, 'bare', [{ x, y: y - 0.1, z, s: q, rot: s, tx: 0.08, tz: -0.1, sd, plain: 1 }]); }
}

/** 起风时，沙脊上扬起的一缕缕细沙：只在沙漠里画，最多二十来片 */
export class Plumes {
  constructor(scene) { const N = 22, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1, 6, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); this.a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); g.setAttribute('iP', this.a); g.instanceCount = 0; this.N = N; this.u = { ...G, uMap: { value: tex.mist() }, uK: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: COMMON + /* glsl */`attribute vec4 iP; varying vec2 vU; varying vec3 vW; varying float vA; void main(){ vU=uv; float u=uv.x; vec2 w=normalize(uAir.xy+1e-4); float L=9.+7.*iP.w; vec3 p=iP.xyz+vec3(w.x,0.,w.y)*(u*L-1.); float h=(1.1+2.2*u)*(.7+.6*iP.w); p.y+=position.y*h+.35+u*.9+.25*sin(uTime*1.3+iP.w*30.+u*4.); vW=p; vA=(.5+.5*sin(uTime*(.35+.3*iP.w)+iP.w*50.))*smoothstep(0.,.12,u)*smoothstep(1.,.35,u); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: COMMON + /* glsl */`uniform sampler2D uMap; uniform float uK; varying vec2 vU; varying vec3 vW; varying float vA; void main(){ float q=vn(vec2(vU.x*7.-uTime*1.9+vW.x*.1,vU.y*4.+vW.z*.07)), a=uK*vA*smoothstep(0.,.35,vU.y)*smoothstep(1.,.45,vU.y)*(.25+.95*q); if(a<.01) discard; vec3 c=vec3(.80,.62,.38)*(uAmbCol*.75+uLightCol*.75); gl_FragColor=vec4(applyFog(c,vW),a*.62); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.layers.set(3); this.mesh.visible = false; scene.add(this.mesh); this.at = 1e9; }
  /** 找出附近的脊线：横着看一排，最高又往两边落的那一点就是 */
  seek(z, s) { let n = 0; const A = this.a.array; for (let i = 0; i < 44 && n < this.N; i++) { const q = s - 20 + i * 4.6, zz = z - (q - s), sd = i & 1 ? 1 : -1; if (sand(q) < 0.8) continue; let b = -1, bd = 0; for (let d = 30; d < 108; d += 3) { const h = height(cx(zz) + sd * (hw(zz) + d), zz); if (h > b) { b = h; bd = d; } } if (b < 9) continue; A[n * 4] = cx(zz) + sd * (hw(zz) + bd); A[n * 4 + 1] = b; A[n * 4 + 2] = zz; A[n * 4 + 3] = (i * 0.618) % 1; n++; } this.a.needsUpdate = true; this.mesh.geometry.instanceCount = n; }
  update(z, s, air, c) { const k = Math.max(sand(clamp(s + 50, 0, SAND.s1)), sand(s)) * smooth(0.3, 0.8, air) * (1 - clamp(c.snow * 2)) * (1 - 0.8 * clamp(c.rain)); this.mesh.visible = k > 0.02 && this.mesh.geometry.instanceCount > 0 || false; if (k <= 0.02) { this.at = 1e9; return; } if (Math.abs(z - this.at) > 30) { this.at = z; this.seek(z, s); this.mesh.visible = true; } this.u.uK.value = k; }
}
