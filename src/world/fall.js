import * as THREE from 'three';
import { rng, C, V3, TAU, clamp, lerp, smooth, noise2, fbm, ridge, GeoBuilder, prim, mat } from '../core/util.js';
import { G, COMMON, solidMaterial } from '../core/glsl.js';
import { CELL, FALL, OUT, GROT, cx, hw } from './river.js';
import { wall, rockTone } from './cliffs.js';
import { Billboards } from './life.js';
import { tex } from './textures.js';
import { plant } from './flora.js';

/** 两处洞口的崖面：a 沿河往前，d 往岸里，y 高。P 得真实位置，inv 反过来由位置求 a、d */
export const front = F => { const z = -F.s, X0 = cx(z) + F.sd * hw(z), cT = Math.cos(F.turn), sT = Math.sin(F.turn), D = F.d, H = F.h; const P = (a, d, y) => ({ x: X0 + F.sd * (D + (d - D) * cT - a * sT), y, s: F.s + a * cT + (d - D) * sT }), inv = (x, s) => { const p = F.sd * (x - X0) - D, q = s - F.s; return [q * cT - p * sT, D + p * cT + q * sT]; };
  if (F === FALL) return { P, inv,
    lip: a => H - 0.35 + 0.9 * smooth(1.6, 4.2, Math.abs(a)) + (fbm(a * 0.23 + 3, 1.7, 3) - 0.45) * 3.4 * smooth(2, 9, Math.abs(a)) - 5.5 * smooth(13, 24, Math.abs(a)),
    face: (a, y) => { const aa = Math.abs(a), v = clamp(y / H); let q = D + 1.3 * smooth(3.4, 0.6, aa) + 0.05 * y * smooth(2, 8, aa) + 0.028 * a * a * 0.6; q -= 1.35 * smooth(0.46, 0.43, v) * smooth(8.5, 3, aa) + 0.7 * smooth(0.70, 0.67, v) * smooth(1.8, 4, aa); /* 细瀑左右那一段抚平些，免得叠出黑沟 */ const m = 1 - 0.8 * smooth(4.2, 1.6, Math.abs(a + 6.4)); q -= (ridge(a * 0.34 + 4, y * 0.05 + 1, 3) - 0.4) * 2.4 * smooth(1.2, 3.2, aa) * m; q -= (ridge(a * 1.05, y * 0.12 + 7, 2) - 0.4) * 0.7 * m; q -= (fbm(a * 0.7, y * 0.9 + 3, 3) - 0.45) * 0.9; return q; } };
  return { P, inv, lip: a => H + (fbm(a * 0.2 + 6, 2.3, 3) - 0.45) * 3.6 - 6.5 * smooth(8, 20, Math.abs(a)), face: (a, y) => D + 0.022 * a * a + 0.07 * y - (ridge(a * 0.22 + 2, y * 0.07 + 4, 3) - 0.4) * 2.2 - (ridge(y * 0.34 + noise2(a * 0.1, 3), a * 0.05 + 8, 2) - 0.45) * 0.9 - (fbm(a * 0.6, y * 0.8 + 6, 3) - 0.45) * 0.9 }; };
