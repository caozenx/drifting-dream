import * as THREE from 'three';
import { G, COMMON, solidMaterial, FADE, variant } from '../core/glsl.js';
import { rng, V3, C, TAU, clamp, damp, lerp, smooth, mat } from '../core/util.js';
import { tex } from './textures.js';

const billVert = /* glsl */`
attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iMisc; varying vec2 vUv; varying vec4 vCol; varying vec3 vW; varying vec4 vM;`;

/** 通用实例化公告板（光点、雾、字） */
export class Billboards {
  constructor(max, { frag, additive = true, uniforms = {}, map, order = 5, fog = false }) {
    const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.P = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.Cc = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.Mm = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    for (const a of [this.P, this.Cc, this.Mm]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iPos', this.P); g.setAttribute('iCol', this.Cc); g.setAttribute('iMisc', this.Mm); g.instanceCount = 0; this.g = g; this.max = max;
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...G, uMap: { value: map }, ...uniforms }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
      vertexShader: COMMON + billVert + /* glsl */`
      void main(){ vUv=uv; vCol=iCol; vM=iMisc; float c=cos(iMisc.z),s=sin(iMisc.z); vec2 p=position.xy*iMisc.xy; p=vec2(c*p.x-s*p.y,s*p.x+c*p.y);
        vec4 mv=viewMatrix*vec4(iPos,1.); mv.xy+=p; vW=iPos; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: COMMON + `uniform sampler2D uMap; varying vec2 vUv; varying vec4 vCol; varying vec3 vW; varying vec4 vM; void main(){ if(uClip>.5&&vW.y<-.06) discard; ${frag} }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.layers.set(1);
  }
  begin() { this.n = 0; }
  put(x, y, z, w, h, rot, r, gg, b, a, extra = 0) { const i = this.n; if (i >= this.max || a <= 0.002) return; this.P.setXYZ(i, x, y, z); this.Cc.setXYZW(i, r, gg, b, a); this.Mm.setXYZW(i, w, h, rot, extra); this.n++; }
  end() { this.g.instanceCount = this.n; this.P.needsUpdate = this.Cc.needsUpdate = this.Mm.needsUpdate = true; }
}

/** 光点层：所有发光小物共用 */
export const makeGlow = (max = 500) => new Billboards(max, { map: tex.glow(), frag: `float a=texture2D(uMap,vUv).a; gl_FragColor=vec4(vCol.rgb*a*vCol.a,1.);` });

/** 雾带 */
export class Mist {
  constructor(spots, color = '#ffffff', alpha = 0.5) { this.b = new Billboards(spots.length, { map: tex.mist(), additive: false, order: 3, frag: `float a=texture2D(uMap,vUv).a; float d=distance(vW,uCamPos); a*=smoothstep(12.,70.,d)*vCol.a; vec3 c=mix(vCol.rgb*(uAmbCol+uLightCol*.4),skyBase(normalize(vec3((vW-uCamPos).x,8.,(vW-uCamPos).z))),.75); gl_FragColor=vec4(c,a);` }); this.spots = spots; this.c = C(color); this.alpha = alpha; this.mesh = this.b.mesh; }
  update(t) { this.b.begin(); this.spots.forEach((s, i) => { const x = s.x + Math.sin(t * 0.03 + i * 2.1) * 14; this.b.put(x, s.y + Math.sin(t * 0.07 + i) * 1.2, s.z, s.w, s.h, 0, this.c.r, this.c.g, this.c.b, this.alpha * (s.a ?? 1) * (0.75 + 0.25 * Math.sin(t * 0.11 + i * 1.7))); }); this.b.end(); }
}

