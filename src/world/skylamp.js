import * as THREE from 'three';
import { GeoBuilder, V3, C, TAU, mat, prim, stick, clamp, lerp, smooth, noise2 } from '../core/util.js';
import { solidMaterial } from '../core/glsl.js';
import { Lamps } from './life.js';

/* 四种孔明灯。r：由口到顶的轮廓（半径、高）；n：横截面有多方；hot / top：近火处与顶上的纸色；t：四面各用哪一格字画，-1 是素面；w：多常见 */
const KINDS = [
  { r: [[0.33, -0.66], [0.37, -0.42], [0.43, -0.05], [0.465, 0.3], [0.44, 0.52], [0.3, 0.64], [0.001, 0.67]], n: 3.4, hot: [0.98, 0.8, 0.52], top: [0.74, 0.68, 0.57], t: [0, 3, 1, 2], w: 0.36, c: [1, 0.72, 0.42] }, // 素宣，四面题字
  { r: [[0.37, -0.5], [0.45, -0.28], [0.52, 0.02], [0.54, 0.26], [0.47, 0.44], [0.3, 0.54], [0.001, 0.56]], n: 2.5, hot: [1.25, 0.72, 0.24], top: [0.72, 0.3, 0.085], t: [-1, -1, -1, -1], w: 0.32, c: [1, 0.5, 0.18] }, // 暖黄皮纸，没有字
  { r: [[0.3, -0.72], [0.335, -0.45], [0.36, -0.05], [0.37, 0.35], [0.35, 0.58], [0.22, 0.69], [0.001, 0.71]], n: 2.1, hot: [1.1, 0.86, 0.5], top: [0.66, 0.58, 0.43], t: [4, -1, 5, -1], w: 0.18, c: [1, 0.68, 0.36] }, // 瘦长的，画墨竹、寒梅
  { r: [[0.27, -0.56], [0.36, -0.32], [0.47, 0.02], [0.55, 0.32], [0.53, 0.5], [0.34, 0.61], [0.001, 0.63]], n: 4.2, hot: [1.2, 0.5, 0.24], top: [0.56, 0.13, 0.085], t: [6, -1, 7, -1], w: 0.14, c: [1, 0.4, 0.2] }, // 淡朱红，上阔下窄
];
const CW = 256, CH = 384; // 一格字画
function lampGeo(K) {
  const b = new GeoBuilder(), SU = 48, SV = 18, L = new THREE.SplineCurve(K.r.map(([x, y]) => new THREE.Vector2(x, y))).getSpacedPoints(SV), y0 = K.r[0][1], y1 = K.r.at(-1)[1], pos = [], col = [], uv = [], idx = [];
  for (let j = 0; j <= SV; j++) for (let i = 0; i <= SU; i++) {
    const a = i / SU * TAU, c = Math.cos(a), s = Math.sin(a), y = L[j].y, v = (y - y0) / (y1 - y0), sq = lerp(2, K.n, smooth(0.02, 0.3, v)), R = Math.max(0.001, L[j].x) / Math.pow(Math.pow(Math.abs(c), sq) + Math.pow(Math.abs(s), sq), 1 / sq);
    /* 纸是软的：热气鼓着，近顶处有褶，四道拼缝略略收进去 */ const e = Math.abs(Math.cos(a * 2)), seam = Math.pow(1 - e, 10), cr = (noise2(c * 3.1 + 7, s * 3.1 + y * 4.3) - 0.5) * 0.05 * (0.4 + smooth(0.45, 0.95, v)) - 0.014 * seam, r = R * (1 + cr * smooth(0, 0.12, v));
    pos.push(c * r, y + (noise2(c * 2.3 + 3, s * 2.3) - 0.5) * 0.05 * smooth(0.6, 1, v), s * r);
    const h = Math.exp(-Math.pow((v - 0.1) / 0.4, 2)), f = (1 + (noise2(a * 5 + 1, y * 7) - 0.5) * 0.13) * (1 - 0.24 * seam) * (1 - 0.3 * smooth(0.05, 0, v)); for (let k = 0; k < 3; k++) col.push(lerp(K.top[k], K.hot[k], h) * f);
    uv.push(0, 0);
  }
  /* 每面自己一套贴图坐标，缝两边不共用顶点 */
  const P2 = [], C2 = [], U2 = [], q = SU / 4; for (let p = 0; p < 4; p++) { const t = K.t[p], n0 = P2.length / 3; for (let j = 0; j <= SV; j++) for (let i = 0; i <= q; i++) { const k = (j * (SU + 1) + ((p * q + i + q / 2) % SU)) * 3; for (let m = 0; m < 3; m++) { P2.push(pos[k + m]); C2.push(col[k + m]); } const v = (pos[k + 1] - y0) / (y1 - y0); if (t < 0) U2.push(0, 0); else U2.push((t % 4 + 1 - clamp(i / q, 0.01, 0.99)) / 4, ((t >> 2) + clamp(1.02 - v * 1.06, 0.01, 0.99)) / 2); } for (let j = 0; j < SV; j++) for (let i = 0; i < q; i++) { const a = n0 + j * (q + 1) + i, d = a + q + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2)); g.setIndex(idx); g.computeVertexNormals(); { const N = g.attributes.normal; for (let i = 0; i < N.count; i++) { const x = P2[i * 3], z = P2[i * 3 + 2]; if (N.getX(i) * x + N.getZ(i) * z < 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); } }
  const c0 = b.c.length, n0 = c0 / 3; b.add(g, mat(), C('#fff'), { emis: 1, stroke: 0, snow: 2 }); const m0 = b.c.length / 3 - n0, at = g.index && m0 !== P2.length / 3 ? i => idx[i] : i => i; for (let i = 0; i < m0; i++) { const s = at(i); for (let k = 0; k < 3; k++) b.c[c0 + i * 3 + k] = C2[s * 3 + k]; b.uv[(n0 + i) * 2] = U2[s * 2]; b.uv[(n0 + i) * 2 + 1] = U2[s * 2 + 1]; }
  const r0 = K.r[0][0], bam = { emis: 0.42, stroke: 0.1, snow: 2 }; b.add(new THREE.TorusGeometry(r0, 0.013, 5, 30), mat(0, y0, 0, Math.PI / 2), C('#7a5426'), bam); // 竹圈
  for (const a of [0.3, 0.3 + Math.PI / 2]) stick(b, V3(Math.cos(a) * r0, y0, Math.sin(a) * r0), V3(-Math.cos(a) * r0, y0, -Math.sin(a) * r0), 0.007, 0.007, C('#6a4820'), { n: 4, ...bam }); // 竹篾十字
  b.add(prim.cyl(8), mat(0, y0 + 0.025, 0, 0, 0, 0, 0.06, 0.045, 0.06), C('#a8743a'), { emis: 0.6, stroke: 0, snow: 2 }); b.add(prim.sphere(8, 8), mat(0, y0 + 0.14, 0, 0, 0, 0, 0.05, 0.115, 0.05), new THREE.Color(1.5, 1.05, 0.5), { emis: 1.9, stroke: 0, snow: 2 }); // 松脂团与火苗
  return b.build();
}