/** 崖面上的洞口：落在洞里的格点推到洞沿上去，边才齐整自然；返回推过的 [a, y]，不在洞里则为 null */
const mouth = (F, u) => { const fr = front(F), H = GROT.tall(u), yc = H * 0.3, inn = (l, y) => y < H && Math.abs(l) < GROT.arch(u, Math.max(0, y)) * (1.17 + 0.6 * Math.max(0, fbm(l * 0.35 + 5, y * 0.4 + F.s, 3) - 0.44)); return (a, y) => { const p = fr.P(a, F.d + 1, y), t = GROT.find(p.x, p.s); if (!t) return null; const l0 = t.lat; if (!inn(l0, y)) return null; let lo = 1, hi = 1; const L = k => l0 * k + (l0 < 0 ? -1 : 1) * (k - 1) * 0.8, Y = k => y > yc ? yc + (y - yc) * k : y; while (inn(L(hi), Y(hi)) && hi < 60) hi *= 1.4; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (inn(L(m), Y(m))) lo = m; else hi = m; } const q = GROT.pos(u, L(hi)); return [fr.inv(q.x, q.s)[0], Y(hi)]; }; };
/** 下游的崖口：一面青灰的石崖，中间一道高高的裂口 */
export function* outlet(ch, taken) {
  const F = OUT, ds = F.s - ch.s0; if (ds < -34 || ds > CELL + 34) return; const z0 = ch.z0 - ds, fr = front(F), Pw = (a, d, y) => { const p = fr.P(a, d, y); return V3(p.x, p.y, z0 - (p.s - F.s)); }; for (const [a, d, q] of [[0, 2, 7], [0, 10, 9], [-9, 8, 7], [9, 8, 7], [16, 9, 5], [-16, 9, 5], [0, 18, 7]]) { const p = Pw(a, d, 0); taken.push([p.x, p.z, q]); }
  if (ds < 0 || ds >= CELL) return; yield* wall(ch, Pw, z0, -24, 24, fr.face, fr.lip, rockTone('#99938a', '#686a69', '#6c7a50'), F.sd, 0.42, 44, mouth(F, GROT.len));
}

/** 洞口的石灯：莲座、六角石柱、镂空的灯室、翘角的石顶，顶上一颗宝珠。高一米九，年头久了，石色深浅不匀，背阴处生着苔 */
function caveLamp(b, p, ry, k, lean) {
  const M = mat(p.x, p.y, p.z, lean, ry, lean * 0.6, k), at = (...v) => M.clone().multiply(mat(...v)), S = (v, o = 0) => C('#8f8a80').lerp(C('#6c7a50'), o).multiplyScalar(v), O = { stroke: 0.8, snow: 1 }, lathe = (L, n, c, o = {}) => { let g = new THREE.LatheGeometry(L.map(([x, y]) => new THREE.Vector2(x, y)), n); g = g.toNonIndexed(); g.computeVertexNormals(); b.add(g, at(0, 0, 0), c, { ...O, ...o }); };
  lathe([[0.001, -0.5], [0.4, -0.5], [0.42, 0.1], [0.36, 0.14]], 6, S(0.78, 0.35)); lathe([[0.36, 0.12], [0.33, 0.2], [0.2, 0.28], [0.13, 0.31]], 12, S(0.95, 0.2)); // 石础、覆莲
  lathe([[0.13, 0.3], [0.105, 0.42], [0.1, 0.78], [0.125, 0.92]], 6, S(0.92, 0.1)); lathe([[0.1, 0.6], [0.135, 0.62], [0.135, 0.66], [0.1, 0.68]], 6, S(1.02)); // 石柱，腰上一道箍
  lathe([[0.12, 0.9], [0.24, 0.98], [0.31, 1.04], [0.31, 1.1], [0.001, 1.1]], 12, S(1)); // 仰莲托着灯室
  for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6 * TAU; b.add(prim.box(), at(Math.sin(t) * 0.215, 1.27, Math.cos(t) * 0.215, 0, t, 0, 0.055, 0.34, 0.06), S(0.98), O); } b.add(prim.cyl(6), at(0, 1.13, 0, 0, 0, 0, 0.235, 0.06, 0.235), S(0.94), O); b.add(prim.cyl(6), at(0, 1.42, 0, 0, 0, 0, 0.235, 0.05, 0.235), S(0.94), O);
  b.add(prim.cyl(8), at(0, 1.27, 0, 0, 0, 0, 0.155, 0.27, 0.155), C('#ffb868'), { emis: -1.6, stroke: 0, snow: 0 }); // 灯火，天黑才亮
  lathe([[0.001, 1.43], [0.43, 1.45], [0.45, 1.5], [0.3, 1.58], [0.17, 1.68], [0.09, 1.76], [0.07, 1.78]], 6, S(0.86, 0.3)); lathe([[0.07, 1.76], [0.1, 1.8], [0.085, 1.87], [0.03, 1.93], [0.001, 1.95]], 10, S(0.96, 0.15));
}

