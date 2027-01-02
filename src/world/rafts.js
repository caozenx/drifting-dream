import * as THREE from 'three';
import { rng, clamp, damp, smooth, TAU, noise2 } from '../core/util.js';
import { G, COMMON } from '../core/glsl.js';
import { L, sOf, way, height } from './river.js';

/**
 * 落花随水：花瓣、红叶在湾里、桥墩后聚成一小片。船从中间划开，身后再慢慢合拢。
 * 让船、合拢都在顶点里算（和荷叶用同一条船迹），这里只管在哪、多浓。
 * [沿河, 离航线（正右负左）, 花(0)叶(1), 片数, 长, 宽]
 */
const SITES = [[176, 2.4, 0, 300, 5.2, 2.4], [318, -2.8, 0, 380, 6.4, 2.8], [452, 3.2, 0, 150, 4.2, 1.8], [1441, -3.4, 1, 110, 4.0, 1.6], [1624, 2.6, 1, 200, 5.4, 2.3], [1728, -3.0, 1, 140, 4.6, 1.9]];
const PAL = [['#ffd3dc', '#fbb6c6', '#fff0f0', '#f6a3b8'], ['#c8401c', '#dd7a2a', '#a83418', '#d99a38', '#8a4a24', '#b8602a', '#c9a24a']];
let _mat;
const material = () => _mat ??= new THREE.ShaderMaterial({ uniforms: { ...G, uK: { value: 1 }, uLf: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: COMMON + /* glsl */`attribute vec4 iP; attribute vec3 iC; uniform float uK,uLf; varying vec2 vU; varying vec3 vC,vW; varying float vA,vS,vR;
    void main(){ vU=position.xz; vec3 o=(modelMatrix*vec4(iP.x,0.,iP.y,1.)).xyz; float h=iP.z*6.2831;
      /* 整片随细流慢慢转、慢慢伸缩，一片一片又各自漂 */ vec2 c0=modelMatrix[3].xz, r=o.xz-c0; float w=.10*sin(uTime*.07+c0.y)+.05*sin(uTime*.19+h); r=mat2(cos(w),sin(w),-sin(w),cos(w))*r*(1.+.05*sin(uTime*.11+h)); o.xz=c0+r+vec2(sin(uTime*.33+h*3.),cos(uTime*.27+h*5.))*.05;
      Hull H=hullAt(o.xz,.25); float h2=fract(h*5.71), h3=fract(h*9.37), l=0.; { /* 船还在十来米外，水就先慢慢把叶子往两边带；到了跟前才让到船舷外头。过后也是慢慢合拢 */
        float ah=H.age<30.?1.:0., k0=clamp((H.age-.3)/(8.+5.*h2),0.,1.), e=H.age<=0.?smoothstep(11.,-1.5,H.lz):ah*(1.-k0*k0*(3.-2.*k0)); if(abs(H.lx)<6.&&e>.001){
        float W=1.9+2.4*h2, x=H.lx+(h3-.5)*.5, n=abs(x), s=clamp(x/.3,-1.,1.), at=min(abs(H.lz)/4.,1.), hb=H.age<=0.&&abs(H.lz)<4.2?(.98*pow(max(0.,1.-pow(at,2.8)),.62)+.12+.25*h3)-abs(H.lx):0.;
        l=max((1.0+.5*h3*h3)*max(1.-n/W,0.)*e, hb); s=mix(s,H.lx<0.?-1.:1.,step(.001,hb)); float st=H.age>0.?min(H.age*.5,1.)*exp(-H.age*.22):0., tw=h*9.+H.age*(.45+.6*h2); /* 船过之后，尾流里还要懒懒打几个旋 */
        o.xz+=H.rt*(s*l+(.30*sin(tw))*st*l)+H.fw*(l*(.6*h3-.1)*e+.32*cos(tw*.9)*st*l); } }
      /* 有的半沉着，有的泡久了慢慢沉下去、又有新的落下来；被船压过的也会没进水里一会儿 */
      float h4=fract(h*23.17), cy=fract(uTime/(55.+50.*h2)+h4*7.); vR=fract(h*41.3); vS=h4<.20?.55+.3*h3:h4<.46?smoothstep(.35,.85,cy):0.; float gone=h4>=.20&&h4<.46?smoothstep(.98,.86,cy)*smoothstep(0.,.07,cy):1.; vS=max(vS,.75*smoothstep(.45,1.,l)*step(.66,h3));
      float a=fract(h*17.9)*6.2831+uTime*.05*sin(h*9.)+l*(.9+sin(h*40.)); float D=distance(o,uCamPos); vec2 p=position.xz*iP.w*(1.15+min(D,40.)*.035); p=mat2(cos(a),sin(a),-sin(a),cos(a))*p; vec3 q=vec3(o.x+p.x,.018+.006*sin(uTime*1.2+h*5.)+.012*fract(h*3.3)+.02*min(l,1.),o.z+p.y); /* 花瓣微微翘着边，贴着水看过去才有一点厚 */ q.y+=max(dot(p,normalize(o.xz-uCamPos.xz)),0.)*mix(.25,.62,vR)*(1.-vS);
      vA=uK*gone*step(fract(h*1.618),uK*1.05); vC=iC; vW=q; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
  fragmentShader: COMMON + /* glsl */`uniform float uLf; varying vec2 vU; varying vec3 vC,vW; varying float vA,vS,vR;
    void main(){ if(vA<.02) discard; vec2 p=vU; float d; if(uLf<.5){ /* 花瓣：一头圆、中间浅浅一道缺 */ float y=p.y+.5; float w=.40*pow(max(sin(min(y*1.02,1.)*2.75),0.),.62)*(.55+.5*y); d=abs(p.x)-w; d=max(d,p.y-.5+.10*exp(-p.x*p.x*90.)); }
      else if(vR>.72){ /* 混着几片别的树的长叶 */ float y=p.y+.5; d=abs(p.x+.05*sin(y*3.))-.20*pow(max(sin(y*3.1416),0.),.8); }
      else { float a=atan(p.x,p.y), r=length(p); d=r-(.27+.17*pow(abs(cos(a*2.5)),1.6)*smoothstep(3.1,2.2,abs(a))+.03*cos(a*15.)); }
      float aa=max(fwidth(d),.01)+.07*vS, m=smoothstep(aa,-aa,d); /* 没在水里的，边是化开的 */ if(m<.05) discard; float sh=shadowAt(vW,vec3(0.,1.,0.)); vec3 c=vC*(.86+.22*(p.y+.5))*(uAmbCol*1.05+uLightCol*(.18+.42*sh)+pointLights(vW,vec3(0.,1.,0.))*.9);
      c=mix(c,(c*vec3(.38,.52,.50)+vec3(.02,.05,.05)*(uAmbCol+uLightCol*.3)),vS);
      gl_FragColor=vec4(applyFog(c,vW),m*vA*mix(.94,.40,vS)*smoothstep(70.,48.,distance(vW,uCamPos))); }` });

export class Rafts {
  constructor(scene) { this.scene = scene; this.b = SITES.map(a => ({ a, k: 0, m: null })); }
  /** 一片：当中密、边上疏，拖着一条顺水的尾巴 */
  make([s, off, leaf, n, len, wid], z) {
    const r = rng(s), P = [], K = [], c = new THREE.Color(), g = new THREE.InstancedBufferGeometry(), x0 = way(z) + off, q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); g.setAttribute('position', q.attributes.position); g.setIndex(q.index);
    /* 几小簇大小疏密都不同，几缕顺着细流拖开，再零零散散飘着几片：不成圆，也不排队 */
    const cl = Array.from({ length: 4 + Math.floor(r() * 3) }, () => { const R = 0.25 + 1.0 * r() * r(); return { x: r.range(-1, 1) * wid, y: r.range(-1, 1) * len, rx: R * r.range(0.6, 1.3), ry: R * r.range(0.8, 2.2), w: 0.25 + r() }; }), st = Array.from({ length: 3 }, () => ({ x: r.range(-1, 1) * wid, y: r.range(-0.7, 0.9) * len, l: r.range(1.5, 4.5), p: r() * 9, b: r.range(-0.35, 0.35) })), sw = cl.reduce((a, q) => a + q.w, 0);
    for (let i = 0, t = 0; i < n && t < n * 5; t++) { const u = r(); let x, y; if (u < 0.52) { let k = r() * sw, q = cl[0]; for (const o of cl) if ((k -= o.w) < 0) { q = o; break; } const a = r() * TAU, d = Math.sqrt(-Math.log(1 - r() * 0.95)) * 0.75; x = q.x + Math.cos(a) * d * q.rx; y = q.y + Math.sin(a) * d * q.ry; } else if (u < 0.74) { const q = st[Math.floor(r() * 3)], f = r(); x = q.x + q.b * q.l * f + 0.35 * Math.sin(q.p + f * 4) + (r() - r()) * 0.22; y = q.y + q.l * (f - 0.5); } else { x = (r() + r() - 1) * wid * 2.1; y = (r() + r() - 1) * len * 1.9; }
      if (noise2(x * 1.1 + s, y * 0.8) < 0.3 || height(x0 + x, z + y) > -0.25) continue; i++; P.push(x, y, r(), (leaf ? 0.15 : 0.085) * (r() < 0.12 ? r.range(1.25, 1.6) : r.range(0.55, 1.2))); c.set(r.pick(PAL[leaf])).multiplyScalar(r.range(0.78, 1.1)); K.push(c.r, c.g, c.b); }
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(K), 3)); g.instanceCount = P.length / 4; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), len * 2.2 + 4);
    const M = material().clone(); for (const k in G) M.uniforms[k] = G[k]; M.uniforms.uLf = { value: leaf }; M.uniforms.uK = { value: 0 }; const m = new THREE.Mesh(g, M); m.position.set(x0, 0, z); m.layers.set(3); m.renderOrder = 3; this.scene.add(m); return m;
  }
  /** 一片样品，给开场时备着色程序用 */
  sample() { const a = SITES[0], m = this.make(a, -a[0]); this.scene.remove(m); return m; }
  update(dt, b, c) {
    const s = sOf(b.z), cold = 1 - smooth(0.25, 0.5, c.snow); for (const o of this.b) { const d = ((o.a[0] - s + L / 2) % L + L) % L - L / 2, on = d > -24 && d < 84, to = on ? cold * (o.a[2] ? smooth(0.1, 0.4, c.leaf) : smooth(0.15, 0.5, c.petal)) * (1 - 0.5 * clamp(c.rain)) : 0;
      if (!on) { if (o.m) { this.scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); o.m = null; } continue; }
      if (!o.m) { if (to < 0.05) continue; o.m = this.make(o.a, b.z - d); o.k = d > 40 || d < 40 && o.k === 0 ? to : o.k; } o.k = damp(o.k, to, 0.35, dt); o.m.material.uniforms.uK.value = o.k; o.m.visible = o.k > 0.02; }
  }
}