/** 字与画，都画在一张图上：红通道是墨，绿通道是朱砂 */
let _m; const paperMat = () => _m ??= (() => {
  const cv = document.createElement('canvas'); cv.width = CW * 4; cv.height = CH * 2; const x = cv.getContext('2d'), tx = new THREE.CanvasTexture(cv); tx.generateMipmaps = true; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.anisotropy = 8; tx.flipY = false;
  let sd = 11; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647, INK = '#f00', RED = '#0f0', cell = (i, f) => { x.save(); x.beginPath(); x.rect(i % 4 * CW, (i >> 2) * CH, CW, CH); x.clip(); x.translate(i % 4 * CW, (i >> 2) * CH); f(); x.restore(); };
  const write = (w, X, Y, z, al = 0.9) => { let y = Y; for (const c of w) { const q = z * (0.88 + R() * 0.26); x.save(); x.translate(X + (R() - 0.5) * z * 0.14, y + q * 0.45); x.rotate((R() - 0.5) * 0.16); x.transform(1, 0, -0.1, 1.08, 0, 0); x.globalAlpha = al * (0.82 + R() * 0.18); x.fillStyle = INK; x.font = `${q}px "Zhi Mang Xing"`; x.fillText(c, 0, 0); x.restore(); y += q * 0.9; } }, seal = (X, Y, s) => { x.globalAlpha = 0.85; x.fillStyle = RED; x.beginPath(); x.roundRect(X - s / 2, Y - s / 2, s, s, s * 0.14); x.fill(); x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 0.8; x.font = `${s * 0.78}px "Zhi Mang Xing"`; x.fillText('梦', X, Y + 1); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; };
  const draw = () => {
    x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineCap = 'round';
    cell(0, () => { write('清梦', 128, 82, 124); seal(196, 306, 26); }); cell(1, () => { write('星河', 128, 78, 128); }); cell(2, () => { write('平安', 126, 82, 126); seal(62, 300, 24); }); cell(3, () => { write('满船清梦', 150, 52, 78); write('游春江', 74, 150, 34, 0.62); });
    cell(4, () => { /* 墨竹：两竿，节间留白，叶子三五成簇往下垂 */ x.strokeStyle = x.fillStyle = INK; for (const [X, w, al, ln] of [[96, 9, 0.8, -12], [150, 5, 0.42, 16]]) { for (let i = 0; i < 6; i++) { const y = 372 - i * 58; x.globalAlpha = al * (0.8 + R() * 0.2); x.lineWidth = w; x.beginPath(); x.moveTo(X + ln * i / 6, y); x.lineTo(X + ln * (i + 0.9) / 6, y - 51); x.stroke(); } } const leaf = (X, Y, a, l, al) => { x.save(); x.translate(X, Y); x.rotate(a); x.globalAlpha = al; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.35, -l * 0.13, l, 0); x.quadraticCurveTo(l * 0.35, l * 0.12, 0, 0); x.fill(); x.restore(); }; for (const [X, Y, d, n, al] of [[92, 92, 1, 5, 0.9], [88, 150, -1, 4, 0.75], [160, 120, 1, 4, 0.5], [94, 236, 1, 4, 0.82], [158, 232, -1, 3, 0.42]]) for (let i = 0; i < n; i++) leaf(X, Y, d > 0 ? 0.15 + i * 0.34 + R() * 0.2 : Math.PI - 0.15 - i * 0.34 - R() * 0.2, 58 + R() * 30, al * (0.75 + R() * 0.25)); seal(204, 330, 22); });
    cell(5, () => { /* 寒梅：一枝斜出，朱砂点瓣 */ x.strokeStyle = INK; const ln = (p, w, al) => { x.globalAlpha = al; for (let i = 1; i < p.length; i++) { x.lineWidth = w * (1 - 0.72 * i / p.length); x.beginPath(); x.moveTo(...p[i - 1]); x.lineTo(...p[i]); x.stroke(); } }; ln([[30, 362], [62, 300], [84, 262], [124, 214], [138, 160], [180, 112], [196, 62]], 15, 0.86); ln([[84, 262], [66, 206], [74, 160], [56, 118]], 7, 0.75); ln([[124, 214], [176, 202], [212, 172]], 6, 0.72); ln([[138, 160], [122, 112], [132, 78]], 5, 0.66); for (const [X, Y, r] of [[196, 62, 13], [176, 112, 15], [134, 80, 12], [214, 170, 14], [170, 204, 11], [56, 118, 13], [76, 164, 11], [108, 232, 12], [146, 150, 10]]) { for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + X; x.globalAlpha = 0.55 + R() * 0.35; x.fillStyle = RED; x.beginPath(); x.arc(X + Math.cos(a) * r * 0.62, Y + Math.sin(a) * r * 0.62, r * 0.5, 0, TAU); x.fill(); } x.globalAlpha = 0.8; x.fillStyle = INK; x.beginPath(); x.arc(X, Y, 2.2, 0, TAU); x.fill(); } });
    cell(6, () => { write('愿', 128, 96, 178); }); cell(7, () => { write('长明', 128, 84, 124); }); tx.needsUpdate = true;
  }; document.fonts.load('80px "Zhi Mang Xing"', '平安长明愿满船清梦').then(draw, () => {});
  const s = solidMaterial(), m = s.clone(); m.uniforms = { ...s.uniforms, tInk: { value: tx } }; const rep = (a, b) => { if (!m.fragmentShader.includes(a)) throw Error('灯纸着色器对不上'); m.fragmentShader = m.fragmentShader.replace(a, b); };
  rep('centroid varying vec3 vW,vN,vC,vL,vLN;', 'uniform sampler2D tInk; centroid varying vec3 vW,vN,vC,vL,vLN;');
  rep('vec3 bc=vC;', 'vec3 bc=vC; if(vUv.x>.001){ vec2 k=texture2D(tInk,vUv).rg; bc=mix(bc,bc*vec3(.95,.16,.1),k.g*.85); bc*=1.-.93*k.r; float fb=vn(vec2(vUv.x*210.,vUv.y*60.))*.6+vn(vUv*vec2(70.,260.))*.4; bc*=.94+.12*fb; }');
  rep('vec3 e=vC*em*g*fl;', 'vec3 e=bc*em*g*fl;'); m.userData.shared = true; return m; })();