/** 枫山尽头的瀑布：石壁自成一片，水从豁口翻下来，在半腰的石台上碎一次，再落进潭里；水帘后面就是洞口 */
let _mat, _bill;
const waterMat = () => { if (_mat) return _mat; _mat = new THREE.ShaderMaterial({ uniforms: { ...G }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: COMMON + /* glsl */`
    attribute vec4 aF; varying vec3 vW; varying vec4 vF; void main(){ vF=aF; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: COMMON + /* glsl */`
    varying vec3 vW; varying vec4 vF; // u -1..1，落下几米，半宽，层
    void main(){ if(uClip>1.5) discard; if(uClip>.5&&vW.y<-.06) discard; float l=max(vF.y,0.), x=vF.x*vF.z+vF.w*9., t=uTime, f=l/FL;
      // 自由落体：越落越快，水团被越拉越长。q 是这团水离开崖口的时刻
      float q=t-sqrt(l+.12)*.62; x+=(vn(vec2(q*1.3,vF.w*5.+3.))-.5)*.22*f+(vn(vec2(l*.22,vF.w*3.+x*.3))-.5)*.35;
      float big=vn(vec2(x*.8,q*2.1)), rope=vn(vec2(x*2.7+big*.8,q*3.4)), str=vn(vec2(x*8.5,q*5.2+rope*2.)), fine=vn(vec2(x*27.,q*10.)), hair=vn(vec2(x*66.,q*17.));
      /* 比像素还细的水丝取平均；镜头贴近时水帘化成柔柔一层，不一丝一丝地闪 */ vec3 V=uCamPos-vW; float dc=length(V), nr=smoothstep(12.,3.5,dc), fx=fwidth(x), fq=fwidth(q); fine=mix(fine,.5,max(smoothstep(.2,.8,27.*fx+10.*fq),.85*nr)); hair=mix(hair,.5,max(smoothstep(.2,.8,66.*fx+17.*fq),nr)); str=mix(str,.5,max(smoothstep(.3,1.,8.5*fx+5.2*fq),.5*nr));
      float den=big*.30+rope*.28+str*.20+fine*.13+hair*.09, e=abs(vF.x), thin=vF.w>1.5?.14:vF.w>.5?.07:0.;
      float th=mix(.06,.30,smoothstep(.0,.9,f))+thin+.42*pow(e,3.); float al=smoothstep(th-.1*nr,th+.34+.2*nr,den)*(1.-.3*nr); al*=smoothstep(1.,.74,e+(.5-rope)*.35)*smoothstep(-.02,1.1,vW.y+.6*fine); /* 落水处化进白沫里 */
      al=mix(al,min(1.,al*.5+.55),smoothstep(.9,.0,l)*smoothstep(1.,.7,e)); al*=mix(.90,.66,f)*(vF.w>1.5?.40:vF.w>.5?.62:1.);
      // 船到水帘下：水从篷上分开，船身底下是干的
      vec2 hd=vW.xz-uHull.xy, fw=-vec2(sin(uHull.z),cos(uHull.z)); float lz=abs(dot(hd,fw)), lx=abs(dot(hd,vec2(-fw.y,fw.x))); if(uHull.w>.5) al*=1.-smoothstep(1.75,1.25,lx+.3*(rope-.5))*smoothstep(4.9,4.2,lz)*smoothstep(3.0,2.5,vW.y);
      al*=smoothstep(1.,5.,dc); float fd=smoothstep(uFar*.84,uFar*.7,distance(vW.xz,uCamPos.xz)); if(al*fd<.01) discard;
      vec3 wc=mix(vec3(.30,.40,.44),vec3(.90,.95,.98),smoothstep(.30,.72,den+.12*(str-.5))); float glow=.55+.45*smoothstep(.0,.55,f); vec3 col=wc*(uAmbCol*.95+uLightCol*.55*glow+uFlash*vec3(.5,.55,.7)); col+=wc*pointLights(vW,V/dc)*.7;
      gl_FragColor=vec4(applyFog(col,vW),al*fd*(uClip>.5?.8:1.)); }`.replace(/FL/g, FALL.h.toFixed(1)) }); _mat.userData.shared = true; return _mat; };

export function* waterfall(ch, taken) {
  const { s, sd, d: D, h: H } = FALL; let ds = s - ch.s0; if (ds < -30 || ds > CELL + 30) return; const z0 = ch.z0 - ds, X0 = cx(z0) + sd * hw(z0);
  for (const [a, d, q] of [[0, 4, 9], [0, 11, 10], [-9, 8, 4], [9, 8, 4], [0, 19, 5]]) taken.push([X0 + sd * d, z0 - a, q]);
  if (ds < 0 || ds >= CELL) return;
  const r = rng(91), own = g => { ch.own.push(g); return g; }, fr = front(FALL), { lip, face } = fr, P = (a, d, y) => { const p = fr.P(a, d, y); return V3(p.x, p.y, z0 - (p.s - s)); }, hole = mouth(FALL, 0);
  { const NA = 100, NY = 40, H1 = [], pos = [], col = [], fx = [], idx = [], t = new THREE.Color(), rock = C('#7d776e'), dark = C('#4c4a47'), moss = C('#6d7a48'), wet = C('#3c3f41'); const W = 25, at = (i, j) => { const a = -W + 2 * W * i / NA, top = Math.max(1.2, lip(a)), k = j / (NY - 5); if (j <= NY - 5) { const y = -1.8 + (top + 1.8) * k; return [a, face(a, y), y]; } const b = (j - NY + 5) / 5; return [a, face(a, top) + b * 9.5, top + 0.25 * Math.sin(b * 3) + (noise2(a * 0.8, b * 6) - 0.5) * 0.5 - b * b * 0.8]; };
    for (let j = 0; j <= NY; j++, j % 5 ? 0 : yield) for (let i = 0; i <= NA; i++) { let [a, d, y] = at(i, j); { const q = j <= NY - 5 ? hole(a, y) : null; H1.push(!!q); if (q) { [a, y] = q; d = face(a, y) + 0.12; } } const p = P(a, d, y); pos.push(p.x, p.y, p.z - z0); const e = fbm(a * 0.6, y * 0.6, 3), cr = ridge(a * 1.05, y * 0.12 + 7, 2); t.copy(dark).lerp(rock, clamp(0.25 + cr * 0.75 + (e - 0.45) * 0.9)); const top = j > NY - 6 ? 1 : smooth(0.55, 0.75, fbm(a * 0.3 + 9, y * 0.5, 3)) * 0.7; t.lerp(moss, top * 0.8); t.lerp(wet, 0.75 * smooth(4.6, 1.8, Math.abs(a + 0.4)) * smooth(H, H - 1, y) + 0.4 * smooth(1.6, 0, y)); col.push(t.r, t.g, t.b); fx.push(0, 0, 0.85, 2.2); }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const q = j * (NA + 1) + i, u = q + NA + 1; if (H1[q] && H1[q + 1] && H1[u] && H1[u + 1]) continue; if (sd > 0) idx.push(q, q + 1, u, q + 1, u + 1, u); else idx.push(q, u, q + 1, q + 1, u, u + 1); }
    const g = own(new THREE.BufferGeometry()), A = (n, v, c) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, c)); A('position', pos, 3); A('color', col, 3); A('aFx', fx, 4); A('aCenter', pos, 3); A('uv', new Array(pos.length / 3 * 2).fill(0), 2); g.setIndex(idx); g.computeVertexNormals(); { /* 法线朝河 */ const N = g.attributes.normal; let q = 0; for (let i = 0; i < N.count; i++) q += N.getX(i) * -sd; if (q < 0) { for (let i = 0; i < idx.length; i += 3) { const x = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = x; } g.setIndex(idx); g.computeVertexNormals(); } } g.computeBoundingSphere(); const m = new THREE.Mesh(g, solidMaterial()); m.position.z = z0; ch.group.add(m); }
  yield;
  // —— 潭边乱石 ——
  { const b = new GeoBuilder(), rk = (a, d, y, q, c = '#6e6a63') => { const g = new THREE.IcosahedronGeometry(1, 2), N = g.attributes.position; for (let i = 0; i < N.count; i++) { const v = V3().fromBufferAttribute(N, i), k = 0.72 + 0.55 * fbm(v.x * 1.3 + a * 3 + 9, v.y * 1.3 + v.z * 1.7 + d * 2 + 5, 3); N.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k); } g.computeVertexNormals(); const p = P(a, d, y); b.add(g, mat(p.x, p.y, p.z, r() * 0.4, r() * TAU, r() * 0.4, q), C(c).multiplyScalar(r.range(0.8, 1.12)), { stroke: 0.85, snow: 2, shade: v => 0.55 + 0.5 * clamp((v.y + 0.1) / 0.8) }); };
    for (const [a, d, y, q] of [[-6.3, D - 0.6, 0.1, 1.45], [6.6, D - 0.4, 0.2, 1.6], [-6.8, D - 3, 0.2, 1.1], [7.1, D - 3.6, 0.1, 1.25], [-6.6, D - 6, 0.2, 0.95], [6.9, D - 6.6, 0.25, 1.05], [-5.8, 1.2, 0.05, 0.8], [6.0, 0.6, 0.0, 0.9], [6.1, D - 5.4, -0.3, 0.55], [-6.0, D - 5.2, -0.25, 0.5], [-7.4, 2.8, 0.4, 0.7], [7.6, 3.4, 0.4, 0.8]]) rk(a, d, y, q); /* 左右两块大石上各立一盏石灯，不说什么，夜里自己亮着 */ for (const [a, d, y, k, l] of [[-6.8, D - 3, 0.78, 1.12, 0.025], [7.1, D - 3.6, 0.82, 1.16, -0.03]]) { const p = P(a, d, y); caveLamp(b, p, a, k, l); ch.lamps.push({ x: p.x, y: p.y + 1.27 * k, z: p.z }); } const g = own(b.build()); ch.group.add(new THREE.Mesh(g, solidMaterial())); }
  yield;
  // —— 水 ——
  { const pos = [], F = [], idx = []; let n = 0; /* 水贴着豁口翻出来，照抛物线落下；碰到石台又弹出去一点 */ const strand = (a0, w0, w1, lay, off, o = {}) => { const { y0 = H - 0.3, y1 = -0.05, drift = 0, hug = 0 } = o, NV = 40, NU = 10, q = n, st = H * 0.46, dT = face(a0, y0 - 0.4) - 0.3; for (let j = 0; j <= NV; j++) { const v = j / NV, k = clamp((v - 0.08) / 0.92); let y, d; if (v < 0.08) { const e = v / 0.08; y = y0 + 0.14 * (1 - e * e); d = dT + 2.2 * (1 - e); } else { y = lerp(y0, y1, k); d = dT - 0.30 * Math.sqrt(y0 - y); if (y < st) d = Math.min(d, face(a0, st - 0.5) - 0.25) - 0.34 * Math.sqrt(st - y); if (hug) d = Math.max(d, face(a0, y) - 0.35); } const w = lerp(w0, w1, Math.pow(k, 0.8)); for (let i = 0; i <= NU; i++) { const u = i / NU * 2 - 1, p = P(a0 + drift * k + u * w, d - off + 0.3 * u * u, y); pos.push(p.x, p.y, p.z - z0); F.push(u, y0 - y, w, lay); n++; } } for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = q + j * (NU + 1) + i, b = a + NU + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } };
    strand(0, 1.9, 3.1, 0, 0); strand(-0.35, 1.5, 2.9, 1, 0.30, { drift: 0.2 }); strand(0.4, 1.3, 3.7, 2, 0.62, { drift: -0.3 }); strand(-6.9, 0.2, 0.42, 1, 0.1, { y0: lip(-6.9) - 0.1, drift: -0.2, hug: 1 }); strand(7.3, 0.16, 0.3, 1, 0.1, { y0: lip(7.3) - 0.1, drift: 0.2, hug: 1 }); const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F, 4)); g.setIndex(idx); g.computeBoundingSphere(); const m = new THREE.Mesh(g, waterMat()); m.position.z = z0; m.layers.set(1); m.renderOrder = 3; ch.group.add(m); }
  // —— 水雾、溅起的水珠、潭里的白沫 ——
  if (!_bill) { _bill = new Billboards(84, { map: tex.mist(), additive: false, order: 4, frag: `float a=texture2D(uMap,vUv).a; a*=smoothstep(.5,.12,length(vUv-.5))*vCol.a; vec3 c=vCol.rgb*(uAmbCol*1.05+uLightCol*.55); gl_FragColor=vec4(applyFog(c,vW),a*smoothstep(3.,9.,distance(vW,uCamPos)));` }); }
  ch.group.add(_bill.mesh); ch.keep = _bill.mesh; const R = Array.from({ length: 84 }, (_, i) => ({ p: r(), a: r.range(-1, 1), d: r.range(-1, 1), v: r.range(0.7, 1.3), k: i < 40 ? 0 : i < 62 ? 1 : 2, q: r() * TAU }));
  const st = H * 0.46, da = face(0, st - 0.6), db = D - 3.2; ch.tick.push(t => { const cp = G.uCamPos.value, B = _bill; B.begin(); if (Math.abs(cp.z - z0) < 170) for (const o of R) { const u = (t * (o.k === 1 ? 0.75 : o.k ? 0.35 : 0.13) * o.v + o.p) % 1, f = Math.sin(u * Math.PI);
    if (!o.k) { const p = P(o.a * (2.4 + 3.4 * u), db + o.d * 1.6 - u * 3.2, 0.25 + u * 4.2 * o.v), w = 2.2 + u * 4.6; B.put(p.x, p.y, p.z, w, w * 0.85, o.q + u * 0.5, 0.96, 0.98, 1, 0.24 * f); }
    else if (o.k === 1) { const lo = o.a > 0.35, p = P(o.a * 2.2 * (0.7 + u * 0.6), (lo ? da - 1.2 : db + 0.4) + o.d * 0.7 - u * 0.9, (lo ? st - 0.3 : 0) + 2.2 * u * (1.25 - u) * o.v);  B.put(p.x, p.y, p.z, 0.8 + u, 0.8 + u, o.q, 1, 1, 1, 0.42 * f); }
    else { const p = P(o.a * (1.6 + u * 3), db + 0.4 + o.d - u * 5, 0.07), w = 1.2 + u * 1.7; B.put(p.x, p.y + 0.1, p.z, w * 1.5, w * 0.34, 0, 1, 1, 1, 0.42 * f); } } B.end(); });
  ch.fall = P(0, db - 0.6, 0);
  // —— 壁顶斜出的枫与松 ——
  const own2 = o => { ch.veg.push(o); ch.group.add(o); }, T = (kind, L) => own2(plant(kind, L.map(([a, d, q, tz]) => { const p = P(a, face(a, lip(a)) + d, lip(a) - 0.25); return { x: p.x, y: p.y, z: p.z, s: q, rot: r() * TAU, tx: 0, tz: sd * tz, bloom: 0.9 }; })));
  yield; T('maple', [[-4.6, 1.4, 1.0, 0.22], [5.4, 1.6, 1.12, 0.2], [-10, 2.4, 1.2, 0.1], [12, 2.6, 1.15, 0.1]]); yield; T('pine', [[8.4, 1.0, 0.9, 0.26], [-13.6, 1.6, 1.0, 0.12]]);  yield;
}
