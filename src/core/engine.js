import { view } from './view.js';
import * as THREE from 'three';
import { G, NOISE } from './glsl.js';

const FS = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

/* 五档流畅度：q 清晰度，refl 倒影，ao 接触影，far 看多远 */
const LV = [{ q: 1, refl: 1, ao: 1, far: 1 }, { q: 1, refl: 0.8, ao: 1, far: 0.92 }, { q: 0.92, refl: 0.72, ao: 0, far: 0.84 }, { q: 0.84, refl: 0.66, ao: 0, far: 0.74 }, { q: 0.75, refl: 0.6, ao: 0, far: 0.62 }];

export class Engine {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
    r.autoClear = false; r.info.autoReset = false;
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.3, 2600); this.camera.layers.enable(1); this.camera.layers.enable(3); // 第 1 层：只看，不投影；第 3 层：连倒影也不画
    this.mirror = new THREE.PerspectiveCamera();
    const touch = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
    this.mobile = touch;
    this.quality = 1; this.lv = 0; this.ups = 0; this.vain = 0; this.n0 = 0;
    this.tier = 0; this.shadowEvery = touch ? 3 : 2; this.shN = 0; this.hideInShadow = []; this.shC = new THREE.Vector3(); this.wantShadow = 1;
    const sz = touch ? 1024 : 2048; const srt = this.shRT = new THREE.WebGLRenderTarget(sz, sz, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); srt.depthTexture = new THREE.DepthTexture(sz, sz, THREE.UnsignedIntType); srt.depthTexture.minFilter = srt.depthTexture.magFilter = THREE.NearestFilter; this.shCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 420); this.shCam.layers.enable(4); G.uShPx.value = 1 / sz;
    this.blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.blank.needsUpdate = true; G.tShadow.value = this.blank;
    this.reflScale = touch ? 0.4 : 0.5;
        this.reflMat = new THREE.Matrix4();
    this.hideInRefl = [];                        // 反射中不绘制的物体
    this.preRender = [];                         // 每帧离屏任务（涟漪等）
    this.fsScene = new THREE.Scene(); this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fsQuad.frustumCulled = false; this.fsScene.add(this.fsQuad);

    this.post = {
      tNz: G.tNz,
      tScene: { value: null }, tBloom: { value: null }, tDepth: { value: null }, tRay: { value: null },
      uRes: { value: new THREE.Vector2() }, uTime: G.uTime, uAspect: { value: 1 },
      uExposure: { value: 1 }, uBloom: { value: 0.9 }, uSat: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uKeepA: { value: new THREE.Vector3(1, 0, 0) }, uKeepB: { value: new THREE.Vector3(1, 0, 0) }, uMute: { value: 1 },
      uPaper: { value: 0.5 }, uEdge: { value: 0.35 }, uVig: { value: 0.5 },
      uVeil: { value: 1 }, uWash: { value: 0 }, uVeilCol: { value: new THREE.Color('#2a3650') }, uVeilC: { value: new THREE.Vector2(0.5, 0.45) },
      uCam: { value: new THREE.Vector4() }, uSunUV: { value: new THREE.Vector3(0.5, 0.5, 0) }, uSunC: G.uSunCol, uAO: { value: 1 }, uAOF: { value: 0 }, uBreath: { value: 0 }, uNear: { value: 0.3 }, uFar: { value: 2600 }, uInkCol: G.uInkCol, uLift: { value: 0 },
    };
    this.mDown = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, vertexShader: FS,
      fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float uFirst;
      vec3 s(vec2 o){ vec3 c=clamp(texture2D(t,vUv+o*px).rgb,0.,12.); if(!(c.r+c.g+c.b<40.)) c=vec3(0.); if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.72,1.5,l); } return c; }
      void main(){ vec3 c=s(vec2(0.))*4.+s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.))+2.*(s(vec2(0.,-1.4))+s(vec2(0.,1.4))+s(vec2(1.4,0.))+s(vec2(-1.4,0.))); gl_FragColor=vec4(c/16.,1.); }` });
    this.mUp = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, w: { value: 1 } }, vertexShader: FS,
      fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float w;
      vec3 s(float x,float y){ return texture2D(t,vUv+vec2(x,y)*px).rgb; }
      void main(){ vec3 c=s(0.,0.)*4.+2.*(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.); gl_FragColor=vec4(c/16.*w,1.); }` });
    this.mComp = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.post, vertexShader: FS, fragmentShader: /* glsl */`
      precision highp float; varying vec2 vUv;
      uniform sampler2D tScene,tBloom,tDepth,tRay; uniform vec2 uRes,uVeilC; uniform float uMute; uniform vec3 uKeepA,uKeepB; uniform float uWash; uniform vec3 uTint,uVeilCol,uInkCol,uSunUV;
      uniform vec4 uCam; uniform float uTime,uAspect,uExposure,uBloom,uSat,uPaper,uEdge,uVig,uVeil,uAO,uAOF,uNear,uFar,uBreath,uLift;
      ${NOISE}
      float lin(vec2 u){ float z=texture2D(tDepth,u).r*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
      void main(){
        vec2 uv=vUv; vec2 q=(uv-.5)*vec2(uAspect,1.);
        vec3 c=texture2D(tScene,uv).rgb; c=vec3(c.x<60.?c.x:60.,c.y<60.?c.y:60.,c.z<60.?c.z:60.);
        // 接触阴影：物与物、物与地相接处自然变深
        if(uAO>.01){ float d0=lin(uv); if(d0<110.){ float R=clamp(.55/d0,.002,.07), a0=6.2831*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))), oc=0., wt=smoothstep(.03,.12,abs(uCam.w+dot(uCam.xyz,vec3((uv-.5)*2.,1.))*d0)), K=wt>0.?1.:2.; /* 平水面上影子本来就淡，少取一半 */
          // 成对取样：平面（水面、地面）两侧相消，只有真正凹进去的地方才变深
          for(int i=0;i<4;i++){ if(float(i)*K>3.5) break; float a=a0+float(i)*2.399, r=R*sqrt((float(i)*K+.6*K)/4.); vec2 o=vec2(cos(a),sin(a)*uAspect)*r; vec2 u1=uv+o, u2=uv-o; if(min(min(u1.x,u1.y),min(u2.x,u2.y))<0.||max(max(u1.x,u1.y),max(u2.x,u2.y))>1.) continue; float l1=lin(u1), l2=lin(u2), df=d0-2./(1./l1+1./l2); /* 前头不相干的东西（隔得远）不算，免得轮廓外多一圈黑影 */ oc+=smoothstep(.02,.22,df)*smoothstep(1.3,.6,d0-min(l1,l2))*.85*K; }
          c*=1.-min(oc/6.*1.25,.72)*uAO*mix(.25,1.,wt)*smoothstep(110.,45.,d0)*exp(-d0*uAOF); /* 雾里的暗处也隔着雾，不然会浮在雾上头 */ /* 水面少用颗粒状的接触影 */ } }
        // 墨线：深度不连续处勾勒，飞白由噪声控制
        if(uEdge>.01){
          vec2 px=1.15/uRes; float d=lin(uv);
          float a=lin(uv+vec2(px.x,0.))+lin(uv-vec2(px.x,0.))-2.*d, b=lin(uv+vec2(0.,px.y))+lin(uv-vec2(0.,px.y))-2.*d;
          float e=smoothstep(.02,.09,max(a,b)/d)*smoothstep(130.,12.,d);
          e*=smoothstep(.18,.6,vn(uv*uRes*.035)+.15);
          c=mix(c,uInkCol,e*uEdge);
        }
        c+=texture2D(tBloom,uv).rgb*uBloom;
        // 光柱：由日月处向外拖出的柔光（在四分之一大小的画面里算好）
        if(uSunUV.z>.01){ vec2 e=5./uRes; c+=(texture2D(tRay,uv+e*vec2(.4,1.)).rgb+texture2D(tRay,uv+e*vec2(-1.,.4)).rgb+texture2D(tRay,uv+e*vec2(-.4,-1.)).rgb+texture2D(tRay,uv+e*vec2(1.,-.4)).rgb)*.25*uSunUV.z; }
        c*=uExposure*uTint;
        float l=dot(c,vec3(.2126,.7152,.0722)); { /* 每一处只留一两个主色，别的颜色往灰里收 */ vec3 h=c-l; float m=length(h)+1e-4; h/=m; float kp=max(smoothstep(.35,.92,dot(h,uKeepA)),smoothstep(.35,.92,dot(h,uKeepB))); c=mix(vec3(l),c,uSat*mix(uMute,1.,kp)); }
        // 柔和的胶片曲线，保留高光层次
        c=max(c,0.); c=c*(1.+c*.16)/(1.+c*.62)*1.12;
        c=pow(clamp(c,0.,1.),vec3(1./2.2));
        c=mix(c,vec3(.5),uLift);
        // 宣纸纹理
        float gr=h21(floor(vUv*uRes)+fract(uTime)*61.);
        c+=(gr-.5)*.018;
        float v=dot(q,q); c*=1.-uVig*smoothstep(.16,1.25,v);
        c+=uBreath*.05*exp(-v*3.)*vec3(1.,.95,.85);
        // 开场与收船：uWash=1 是一片夜色，0 是眼前的河
        #ifdef WASH
        if(uWash>.001){ float P=1.-uWash; vec2 p=uv*vec2(uAspect,1.);
          // 与加载画面同一片深蓝夜色，接得上，看不出换过
          float d0=length((vUv-vec2(.5,.58))/vec2(.9,.75)); vec3 pc=mix(mix(vec3(.094,.129,.192),vec3(.059,.078,.122),smoothstep(0.,.55,d0)),vec3(.043,.055,.082),smoothstep(.55,1.,d0));
          // 墨在夜色里洇开：先从船边，再到两岸、远山。洇到哪里，哪里就透出河来
          vec2 w=p+.055*vec2(fbm(p*4.+1.7)-.5,fbm(p*4.+9.2)-.5)*2.; float fing=fbm(p*6.)*.24+fbm(p*23.+3.)*.09;
          float A=min(min(.02+length(w-vec2(.5*uAspect,.44))*.86,.20+length(w-vec2(.17*uAspect,.60))*1.05),min(min(.28+length(w-vec2(.84*uAspect,.66))*1.05,.40+length(w-vec2(.70*uAspect,.20))*1.1),.46+length(w-vec2(.26*uAspect,.17))*1.1))+fing-.16;
          float age=P*2.35-A, a=max(smoothstep(-.04,.50,age),smoothstep(.84,1.,P));
          // 洇到哪里，哪里直接就是河原来的颜色，不先经过灰
          float rim=exp(-pow((age-.03)*13.,2.))*smoothstep(0.,.08,P)*(1.-smoothstep(.84,1.,P));
          c=mix(pc,c,a)+vec3(.50,.60,.70)*rim*.05; }
        #endif
        // 墨晕转场
        if(uVeil>.001){
          vec2 r=(vUv-uVeilC)*vec2(uAspect,1.);
          float n=fbm(vUv*vec2(uAspect,1.)*3.2+3.)*.62+fbm(vUv*vec2(uAspect,1.)*11.)*.2+(1.-length(r)*.62)*.42;
          float k=smoothstep(n-.13,n+.13,uVeil*1.62-.22);
          float rim=k*(1.-k)*4.;
          c=mix(c,uVeilCol,k); c=mix(c,uVeilCol*.6,rim*.35*(1.-step(.999,uVeil)));
        }
        gl_FragColor=vec4(c,1.);
      }` });
    this.mWash = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.post, defines: { WASH: 1 }, vertexShader: FS, fragmentShader: this.mComp.fragmentShader }); /* 开场收尾才用的那一份，平时不多花这笔 */
    this.mRay = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, s: this.post.uSunUV }, vertexShader: FS, fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec3 s; void main(){ vec2 st=(s.xy-vUv)/18.; vec2 p=vUv+st*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))); vec3 g=vec3(0.); float w=1.; for(int i=0;i<18;i++){ vec2 q=p-s.xy; g+=min(max(texture2D(t,p).rgb-.55,0.),vec3(.9))*w*smoothstep(.09,.015,dot(q,q)); /* 只认日月近旁的光，船灯不拖尾 */ w*=.945; p+=st; } gl_FragColor=vec4(g/18.,1.); }` });
    this.mips = [];
    this.resize();
    addEventListener('resize', () => { this.dirty = true; });
    this.ft = 16; this.slow = 0; this.fast = 0;
  }

  resize() {
    const w = view.w, h = view.h;
    const dpr = Math.min(devicePixelRatio || 1, this.mobile ? 2 : 1.75);
    let s = dpr; const maxPx = this.mobile ? 1.3e6 : 1.72e6; const px = w * h * s * s; if (px > maxPx) s *= Math.sqrt(maxPx / px); s *= this.quality; /* 先定上限再降档：反过来，高分屏上降档就不起作用 */
    const W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false);
    this.W = W; this.H = H;
    this.rt?.dispose(); this.rt?.depthTexture?.dispose(); this.refl?.dispose(); this.ray?.dispose(); this.mips.forEach(m => m.dispose());
    /* 每像素 4 字节的浮点格式，比半精度四通道省一半带宽；接触影要的“是不是水面”改由深度推出 */ const o = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.rt = new THREE.WebGLRenderTarget(W, H, { ...o, samples: (devicePixelRatio || 1) > 1.2 ? 2 : 4 /* 高分屏像素本来就密，边缘两次采样已经够平滑 */ });
    this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    this.refl = new THREE.WebGLRenderTarget(Math.round(W * this.reflScale * LV[this.lv].refl), Math.round(H * this.reflScale * LV[this.lv].refl), { ...o, samples: 2 }); /* 倒影画得小，细竹叶不多采几次就会一闪一闪 */
    this.mips = []; let mw = W, mh = H;
    for (let i = 0; i < 6; i++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { ...o, depthBuffer: false })); }
    this.ray = new THREE.WebGLRenderTarget(Math.max(2, W >> 2), Math.max(2, H >> 2), { ...o, depthBuffer: false }); this.post.tRay.value = this.ray.texture;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.post.uRes.value.set(W, H); this.post.uAspect.value = w / h;
    this.onResize?.(w, h);
  }

  /** 预先编译：要按真正画的那种画布来编，否则编出来的用不上。返回一个“都好了没有”的问法 */
  /** 把一件东西先送进显卡：画在一张看不见的小图上 */
  feed(m) { const r = this.renderer, t = r.getRenderTarget(), v = m.visible, f = m.frustumCulled, k = m.layers.mask, K = [], C = this.feedC ??= new THREE.PerspectiveCamera(), T = this.feedT ??= new THREE.WebGLRenderTarget(4, 4); for (const c of m.children) { K.push([c, c.visible]); c.visible = false; } m.visible = true; m.frustumCulled = false; m.layers.set(0); r.setRenderTarget(T); r.render(m, C); r.setRenderTarget(t); m.visible = v; m.frustumCulled = f; m.layers.mask = k; for (const [c, q] of K) c.visible = q; }
  /**
   * 着色程序编好了，头一回拿去画时驱动还要再停一下（几十毫秒）。趁标题画面把每种先在看不见的小图上画一次，路上便不会顿。
   * 一步画一种；和正式画面同样的格式与采样数，不然等于没画。
   */
  *prime(obj) {
    const r = this.renderer, S = this.primed ??= new WeakSet(), L = []; obj.traverse(m => { if ((m.isMesh || m.isPoints || m.isLine) && m.geometry?.attributes.position && !Array.isArray(m.material)) L.push(m); });
    for (const m of L) { const p = r.properties.get(m.material).currentProgram; if (!p || S.has(p)) continue; for (let i = 0; i < 90 && !p.isReady(); i++) yield; S.add(p); p.usedTimes++; /* 留住：景物拆走时程序不跟着扔，下回不必重编 */ if (r.properties.get(m.material).currentProgram !== p) continue;
      for (const src of [this.rt, this.refl]) { const T = this.feedT, g = m.geometry, n = m.count, gi = g.instanceCount, dr = { ...g.drawRange }; if (m.isInstancedMesh && !n) m.count = 1; if (g.isInstancedBufferGeometry && !gi) g.instanceCount = 1; if (!dr.count) g.setDrawRange(0, 3);
        this.feedT = (this.primeT ??= {})[src.samples] ??= new THREE.WebGLRenderTarget(4, 4, { type: src.texture.type, format: src.texture.format, generateMipmaps: false, samples: src.samples, depthTexture: src.depthTexture ? new THREE.DepthTexture(4, 4, src.depthTexture.type) : null }); this.feed(m);
        this.feedT = T; if (m.isInstancedMesh) m.count = n; if (g.isInstancedBufferGeometry) g.instanceCount = gi; g.setDrawRange(dr.start, dr.count); /* 隔几帧再来一个，标题画面才不觉得卡 */ for (let i = 0; i < 3; i++) yield; } }
  }
  precompile(obj) {
    const r = this.renderer, t = r.getRenderTarget(), P = []; r.setRenderTarget(this.rt); const ms = r.compile(obj, this.camera, obj === this.scene ? null : this.scene); r.setRenderTarget(t);
    for (const m of ms) { const p = r.properties.get(m).currentProgram; if (p && !P.includes(p)) P.push(p); } return () => P.every(p => p.isReady());
  }

  pass(mat, target, clear = true) {
    this.fsQuad.material = mat; this.renderer.setRenderTarget(target); if (clear) this.renderer.clear(); this.renderer.render(this.fsScene, this.fsCam);
  }

  render() {
    if (this.sleep) return; /* 伴睡到后半程：画面已全黑，不必再画 */
    /* 改尺寸会清空画布：一定放在画这一帧之前，不然会整屏黑闪一下 */ if (this.dirty) { this.dirty = false; this.resize(); this._q?.fill(1e9); }
    { const F = this.farBase * LV[this.lv].far, f = G.uFar.value; if (Math.abs(F - f) > 0.05) G.uFar.value = f + Math.max(-0.35, Math.min(0.35, F - f)); } /* 远近慢慢收放，看不出跳动 */
    const r = this.renderer, cam = this.camera;
    r.info.reset();
    for (const f of this.preRender) f(this);
    cam.updateMatrixWorld();
    /* 倒影与影子轮流算：每一帧的活儿一样重，走起来才匀。镜头猛地一跳时倒影当帧补上 */ const n = this.shN++, q = this._q ??= new Float32Array(16).fill(1e9), E = cam.matrixWorld.elements; let jump = 0; for (let i = 0; i < 16; i++) jump = Math.max(jump, Math.abs(E[i] - q[i]) * (i > 11 ? 0.04 : 1)); const doRefl = (n & 1) === 0 || jump > (this.calm ? 0.16 : 0.06); /* 转视角时不额外重画：取倒影按眼下的视线，隔一帧也对得上 */ if (doRefl) q.set(E);
    if (this.wantShadow > 0.01 && (n === 0 || (n & 1) && (n >> 1) % ((this.tier ? this.shadowEvery : this.shadowEvery - 1) + (this.calm ? 3 : 0)) === 0)) this.renderShadow(); G.uShB.value.z = (this.shYaw ?? G.uHull.value.z) - G.uHull.value.z; G.uShA.value = this.wantShadow; G.tShadow.value = this.wantShadow > 0.01 ? this.shRT.depthTexture : this.blank;
    { const v = this._sv ??= new THREE.Vector3(); v.copy(this.rayDir || G.uSunDir.value).multiplyScalar(900).add(cam.position); const f = this._sf ??= new THREE.Vector3(); cam.getWorldDirection(f); G.uFwd = f.z; const dd = f.dot(this.rayDir || G.uSunDir.value); v.project(cam); this.post.uSunUV.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, dd > 0.1 ? (this.rayK ?? 0.3) * Math.min(1, (dd - 0.1) * 2) * Math.max(0, 1 - Math.max(0, Math.max(Math.abs(v.x), Math.abs(v.y)) - 1)) : 0); }
    { /* 由屏幕位置和深度直接得出那一点有多高 */ const M = cam.matrixWorld.elements, pr = cam.projectionMatrix.elements; this.post.uCam.value.set(M[1] / pr[0], M[5] / pr[5], -M[9] + M[1] * pr[8] / pr[0] + M[5] * pr[9] / pr[5], M[13]); }
    // —— 倒影 ——
    if (doRefl) { const m = this.mirror; m.copy(cam, false); m.layers.mask = cam.layers.mask; m.layers.disable(3); m.layers.enable(4);
    const R = new THREE.Matrix4().makeScale(1, -1, 1);
    m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false;
    m.matrixWorld.copy(R).multiply(cam.matrixWorld);
    // 保持手性：在相机空间再翻一次 x，采样时镜像 u
    m.matrixWorld.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    G.uReflM.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse); G.uCamPos.value.setFromMatrixPosition(m.matrixWorld); G.uClip.value = 1;
    const vis = this.hideInRefl.map(o => o.visible); this.hideInRefl.forEach(o => o.visible = false); this.onPass?.('refl');
    { const k = G.uReflS.value = this.reflK ?? 1; this.refl.viewport.set(0, 0, Math.round(this.refl.width * k), Math.round(this.refl.height * k)); } r.setRenderTarget(this.refl); r.clear(); r.render(this.scene, m);
    this.hideInRefl.forEach((o, i) => o.visible = vis[i]); }
    // —— 主画面 ——
    G.uCamPos.value.setFromMatrixPosition(cam.matrixWorld); G.uClip.value = 0; this.onPass?.('main');
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, cam);
    // —— 泛光 ——
    const M = this.mips; let src = this.rt;
    for (let i = 0; i < M.length; i++) {
      this.mDown.uniforms.t.value = src.texture; this.mDown.uniforms.px.value.set(1 / src.width, 1 / src.height); this.mDown.uniforms.uFirst.value = i ? 0 : 1;
      this.pass(this.mDown, M[i]); src = M[i];
    }
    for (let i = M.length - 1; i > 0; i--) {
      this.mUp.uniforms.t.value = M[i].texture; this.mUp.uniforms.px.value.set(1 / M[i].width, 1 / M[i].height); this.mUp.uniforms.w.value = 0.82;
      this.pass(this.mUp, M[i - 1], false);
    }
    this.post.tScene.value = this.rt.texture; this.post.tDepth.value = this.rt.depthTexture; this.post.tBloom.value = M[0].texture;
    if (this.post.uSunUV.value.z > 0.01) { this.mRay.uniforms.t.value = M[1].texture; this.pass(this.mRay, this.ray); }
    const w = this.post.uWash.value > 0.001; if (!this.both) { this.both = true; this.pass(w ? this.mComp : this.mWash, null); } /* 两份都先备好，换的时候不顿 */ this.pass(w ? this.mWash : this.mComp, null);
  }

  /** 以小舟前方为中心的一张平行光深度图；每两三帧刷新一次 */
  renderShadow() {
    const r = this.renderer, c = this.shCam, D = G.uLightDir.value, S = this.mobile ? 38 : 48, k = this.shC; const L = this._l ??= new THREE.Vector3(); L.copy(D); if (L.y < 0.38) { L.y = 0.38; } L.normalize();
    c.left = c.bottom = -S; c.right = c.top = S; c.updateProjectionMatrix(); c.up.set(0, 1, 0); c.position.set(0, 0, 0); c.lookAt(-L.x, -L.y, -L.z); c.updateMatrixWorld(); // 对齐到像素，避免阴影抖动
    const p = this._p ??= new THREE.Vector3(); p.copy(k).applyQuaternion(c.quaternion.clone().invert()); const t = 2 * S / this.shRT.width; p.x = Math.round(p.x / t) * t; p.y = Math.round(p.y / t) * t; p.applyQuaternion(c.quaternion); c.position.copy(p).addScaledVector(L, 180); c.updateMatrixWorld();
    const vis = this.hideInShadow.map(o => o.visible); this.hideInShadow.forEach(o => o.visible = false); G.tShadow.value = this.blank; G.uClip.value = 2; this.onPass?.('shadow'); r.setRenderTarget(this.shRT); r.clear(); r.render(this.scene, c); G.uClip.value = 0; this.hideInShadow.forEach((o, i) => o.visible = vis[i]);
    G.uShM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.shYaw = G.uHull.value.z; G.uShB.value.set(G.uHull.value.x, G.uHull.value.y, 0);
  }

  /** 换一档。画面差别一档比一档大，所以先从看不出来的减起 */
  setLv(n) { const p = this.lv, a = LV[p], b = LV[this.lv = Math.max(0, Math.min(LV.length - 1, n))]; this.tier = Math.min(2, this.lv); this.quality = b.q; this.noAO = !b.ao; if (a.q !== b.q || a.refl !== b.refl) this.dirty = true; this.hold = 1500; this.slow = this.fast = 0; this.n0 = 0; }
  /** 自动流畅：掉出 60 帧就减一档，长久流畅再慢慢加回来；减了没用（系统自己限了帧）就退回 */
  adapt(dtms) {
    if (dtms > 120 || (this.hold = (this.hold || 0) - dtms) > 0) return;
    this.ft = this.n0++ ? this.ft + (Math.min(dtms, this.ft * 1.5) - this.ft) * 0.04 /* 偶尔一顿不算慢 */ : dtms > 40 ? 20 : dtms; this.miss = (this.n0 < 2 ? 0 : this.miss || 0) * 0.985 + (dtms > 25 ? 0.015 : 0); if (this.n0 < 50) return; const ft = this.ft + 26 * this.miss / (1 - Math.pow(0.985, this.n0)); /* 平均还过得去、却隔三差五丢一帧，看着就是一顿一顿的：也算慢 */
    if (this.probe && this.n0 > 80) { const { ft: f0 } = this.probe; this.probe = null; if (this.vain === 0) this.f0 = f0; if (ft > f0 * 0.96) this.vain++; else this.vain = 0; if (this.vain && this.lv >= LV.length - 1 && ft > this.f0 * 0.93) { /* 一路减到底都没见快：是系统自己限了帧，退回去 */ this.capped = ft; this.vain = 0; return this.setLv(0); } }
    const lim = this.capped ? this.capped * 1.12 : 17.7;
    if (ft > lim) { this.slow++; this.fast = 0; } else { this.slow = Math.max(0, this.slow - 2); if (ft < lim - 0.6) this.fast++; }
    if (this.slow > 45 && this.lv < LV.length - 1) { if (this.up && performance.now() - this.up < 25000) this.ups++; this.probe = { ft, lv: this.lv }; this.setLv(this.lv + 1); }
    else if (this.fast > 900 * (1 + this.ups * 2) && this.lv > 0 && this.ups < 4) { this.up = performance.now(); this.probe = null; this.setLv(this.lv - 1); }
  }
  /** 换景时编译着色器会卡顿，这段时间不计入 */
  rest(ms = 3500) { this.hold = ms; this.slow = 0; this.n0 = 0; }
}