/** 天上的灯：同时只有几盏，样式错开 */
export class SkyLanterns {
  constructor(scene, max = 16) { this.K = KINDS.map(K => { const l = new Lamps(max, lampGeo(K)); l.mesh.material = paperMat(); l.mesh.visible = false; scene.add(l.mesh); return l; }); this.last = -1; }
  /** 挑一种，不和上一盏重样 */
  pick() { let k; do { let u = Math.random(); k = KINDS.findIndex(q => (u -= q.w) < 0); if (k < 0) k = 0; } while (k === this.last); return this.last = k; }
  set(list, t) { for (let k = 0; k < this.K.length; k++) { const A = list.filter(l => l.k === k).map(l => ({ x: l.x, y: l.y, z: l.z, s: l.s * l.o, ry: l.ph + t * 0.06 * l.d, rx: l.rx, rz: l.rz, g: l.g * (0.95 + 0.05 * Math.sin(t * 2.3 + l.ph * 3)) })), q = this.K[k]; q.mesh.visible = A.length > 0; if (A.length) q.set(A); } }
  /** 光晕：远处是一点暖光，近了就收淡，好看清纸上的字 */
  halo(g, list, cam) { for (const l of list) if (l.g > 0) { const c = KINDS[l.k].c, D = Math.hypot(l.x - cam.x, l.y - cam.y, l.z - cam.z), n = smooth(14, 60, D), z = l.s * l.o; g.put(l.x, l.y - 0.25 * z, l.z, 3.2 * z, 3.2 * z, 0, c[0], c[1], c[2], lerp(0.1, 0.3, n) * l.g); } }
}