/** GPU 粒子：花瓣/落叶/雪/萤火/逆雪 —— 围绕相机无限循环 */
export class Drift {
  constructor(kind, count, o = {}) {
    const g = new THREE.InstancedBufferGeometry(); const q = kind === 'fall' ? new THREE.PlaneGeometry(1, 1, 2, 3) : new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const s = new Float32Array(count * 4), r = rng(o.seed || 7); for (let i = 0; i < count * 4; i++) s[i] = r(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = count;
    const K = { fall: 0, snow: 2, fly: 3, dust: 4 }[kind];
    this.u = { ...G, uBox: { value: V3(...(o.box || [70, 26, 70])) }, uAmt: { value: o.amt ?? 1 }, uFall: { value: o.fall ?? 0.6 }, uC1: { value: C(o.c1 || '#ffffff') }, uC2: { value: C(o.c2 || o.c1 || '#ffffff') }, uSize: { value: o.size || 0.14 }, uT: { value: 0 }, uGo: { value: new THREE.Vector2(0, 0) }, uCen: { value: V3() }, uBig: { value: 0.4 }, uPxH: { value: 450 }, uForm: { value: new THREE.Vector4(1, 1, 0, 0) }, uWay: { value: new THREE.Vector4(1, 1, 1, 0) }, uC3: { value: C('#6f9a48') } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: K >= 3 ? THREE.AdditiveBlending : THREE.NormalBlending, defines: { K }, vertexShader: COMMON + /* glsl */`
      attribute vec4 aS; uniform vec3 uBox,uCen; uniform float uSize,uT,uAmt,uFall; uniform vec2 uGo; uniform vec4 uForm,uWay; uniform float uBig,uPxH; varying vec2 vUv; varying float vA,vR; varying vec3 vW,vN;
      void main(){ vUv=uv; vR=aS.w; float t=uT; vec3 b=uBox;
        vec3 p=aS.xyz*b; p.y-=t*uFall*(.6+.8*aS.w); p.xz+=uGo*(.6+.8*aS.z);
        #if K==0
        /* 叶子像秋千一样荡着落：荡到两头时停一停、身子翘起来，荡过中间时低头往下滑；也有一些一路翻着跟头 */
        float ph=t*1.5*uWay.y*(.75+.5*aS.y)+aS.w*40., ya=aS.x*6.28+t*.5*uWay.z*(aS.y-.5), amp=uWay.x*(.45+.75*aS.x), tum=step(uWay.w>.5?.45:.74,aS.x); vec3 H=vec3(cos(ya),0.,sin(ya)), S0=vec3(-H.z,0.,H.x);
        p+=H*sin(ph)*amp*(1.-.7*tum); p.y-=sin(2.*ph)*.2*amp*(1.-tum);
        #else
        p.x+=sin(t*.7+aS.w*30.)*.9; p.z+=cos(t*.6+aS.x*30.)*.9;
        #if K==2
        { float q=fract(aS.w*13.7); p.xz+=vec2(cos(t*1.7+aS.y*40.),sin(t*1.7+aS.y*40.))*.22*q*q; }
        #endif
        #endif
        #if K==3
        p=aS.xyz*b; p.xz+=uGo*.3; p+=vec3(sin(t*.5+aS.w*40.)*2.,sin(t*.8+aS.x*30.)*.7,cos(t*.43+aS.y*40.)*2.);
        #endif
        vec3 c=uCen; p.xz=mod(p.xz-c.xz+b.xz*.5,b.xz)-b.xz*.5+c.xz; p.y=mod(p.y,b.y);
        vW=p; float on=smoothstep(0.,.1,uAmt-aS.z); float ed=length((p.xz-c.xz)/b.xz*2.); vA=on*smoothstep(1.,.75,ed)*smoothstep(b.y,b.y*.85,p.y)*smoothstep(0.,.25,p.y);
        #if K==0
        float be=cos(ph)*.75*(1.-tum)+.12, gr=aS.y*6.28, ro=tum>.5?t*(3.2+3.*aS.y)*uWay.z+aS.w*50.:sin(ph*.5+aS.x*9.)*.5;
        vec3 F=H*cos(be)-vec3(0.,sin(be),0.), N0=normalize(cross(S0,F)), Y=F*cos(gr)+S0*sin(gr), X=cross(Y,N0); X=X*cos(ro)+N0*sin(ro); vec3 N=normalize(cross(X,Y));
        bool gn=aS.y<uForm.w; vec2 fm=gn?vec2(.34,1.5):uForm.xy; vR=gn?2.:aS.w; float sz=uSize*(.62+.76*fract(aS.w*7.3)), cu=uForm.z>2.5&&uForm.z<3.5?0.:.10+.34*aS.x, x=position.x*2., y=position.y*2.;
        /* 叶身不是平的：沿叶脉微微对折，叶尖往下卷 */ vec3 w=p+(X*position.x*fm.x+Y*position.y*fm.y)*sz+N*sz*(cu*.42*abs(x)*fm.x-cu*.55*y*y*fm.y); vN=normalize(N-X*sign(x)*cu*.9*step(.01,abs(x))+Y*y*cu*1.2); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
        #elif K==2
        /* 雪分三样：细冰粒、六枝的晶花、几朵粘在一起的鹅毛；越大的越少，落得也越摇 */
        vN=vec3(0.,1.,0.); float q=fract(aS.w*13.7), big=pow(q,mix(9.,2.6,uBig)), sz=uSize*mix(.5,.95,q)*(1.+mix(.6,2.9,uBig)*big); vec4 mv=viewMatrix*vec4(p,1.); float px=sz*projectionMatrix[1][1]*uPxH/max(.5,-mv.z);
        /* 远处的不小于一个多像素，淡一点就好，免得一闪一闪 */ float k=max(1.,1.5/max(px,.01)); vA/=mix(k,k*k,.35); sz*=k; vR=px<15.?0.:big>.3?2.+aS.y*.9:1.;
        float an=aS.x*6.28+t*(aS.y-.5)*1.6, ti=px<4.?1.:.62+.38*abs(cos(t*(.5+aS.y)+aS.x*20.)); vec2 e=position.xy*vec2(1.,ti); mv.xy+=vec2(e.x*cos(an)-e.y*sin(an),e.x*sin(an)+e.y*cos(an))*sz*(vR>.5?1.25:1.); gl_Position=projectionMatrix*mv;
        #else
        vN=vec3(0.,1.,0.); vec4 mv=viewMatrix*vec4(p,1.); float sz=uSize*(.6+.8*aS.w), px=sz*projectionMatrix[1][1]*uPxH/max(.5,-mv.z), k=max(1.,2.4/max(px,.01)); sz*=k; vA/=k*k; /* 远处的光点不小于两个多像素，亮度摊开，不会忽隐忽现地闪 */ mv.xy+=position.xy*sz; gl_Position=projectionMatrix*mv;
        #if K==3
        vA*=mix(pow(.5+.5*sin(t*(1.+aS.w)+aS.x*60.),3.),uBeat*1.15,uSync);
        #endif
        #endif
        vA*=smoothstep(1.2,5.,distance(p,uCamPos)); }`,
      fragmentShader: COMMON + /* glsl */`
      varying vec2 vUv; varying float vA,vR; varying vec3 vW,vN; uniform vec3 uC1,uC2,uC3; uniform vec4 uForm;
      void main(){ if(vA<.01||(uClip>.5&&vW.y<0.)) discard; vec2 p=vUv*2.-1.; vec3 c=mix(uC1,uC2,vR);
        #if K==0
        float k=uForm.z,a=1.,g=0.; if(vR>1.5){ k=1.; c=uC3; }
        if(k<.5){ /* 花瓣：下窄上圆，瓣尖一个小缺口，根上深一点 */ float y=p.y*.5+.5,wd=.92*pow(max(y,0.),.62)*sqrt(max(0.,1.-pow(y,5.))); float cut=.13*smoothstep(.3,0.,abs(p.x)); if(abs(p.x)>wd||y>1.-cut) discard; c=mix(c*vec3(.96,.72,.78),c,smoothstep(0.,.55,y)); g=.14; }
        else if(k<1.5){ /* 长叶：叶柄细细一截，中下部最宽，往尖上收得长；一道主脉，两侧斜着细脉，边上先枯 */ float y=p.y*.5+.5,v=max(0.,(y-.1)/.9),wd=y<.1?.07:1.62*pow(v,.62)*pow(1.-v,1.05)*(1.+.05*sin(v*9.+vR*20.)); float ax=abs(p.x); if(ax>wd) discard; float e=ax/max(wd,.01); c*=1.-.24*smoothstep(.13,0.,ax)-.07*smoothstep(.35,.5,abs(fract(y*9.-ax*1.4)-.5)); c=mix(c,c*vec3(.72,.56,.42),smoothstep(.72,1.,e+.3*smoothstep(.75,1.,y))*.75*fract(vR*5.)); g=.08; }
        else if(k<2.5){ /* 枫叶：五裂，中间最长，裂片两边略鼓、尖上收紧，边有细齿；每片一道脉，带弯柄 */ vec2 q=vec2(p.x,p.y+.2); float r=length(q),an=atan(q.x,q.y),n=clamp(floor(an/.8+.5),-2.,2.),da=abs(an-n*.8),L=abs(n)>1.5?.56:abs(n)>.5?.88:1.1; float tr=max(0.,1.-da/.4), e=.3+(L-.3)*tr*(.35+.65*tr); e+=.05*(abs(fract(da*11.+r*3.)-.5)-.25)*smoothstep(.3,.5,r); bool st=abs(p.x-.1*(p.y+.2)*(p.y+.2))<.03&&p.y<-.18; if((r>e||abs(an)>2.05&&r>.16)&&!st) discard; c*=.9+.2*smoothstep(.1,.8,r)-.2*smoothstep(.035,.0,da*r); c=mix(c,c*vec3(1.2,.95,.5),.35*fract(vR*9.)*smoothstep(.5,.1,r)); }
        else if(k<3.5){ /* 芦花：一小团绒 */ float r=length(p),an=atan(p.y,p.x); a=smoothstep(1.,.1,r)*(.55+.45*abs(sin(an*5.+vR*20.))); a*=.8; g=.1; }
        else { /* 荷瓣：舟形，宽而凹，瓣尖粉、瓣根白 */ float y=p.y*.5+.5,wd=1.9*pow(y,.6)*pow(max(0.,1.-y),.5); if(abs(p.x)>wd*.62) discard; c=mix(vec3(1.,.95,.9),c,smoothstep(.15,.95,y))*(.86+.2*abs(p.x)); g=.14; }
        c=c*(uAmbCol+uLightCol*(.5+.5*abs(dot(vN,uLightDir))))+c*pointLights(vW,vN)*1.2+c*g; gl_FragColor=vec4(applyFog(c,vW),vA*a);
        #elif K==2
        float r=length(p); if(r>1.) discard; float a=smoothstep(1.,.35,r);
        if(vR>1.5){ /* 鹅毛：许多小晶花松松粘成一团，中间实、边上散，每团不一样 */ float h=fract(vR)*40., an=atan(p.y,p.x), e=.62+.16*sin(an*2.+h)+.11*sin(an*5.-h*1.7)+.07*sin(an*11.+h*3.); a=smoothstep(e,e*.25,r)*(.62+.38*sin(p.x*13.+h)*sin(p.y*12.-h)); a=min(a*1.1,1.); }
        else if(vR>.5){ /* 六枝晶花：只隐约看得出枝子 */ vec2 h=abs(p); if(h.y>h.x*.577){ h=vec2(h.x*.5+h.y*.866,abs(h.x*.866-h.y*.5)); } float br=abs(h.y-(h.x-.45)*1.1); a=max(smoothstep(.2,.02,h.y),.7*smoothstep(.2,.02,br)*step(.42,h.x))*smoothstep(1.,.5,r)*.6+smoothstep(.75,0.,r)*.5; }
        gl_FragColor=vec4(c,a*vA);
        #else
        float d=max(0.,1.-length(p)); d=d*d*d; gl_FragColor=vec4(c*d*vA*3.,1.);
        #endif
      }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.layers.set(1); this.time = 50; this.speed = 1; this.n = count; this.fl = Math.hypot(...(o.flow || [0.5, 0.2]));
  }
  update(dt, cen) { this.time += dt * this.speed; { const A = G.uAir.value, k = this.fl * dt * this.speed * (0.45 + 2.6 * G.uAirK.value); this.u.uGo.value.x += A.x * k; this.u.uGo.value.y += A.y * k; } this.u.uT.value = this.time; this.u.uCen.value.copy(cen); }
}

/** 蜻蜓、蝴蝶这样极小的：几片就够 */
function flat(color, tip) {
    const pos = [], col = [], w = [], idx = []; const c1 = C(color), c2 = C(tip); const tri = (...v) => v.forEach(([x, y, z, k, tp]) => { pos.push(x, y, z); const c = tp ? c2 : c1; col.push(c.r, c.g, c.b); w.push(k); idx.push(idx.length); });
    // 身：细长纺锤；翅：两折
    const B = [[0, 0, -0.62], [0.07, 0.0, -0.1], [0, 0.08, -0.05], [-0.07, 0, -0.1], [0, 0, 0.55]]; for (const [a, b] of [[1, 2], [2, 3], [3, 1]]) { tri([...B[0], 0], [...B[a], 0], [...B[b], 0]); tri([...B[4], 0], [...B[b], 0], [...B[a], 0]); } tri([0, 0, 0.35, 0], [0.1, 0, 0.75, 0], [-0.1, 0, 0.75, 0]); tri([0.02, 0.0, 0.5, 0, 1], [0.03, -0.02, 1.0, 0, 1], [-0.02, 0, 0.5, 0, 1]);
    for (const s of [-1, 1]) { tri([s * 0.05, 0.03, -0.2, 0], [s * 0.6, 0.03, -0.3, s * 0.6], [s * 0.05, 0.03, 0.2, 0]); tri([s * 0.05, 0.03, 0.2, 0], [s * 0.6, 0.03, -0.3, s * 0.6], [s * 0.58, 0.03, 0.14, s * 0.58]); tri([s * 0.6, 0.03, -0.3, s * 0.6], [s * 1.3, 0.03, 0.08, s * 1.3, 1], [s * 0.58, 0.03, 0.14, s * 0.58]); } return { pos, col, w, idx, nor: null };
}
/**
 * 飞着的大鸟：身子、颈、腿都是圆的；翅膀前缘厚、后缘薄，沿翅展微微拱起，翅尖的羽毛一根根分开。
 * w 是离肩多远（带左右号），扇翅时按它来弯
 */
function fowl(kind, color, tip) {
  const pos = [], col = [], w = [], idx = [], nor = [], c1 = C(color), c2 = C(tip), heron = kind === 'heron', c = new THREE.Color(), v = V3(), nm = new THREE.Matrix3();
  const put = (g, m, k) => { const P = g.attributes.position, N = g.attributes.normal, o = w.length; nm.getNormalMatrix(m); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); col.push(k.r, k.g, k.b); w.push(0); } const I = g.index; for (let i = 0; i < I.count; i++) idx.push(o + I.getX(i)); }, ball = (x, y, z, a, b, d, k, rx = 0) => put(new THREE.SphereGeometry(1, 8, 6), mat(x, y, z, rx, 0, 0, a, b, d), k), rod = (a, b, r0, r1, k) => { const d = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), m = new THREE.Matrix4().compose(V3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize()), V3(1, 1, 1)); put(new THREE.CylinderGeometry(r1, r0, L, 6, 1), m, k); };
  if (heron) { /* 鹭飞时缩着颈，胸前鼓出一个弯，两条腿直直拖在后头 */ const bl = C('#c8a040'), lg = C('#2c2a28'); ball(0, 0, 0, 0.085, 0.09, 0.36, c1, 0.04); ball(0, -0.05, -0.36, 0.05, 0.075, 0.11, c1); rod([0, -0.05, -0.42], [0, 0.035, -0.37], 0.036, 0.03, c1); rod([0, 0.035, -0.36], [0, 0.03, -0.5], 0.03, 0.03, c1); ball(0, 0.03, -0.53, 0.036, 0.038, 0.07, c1); rod([0, 0.026, -0.58], [0, 0.012, -0.82], 0.017, 0.003, bl); for (const q of [-1, 1]) { rod([q * 0.028, -0.02, 0.26], [q * 0.016, -0.03, 0.86], 0.014, 0.009, lg); rod([q * 0.016, -0.03, 0.86], [q * 0.02, -0.035, 1.02], 0.012, 0.003, lg); } }
  else { /* 雁伸直了颈飞 */ const bl = C('#8a5a2c'), pale = c1.clone().lerp(C('#c8bca8'), 0.55); ball(0, 0, 0.02, 0.115, 0.115, 0.36, c1, 0.03); ball(0, -0.035, 0.02, 0.1, 0.09, 0.32, pale); rod([0, 0.01, -0.26], [0, 0.035, -0.66], 0.062, 0.034, c1); ball(0, 0.042, -0.7, 0.04, 0.042, 0.075, c1); rod([0, 0.034, -0.75], [0, 0.02, -0.86], 0.024, 0.008, bl); }
  /* 尾：几片羽毛摊开 */ for (let i = -2; i <= 2; i++) { const o = w.length, x = i * 0.02, t = i * 0.055; [[x - 0.018, 0.02, 0.24], [x + 0.018, 0.02, 0.24], [t + 0.03, 0.012, 0.5 - Math.abs(i) * 0.02], [t - 0.03, 0.012, 0.5 - Math.abs(i) * 0.02]].forEach(p => { pos.push(...p); nor.push(0, 1, 0); const k = heron ? c1 : c2; col.push(k.r, k.g, k.b); w.push(0); }); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const ST = [[0.04, -0.2, 0.17], [0.2, -0.24, 0.2], [0.4, -0.31, 0.19], [0.58, -0.35, 0.17], [0.76, -0.31, 0.19]], CH = 5;
  for (const s of [-1, 1]) for (const up of [1, -1]) {
    const o = w.length; ST.forEach(([x, f, b], i) => { for (let j = 0; j <= CH; j++) { const u = j / CH, th = 0.034 * (1 - i * 0.14) * Math.sin(Math.PI * Math.min(1, Math.pow(u, 0.55))) * (1 - u), y = 0.03 + 0.055 * Math.sin(Math.PI * Math.pow(u, 0.7)) * 0.8 + up * th + (j === CH ? 0 : 0); pos.push(s * x, y, f + (b - f) * u + (j === CH ? 0.018 * (i & 1 ? 1 : -1) : 0)); v.set(s * 0.05 * (i - 1.5), up, up * (u - 0.42) * 0.7).normalize(); nor.push(v.x, v.y, v.z); c.copy(c1).lerp(c2, heron ? 0.1 * u : smooth(0.55, 0.8, u) * 0.85); if (up < 0) c.multiplyScalar(0.88); col.push(c.r, c.g, c.b); w.push(s * x); } });
    for (let i = 0; i < ST.length - 1; i++) for (let j = 0; j < CH; j++) { const a = o + i * (CH + 1) + j, b = a + CH + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    if (up > 0) for (let i = 0; i < 8; i++) { /* 初级飞羽：从腕上一根根张开 */ const t = i / 7, a = (10 + 66 * t) * Math.PI / 180, L = 0.36 + 0.24 * Math.sin(t * 2.1), x0 = 0.72 + 0.04 * t, z0 = 0.08 - 0.34 * t, dx = Math.sin(a), dz = Math.cos(a), q = w.length, wd = 0.046; [[0, -0.7], [0, 0.7], [0.55, -1], [0.55, 1], [0.88, -0.6], [0.88, 0.6], [1, 0]].forEach(([e, r]) => { const X = x0 + dx * L * e + dz * wd * r, Z = z0 + dz * L * e - dx * wd * r; pos.push(s * X, 0.05 + i * 0.0035 + 0.03 * Math.sin(e * 2.4) + r * 0.006, Z); v.set(s * 0.2 * r, 1, 0.1).normalize(); nor.push(v.x, v.y, v.z); c.copy(c1).lerp(c2, heron ? 0.06 + 0.1 * e : 0.9).multiplyScalar(r > 0 ? 1 : 0.9); col.push(c.r, c.g, c.b); w.push(s * X); }); for (const [a1, b1, d1] of [[0, 1, 2], [1, 3, 2], [2, 3, 4], [3, 5, 4], [4, 5, 6]]) idx.push(q + a1, q + b1, q + d1); }
  }
  return { pos, col, w, idx, nor };
}

/** 飞鸟：鹭、雁、蜻蜓、蝴蝶。CPU 群飞 + 着色器扇翅 */
export class Birds {
  constructor(n, { color = '#f4f2ec', tip = '#3a3a40', size = 1, emis = 0, kind = 'bug', shape = null } = {}) {
    const { pos, col, w, idx, nor } = shape || (kind === 'bug' ? flat(color, tip) : fowl(kind, color, tip));
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.D = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.A.setUsage(THREE.DynamicDrawUsage); this.D.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.A); g.setAttribute('iD', this.D); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...G, uE: { value: emis } }, defines: { ...(nor && { FOWL: 1 }), ...(shape && { SWALLOW: size.toFixed(5) }) }, vertexColors: true, side: THREE.DoubleSide, vertexShader: COMMON + /* glsl */`attribute vec4 iA,iD; attribute float aW; centroid varying vec3 vW,vC,vN; varying float vS,vQ,vT;
      void main(){ vC=color; vec4 A=iA; float roll=0.;
        #ifdef SWALLOW
        roll=iA.w; A.w=SWALLOW; /* 燕子都一般大，这一格改记侧身多少 */
        #endif
        float f=iD.w;
        #if defined(FOWL)&&!defined(SWALLOW)
        /* 扇到哪儿了由 CPU 一点点累加好，和 f 装在同一格里送来：快慢随时变，翅膀也不会跳 */ float pk=floor(f*.5), fz=pk/64.; f-=pk*2.;
        #endif
        vQ=f; vec3 p=position*A.w;
        #ifdef FOWL
        /* 扇翅：上臂先动，手腕慢半拍；下压时翅膀撑满，上提时往回收，翅尖被风顶着弯 */
        float open=clamp(f*3.,0.,1.), ww=abs(aW), sg=sign(aW),
        #ifdef SWALLOW
        gl=1.-smoothstep(.45,.95,f), fz=uTime*46.+float(gl_InstanceID)*2.1,
        #else
        gl=1.-smoothstep(.38,.66,f),
        #endif
         sf=sin(fz), cf=cos(fz), am=(1.-.9*gl)*(.84+.34*smoothstep(.75,1.15,f)); float a=(sf*.50+.06)*open*am+.07*gl, a2=(sin(fz-1.05)*.70-.05)*open*am+.02, up=max(cf,0.)*am;
        vec3 n=normal; float li=min(ww,.58), lo=max(ww-.58,0.), x0=position.x*sg; if(ww>.01){ float ca=cos(a),sa=sin(a), ab=a-.35*up+(a2-a)*.75, cb=cos(ab), sb=sin(ab); float y=position.y; float X=li*ca-y*sa, Y=li*sa+y*ca; X+=lo*cb*(1.-.22*up); Y+=lo*sb-lo*lo*.34*cf*am; p=vec3(sg*X,Y,position.z+lo*(.10+.34*up)+ww*.05*up)*A.w; float an=ww<.58?a:ab; n.xy=vec2(n.x*cos(an)-sg*n.y*sin(an),sg*n.x*sin(an)+n.y*cos(an)); }
        else p.y-=sf*.028*open*am*A.w; /* 身子随着一沉一浮 */
        if(open<.5&&ww>.01){ p.x=sg*.085*A.w; p.y=(.03+.02*ww)*A.w; p.z=(position.z*.4+ww*.42)*A.w; } vT=ww;
        #else
        float open=clamp(f*3.,0.,1.); float fz=uTime*8.+float(gl_InstanceID)*2.3, a=(sin(fz)*.46+.04)*open, a2=(sin(fz-.9)*.62-.06)*open; float ww=abs(aW); p.y+=(sin(a)*min(ww,.6)+sin(a2)*max(ww-.6,0.))*A.w; p.z+=max(ww-.5,0.)*(.18+.14*cos(fz))*open*A.w; p.x=mix(sign(aW)*.09*A.w*step(.01,ww)+position.x*A.w*(1.-step(.01,ww)),p.x*cos(a),open); if(open<.5&&ww>.01) p.z+=ww*.35*A.w; vT=0.; vec3 n=vec3(0.,1.,0.);
        #endif
        vec3 F=normalize(iD.xyz+vec3(0.,0.,1e-4)); vec3 R=normalize(cross(vec3(0.,1.,0.),F)); vec3 U=cross(F,R); if(roll!=0.){ float cr=cos(roll), sr=sin(roll); vec3 R0=R; R=R0*cr+U*sr; U=U*cr-R0*sr; } vec3 w=A.xyz+R*p.x+U*p.y-F*p.z; vW=w; vN=R*n.x+U*n.y-F*n.z; vS=.75+.25*cos(a); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: COMMON + FADE + `uniform float uE; centroid varying vec3 vW,vC,vN; varying float vS,vQ,vT; void main(){ if(uClip>1.5){ gl_FragColor=vec4(1.); return; } if(uClip<.5&&ign()>=smoothstep(1.5,4.5,distance(vW,uCamPos))) discard; if(uClip<.5&&ign()>=mix(1.-smoothstep(70.,104.,distance(vW,uCamPos)),1.,smoothstep(0.,.5,vQ))) discard; if(uClip>.5&&vW.y<0.) discard;
        #ifdef FOWL
        vec3 N=normalize(vN); bool und=dot(N,uCamPos-vW)<0.; if(und) N=-N; /* 鸟身的坐标是左手系，不能靠正反面来分朝向 */ float dl=dot(N,uLightDir), th=smoothstep(.1,.5,vT)*.5*max(-dl,0.); /* 翅膀薄，背着光也透一点 */ vec3 bc=vC;
        #ifdef SWALLOW
        if(und&&vT>.01) bc=mix(vec3(.70,.62,.50),vec3(.16,.15,.15),smoothstep(.25,.75,vT)); /* 翅下内侧米白 */
        #endif
        vec3 c=bc*(uAmbCol*(.72+.22*N.y)+uLightCol*(.16+.74*max(dl,0.)+th))+vC*uE
        #else
        vec3 c=vC*(uAmbCol*.8+uLightCol*.7)*vS+vC*uE
        #endif
        +vC*pointLights(vW,vec3(0.,1.,0.)); gl_FragColor=vec4(applyFog(c,vW),1.); }` }));
    this.mesh.frustumCulled = false; this.fowl = !!nor && !shape; this.n = n; this.size = size; this.b = Array.from({ length: n }, () => ({ p: V3(0, -50, 0), v: V3(0, 0, 1), f: 0, mode: 'off', t: 0, s: size, ph: Math.random() * TAU }));
  }
  /** 扇翅：起飞爬升时又深又勤，平飞后放慢，扇几下、滑一段；各有各的节拍。下压略快，上提略慢 */
  beat(b, dt, climb, k) { b.hz ??= 0.9 + Math.random() * 0.2; b.bt = (b.bt ?? 2 + Math.random() * 5) - dt; if (b.bt < 0) { b.sail = !b.sail; b.bt = b.sail ? 1.1 + Math.random() * 1.9 : 3.2 + Math.random() * 5; } const g = b.sail && !climb, w = (climb ? 9.4 : g ? 3.4 : 6.4) * b.hz * k; b.w = damp(b.w ?? w, w, 2.2, dt); b.f = damp(b.f || 0.4, climb ? 1.2 : g ? 0.36 : 0.78, g ? 2.6 : 3.4, dt); b.ph = (b.ph + b.w * (1 - 0.22 * Math.sin(b.ph)) * dt) % TAU; }
  /** 栖息在水面/滩上 */
  perch(i, x, y, z, yaw = 0) { const b = this.b[i]; b.p.set(x, y, z); b.v.set(Math.sin(yaw), 0, Math.cos(yaw)); b.mode = 'perch'; b.f = 0; }
  takeoff(i, dir, delay = 0) { const b = this.b[i]; b.mode = 'wait'; b.t = delay; b.dir = dir; }
  update(dt, t) { this.b.forEach((b, i) => {
    if (b.mode === 'wait') { b.t -= dt; if (b.t <= 0) { b.mode = 'fly'; b.t = 0; b.v.copy(b.dir).multiplyScalar(0.3); b.v.y = 1; } }
    if (b.mode === 'fly') { b.t += dt; const want = V3().copy(b.dir); want.y = b.t < 3.5 ? 0.62 : 0.1 + 0.08 * Math.sin(b.ph); want.x += 0.35 * Math.sin(t * 0.5 + b.ph); want.normalize(); const sp = lerp(3, 11, clamp(b.t / 3)); b.v.lerp(want.multiplyScalar(sp), 1 - Math.exp(-1.6 * dt)); b.p.addScaledVector(b.v, dt); this.beat(b, dt, b.t < 3.2, 1); if (b.t > 40) { b.mode = 'off'; b.p.y = -50; } }
    if (b.mode === 'line') { b.p.addScaledVector(b.v, dt); this.beat(b, dt, false, 0.9); if ((b.life -= dt) < 0) { b.mode = 'off'; b.p.y = -50; } }
    if (b.mode === 'flit') { const k = t * 0.9 + b.ph * 7, x = b.o.x + Math.sin(k * 0.7) * 1.6 + Math.sin(k * 2.3) * 0.5, z = b.o.z + Math.cos(k * 0.6) * 1.6 + Math.cos(k * 1.9) * 0.5, y = b.o.y + Math.sin(k * 1.7) * 0.45 + Math.sin(k * 6) * 0.08; b.v.set(x - b.p.x, 0, z - b.p.z).multiplyScalar(30); b.p.set(x, y, z); b.f = 1.25; }
    /* 离镜头近了就往旁边和高处让，不贴着脸飞过去；绕过之后慢慢回到原路 */ let ox = 0, oy = 0, oz = 0; if (b.mode !== 'perch' && b.mode !== 'off' && b.mode !== 'dash' && b.s > 0.2) { const e = G.uCamPos.value, dx = b.p.x - e.x, dy = b.p.y - e.y, dz = b.p.z - e.z, d = Math.hypot(dx, dy, dz), w = clamp(1 - d / 11); if (w > 0) { const h = Math.hypot(dx, dz) || 1; ox = dx / h * w * 7; oz = dz / h * w * 7; oy = w * 4; } }
    this.A.setXYZW(i, b.p.x + ox, b.p.y + oy, b.p.z + oz, b.s); const L = b.v.length() || 1; this.D.setXYZW(i, b.v.x / L, b.v.y / L, b.v.z / L, b.mode === 'perch' || b.mode === 'wait' || b.mode === 'off' ? 0 : this.fowl ? b.f + Math.floor((b.ph % TAU) * 64) * 2 : b.f); }); this.A.needsUpdate = this.D.needsUpdate = true; }
}

export class Lamps {
  constructor(max, geo, def) { geo.setAttribute('iGlow', this.g = new THREE.InstancedBufferAttribute(new Float32Array(max).fill(1), 1)); this.m = new THREE.InstancedMesh(geo, def ? variant(solidMaterial(), def) : solidMaterial(), max); this.m.count = 0; this.m.frustumCulled = false; for (let i = 0; i < max; i++) this.m.setColorAt(i, C('#fff')); this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(0, 0, 0, 'YXZ'); /* 先转向、再俯仰：俯仰必须绕物体自己的横轴 */ this.max = max; this.mesh = this.m; }
  set(list) { const n = Math.min(this.max, list.length); this.m.count = n; for (let i = 0; i < n; i++) { const l = list[i]; this.Q.setFromEuler(this.E.set(l.rx || 0, l.ry || 0, l.rz || 0)); this.M.compose(V3(l.x, l.y, l.z), this.Q, V3(l.s, l.s, l.s)); this.m.setMatrixAt(i, this.M); this.g.setX(i, l.g ?? 1); } this.m.instanceMatrix.needsUpdate = true; this.g.needsUpdate = true; }
}
