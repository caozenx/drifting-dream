import * as THREE from 'three';
import { G, solidMaterial, variant } from '../core/glsl.js';
import { blobs, field, merge } from '../core/blob.js';
import { GeoBuilder } from '../core/util.js';

/**
 * 会动的走兽飞禽：整只是一张没有接缝的皮，每个顶点跟着最近的两块骨头走，关节处自然地软软弯过去。
 * 一只只画一次，不论有多少关节。
 */
export const NB = 18;
G.uBone = { value: Array.from({ length: NB }, () => new THREE.Matrix4()) };
let _mat; export const rigMat = () => _mat ??= variant(variant(solidMaterial(), 'DR'), 'RIG');

/** parts: [[骨, 泥团]…]；bits: [[骨, b => …]…] 眼、角、喙、爪这些硬的小件；crisp：不跟旁边软软混在一起的骨（下颌）；wide：彼此过渡得格外长的骨（下喙与喉囊） */
export function* skin(parts, cell, color, bits = [], { soft = 1.5, crisp = [], wide = [], ...opt } = {}) {
  const body = yield* blobs(parts.map(p => p[1]), cell, color, { snow: 4, stroke: 0.1, ...opt }), by = new Map(); for (const [i, e] of parts) by.has(i) ? by.get(i).push(e) : by.set(i, [e]);
  const P = body.attributes.position, L = [...by], W = []; for (let v = 0; v < P.count; v++) { const x = P.getX(v), y = P.getY(v), z = P.getZ(v); let a = 1e9, b = 1e9, ia = 0, ib = 0; for (const [i, e] of L) { const d = field(e, x, y, z); if (d < a) { b = a; ib = ia; a = d; ia = i; } else if (d < b) { b = d; ib = i; } } W.push(ia, ib, 1 / (1 + Math.exp((a - b) / (cell * (wide.includes(ia) && wide.includes(ib) ? 2.4 : crisp.includes(ia) || crisp.includes(ib) ? 0.4 : soft))))); if (v % 900 === 899) yield; }
  const list = [body]; for (const [i, f, m] of bits) { const b = new GeoBuilder(); f(b); const g = b.build(); if (m) g.applyMatrix4(m); list.push(g); for (let v = 0; v < g.attributes.position.count; v++) W.push(i, i, 1); } yield;
  const g = merge(list); g.setAttribute('aB', new THREE.Float32BufferAttribute(W, 3)); g.boundingSphere.radius *= 1.5; return g;
}

const Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S = new THREE.Vector3(), M = new THREE.Matrix4();
/** 一副骨架。J: [[x,y,z, 父骨]…]，父骨排在前头。r 转、o 挪、k 缩放，改完 solve() */
export class Rig {
  constructor(geo, J) {
    this.J = J; this.r = J.map(() => [0, 0, 0]); this.o = J.map(() => [0, 0, 0]); this.k = J.map(() => [1, 1, 1]); this.B = Array.from({ length: NB }, () => new THREE.Matrix4());
    const m = this.mesh = new THREE.Mesh(geo, rigMat()); m.rotation.order = 'YXZ'; m.visible = false;
  }
  /** 画它之前把这副骨头递给着色器（要在 fadeIn 之后接上） */
  wire() { const m = this.mesh, f0 = m.onBeforeRender, B = this.B; m.onBeforeRender = (r, s, c, g, mt) => { f0?.call(m, r, s, c, g, mt); if (mt.uniforms?.uBone) { mt.uniforms.uBone.value = B; G.uNear.value = this.near || 1; mt.uniformsNeedUpdate = true; } }; const f1 = m.onAfterRender; m.onAfterRender = (r, s, c, g, mt) => { f1?.call(m, r, s, c, g, mt); if (G.uNear.value !== 1) { G.uNear.value = 1; mt.uniformsNeedUpdate = true; } }; return this; }
  solve() { const { J, r, o, k, B } = this; for (let i = 0; i < J.length; i++) { const [x, y, z, p] = J[i], m = B[i]; m.compose(V.set(x + o[i][0], y + o[i][1], z + o[i][2]), Q.setFromEuler(E.set(r[i][0], r[i][1], r[i][2])), S.set(k[i][0], k[i][1], k[i][2])); M.makeTranslation(-x, -y, -z); m.multiply(M); if (p >= 0) m.premultiply(B[p]); } }
}
/** 一条腿在一步里的样子：f 0–1 是相位；着地时匀匀往后蹬，离地时收起来往前送 → [摆, 收] */
export const step = (f, A, duty = 0.62) => { f -= Math.floor(f); if (f < duty) return [A * (1 - 2 * f / duty), 0]; const k = (f - duty) / (1 - duty), e = k * k * (3 - 2 * k); return [A * (2 * e - 1), Math.sin(k * Math.PI)]; };
