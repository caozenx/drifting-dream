import * as THREE from 'three';
import { G, COMMON } from '../core/glsl.js';
import { skyU } from './sky.js';
import { GROT } from './river.js';

const N = 256, SPAN = 72; // 涟漪网格：72 米见方，随舟移动
const FS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

export class Water {
  constructor(engine) {
    this.engine = engine;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    this.a = new THREE.WebGLRenderTarget(N, N, o); this.b = new THREE.WebGLRenderTarget(N, N, o);
    this.center = new THREE.Vector2(); this.prev = new THREE.Vector2();
    this.drops = []; this.acc = 0;
    this.sim = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: FS,
      uniforms: { t: { value: null }, uShift: { value: new THREE.Vector2() }, uDrops: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 1, 0)) }, uC: { value: this.center } },
      fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 uShift,uC; uniform vec4 uDrops[10];
      void main(){ vec2 u=vUv+uShift; vec2 p=vec2(1./${N}.,0.);
        vec4 s=texture2D(t,u); /* 波一秒走七米上下，走出十来米就淡了，不会一圈圈传到老远 */ float h=(texture2D(t,u+p.xy).r+texture2D(t,u-p.xy).r+texture2D(t,u+p.yx).r+texture2D(t,u-p.yx).r)*.18+s.r*1.28-s.g;
        h*=.974; vec2 w=(vUv-.5)*${SPAN}.+uC; float foam=s.b*.982, br=(1.-s.a)*.9955; /* a：船和鱼搅乱过的水，要好几秒才重新平下来 */
        for(int i=0;i<10;i++){ vec4 d=uDrops[i]; if(d.w!=0.){ float r=length(w-d.xy)/d.z; float k=exp(-r*r*2.); h+=d.w*k; foam+=abs(d.w)*k*.9; br=max(br,k*min(abs(d.w)*26.,1.)); } }
        vec2 e=smoothstep(vec2(.5),vec2(.44),abs(vUv-.5)); h*=e.x*e.y; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.){ h=0.; s.r=0.; br=0.; }
        gl_FragColor=vec4(clamp(h,-2.,2.),s.r,min(foam,1.5),1.-br); }` });
    this.u = {
      ...G, ...skyU, tRefl: { value: null }, tRip: { value: null }, uRC: { value: this.center }, uRes: engine.post.uRes,
      uDeep: { value: new THREE.Color('#0e2230') }, uShallow: { value: new THREE.Color('#2a5560') },
      uWave: { value: 1 }, uGlit: { value: 1 }, uGlitCol: { value: new THREE.Color('#ffeccc') }, uReflK: { value: 1 }, uMirror: { value: 0 }, uLevel: { value: 0 },
      /* 山腹水道各段的水色：[在哪儿, 多长一段, 多浓, 颜色] */ ...(() => { const [x0, s0, x1, s1] = GROT.box, T = [[14, 24, 0.9, [0.030, 0.25, 0.13]], [GROT.D1, 25, 0.92, [0.205, 0.108, 0.036]], [GROT.D2, 24, 0.9, [0.045, 0.040, 0.135]], [GROT.D3, 19, 0.82, [0.10, 0.37, 0.27]], [GROT.len - 6, 24, 0.85, [0.22, 0.27, 0.165]]]; return { uCvP: { value: T.map(([u, l, w]) => { const p = GROT.pos(u); return new THREE.Vector4((p.x - x0) / (x1 - x0), (s1 - p.s) / (s1 - s0), l, w); }) }, uCvQ: { value: T.map(q => new THREE.Vector3(...q[3])) } }; })(),
      uFoamCol: { value: new THREE.Color('#dfeaf0') }, uTrail: { value: 0 }, uTrailCol: { value: new THREE.Color('#bcd8ff') }, uAlive: { value: 0 }, uSea: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, defines: { WF: 1 }, transparent: false, side: THREE.DoubleSide, vertexShader: COMMON + /* glsl */`
      varying vec3 vW; varying float vCl; uniform float uWave,uLevel,uSea;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); w.y=uLevel;
        float d=distance(w.xz,uCamPos.xz); float k=uSea*smoothstep(400.,30.,d);
        w.y+=k*(sin(w.x*.09+uTime*.7)*.16+sin(w.z*.13-uTime*.9+w.x*.04)*.14);
        vW=w.xyz; vCl=cloudAt(w.xz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: COMMON + /* glsl */`
      varying vec3 vW; varying float vCl; uniform mat4 uReflM; uniform sampler2D tRefl,tRip; uniform float uReflS; uniform vec2 uRC,uRes;
      uniform vec3 uDeep,uShallow,uGlitCol,uFoamCol,uMoonDir,uMoonCol,uTrailCol; uniform vec4 uCvP[5]; uniform vec3 uCvQ[5]; uniform float uWave,uGlit,uReflK,uMirror,uTrail,uAlive,uMoonA,uSea;
      vec2 wn(vec2 p,float t){ // 噪声梯度
        return -vnd(p+t+.06).yz; }
      void main(){
        vec3 V=uCamPos-vW; float dist=length(V); V/=dist;
        vec2 p=vW.xz; float t=uTime;
        float near=smoothstep(260.,8.,dist), brk=0.; vec2 ru=(p-uRC)/${SPAN}.+.5; vec4 rp=vec4(0.,0.,0.,1.); bool inR=all(greaterThan(ru,vec2(.01)))&&all(lessThan(ru,vec2(.99))); if(inR){ rp=texture2D(tRip,ru); brk=smoothstep(.04,.75,1.-rp.a); }
        // 慢水：一片平得像镜子，一片细细地皱着，边界慢慢挪；波峰都横着，一道一道顺水推下来
        float mo=fbm(p*.018+vec2(0.,t*.02)), pat=smoothstep(.36,.62,mo), rough=mix(.34,1.18,pat);
        vec2 n=wn(p*vec2(.13,.34)+vec2(0.,t*.11),t*.11)*.50+(wn((p-uAir.zw*.05)*vec2(.42,1.15)+vec2(0.,t*.10),-t*.13)*.34*near+wn((p-uAir.zw*.075)*vec2(1.35,2.9)+vec2(0.,t*.2),t*.24)*.13*near*near)*rough;
        n*=vec2(.115,.17)*max(uWave,.55*brk)*(1.-uMirror*.94*(1.-.75*brk)); // 静水如镜，船过处碎开，再慢慢合拢
        n*=mix(.30,1.,smoothstep(190.,35.,dist)); // 越远越平
        // 风脚：一阵风贴着水面跑过去，先看见水皱起来，再听见草木响
        float gu=0.; if(uGust.y>.01&&dist<170.){ float gz=(p.y-uGust.x+p.x*.25)/12.; gu=exp(-gz*gz)*uGust.y*smoothstep(.25,.7,vn(p*vec2(.10,.16)+vec2(0.,t*.4)))*smoothstep(170.,110.,dist); if(gu>.01) n+=wn((p-uAir.zw*.28)*vec2(1.5,2.6),t*.5)*.030*gu; }
        // 雨点：格子里此起彼伏的小圆圈
        if(uRain>.01&&dist<70.){ float rk=smoothstep(46.,12.,dist)*min(uRain*1.4,1.); for(int k=0;k<3;k++){ vec2 q=p*(.95+float(k)*.37)+float(k)*17.3, id=floor(q); float h=h21(id+.5), tt=uTime*(.9+h*.5)+h*7.; float cyc=fract(tt), on=step(h21(id+floor(tt)*3.7),uRain*.85); vec2 c0=vec2(h21(id+floor(tt)+2.1),h21(id+floor(tt)+7.7))*.5+.25; vec2 dv=fract(q)-c0; float L=length(dv), R=cyc*.42; float wv=sin((L-R)*46.)*exp(-pow((L-R)*13.,2.))*(1.-cyc)*on; n+=dv/max(L,.02)*wv*.42*rk; } }
        if(inR){
          float e=1./${N}.; float hk=smoothstep(48.,18.,uCamPos.y); rp*=hk;
          vec2 g=vec2(texture2D(tRip,ru+vec2(e,0.)).r-texture2D(tRip,ru-vec2(e,0.)).r,texture2D(tRip,ru+vec2(0.,e)).r-texture2D(tRip,ru-vec2(0.,e)).r);
          n-=g*.9*hk*smoothstep(90.,15.,dist); }
        // 船舷贴水处：到水线的距离，与船身同一条曲线
        float hdd=99.; vec2 nh=vec2(0.); if(uHull.w>.5){ vec2 hd=p-uHull.xy; if(dot(hd,hd)<34.){ vec2 fw=-vec2(sin(uHull.z),cos(uHull.z)), sd=vec2(-fw.y,fw.x); float lz=dot(hd,fw), lx=dot(hd,sd), at=min(abs(lz)/4.,1.), kl=-.32+.62*pow(at,3.2), k=clamp((uDraft-kl)/(.74+.62*(pow(at,2.6)-pow(at,3.2))),0.,1.), s=pow(k,.435);
          hdd=max(abs(lx)-(.98*pow(max(0.,1.-pow(at,2.8)),.62)+.05)*sin(s*1.5708)*(1.+.05*s),0.)+max(abs(lz)-3.4,0.);
          float go=uHull.w-1.; nh=(sd*sign(lx)*sin(hdd*21.-t*2.6+sin(lz*1.7+t)*.9)+fw*sin(lz*4.6+t*3.*go)*.35)*exp(-hdd*3.4)*(.026+.05*go); } }
        // 钟声涟漪
        float pu=0.; for(int i=0;i<4;i++){ float w=uPulse[i].w; if(w>.001){ vec2 dv=p-uPulse[i].xy; float L=length(dv),d=L-uPulse[i].z; float k=w*exp(-d*d*.03); pu+=k; n+=dv/max(L,.1)*k*sin(d*1.1)*.22; } }
        vec3 N3=normalize(vec3(n.x,1.,n.y));
        /* 倒影隔一帧才重画：照眼下的视线去取，取的是岸上那么远的东西，不是水面这一点，没重画的那帧才不会慢半拍 */ vec3 mc=vec3(uCamPos.x,-uCamPos.y,uCamPos.z); vec4 vP=uReflM*vec4(mc+(vec3(vW.x,-vW.y,vW.z)-mc)*(1.+18./dist),1.);
        vec2 su=vP.xy/vP.w*.5+.5;
        vec2 off=vec2(-n.x,n.y)*vec2(.42,1.30)*(.35+.65*smoothstep(0.,40.,dist)); off+=vec2(-nh.x,nh.y)*.07; /* 贴舷的细纹只轻轻推一下倒影，不去折灯光 */
        vec2 ruv=abs(su+off); ruv=clamp(1.-abs(1.-ruv),.002,.998);
        vec3 refl=texture2D(tRefl,ruv*uReflS).rgb;
        float bl=.0030+.013*uWave*(1.-uMirror)*rough; refl=refl*.5+.25*(texture2D(tRefl,clamp(ruv+vec2(0.,bl),.002,.998)*uReflS).rgb+texture2D(tRefl,clamp(ruv-vec2(0.,bl*.7),.002,.998)*uReflS).rgb);
        float fr=pow(1.-max(dot(V,N3),0.),4.); fr=mix(.10,1.,fr); fr=mix(fr,1.,uMirror*.86)*uReflK;
        vec3 body=mix(uDeep,uShallow,/* mo：墨色浓淡 */smoothstep(.3,.75,mo)*.7);
        vec2 wob=vec2(sin(p.y*1.7+t*1.1+sin(p.x*.9-t*.6)*1.3),sin(p.x*1.9-t*.9+sin(p.y*1.1+t*.7)*1.2))*.13*(.45+.55*uWave)*(1.-uMirror*.7)+n*.55; float sh=dist<90.?shadowSoft(vW,wob):shadowAt(vW,vec3(0.,1.,0.));
        // 船底贴水的一圈柔影，同样随波轻晃
        if(uHull.w>.5){ vec2 hd=p+wob*.8-uHull.xy, fw=-vec2(sin(uHull.z),cos(uHull.z)); float lz=dot(hd,fw), lx=abs(dot(hd,vec2(-fw.y,fw.x))), hw0=.95*sqrt(max(0.,1.-pow(min(abs(lz)/4.1,1.),2.4))), dd=max(lx-hw0,0.)+max(abs(lz)-4.,0.); sh*=1.-.5*smoothstep(1.1,0.,dd); body*=1.-.35*smoothstep(.8,0.,dd); } sh*=vCl;
         body*=(uAmbCol+uLightCol*.35*sh)*1.1*(.62+.38*sh); refl*=.90+.10*min(sh,1.5); refl+=uFlash*vec3(.10,.12,.17);
        { float su=smoothstep(.46,.0,hdd); body=mix(body,vec3(.115,.072,.045)*(uAmbCol+uLightCol*.5*sh),su*su*.72); fr*=1.-.55*su; } // 水下的船身，越深越隐在水色里
        body+=mix(uShallow,vec3(1.),.2)*pointLights(vW,vec3(0.,1.,0.))*.32;
        vec3 cv=caveT(vW); if(cv.y>.01){ /* 洞里的水有自己的颜色，不跟着洞外的阴晴发灰：浅处见底，泛着沙色的青；往深里是碧，最深处是湖蓝。天窗底下透亮，暗处沉下去 */
          vec3 day=uAmbCol+uLightCol*.7; float lum=dot(day,vec3(.3,.6,.1)), dp=texture2D(tCave,(p-uCv.xy)*uCv.zw).a+(mo-.5)*.14; vec3 w=mix(vec3(.17,.31,.25),vec3(.022,.30,.34),smoothstep(.06,.42,dp)); w=mix(w,vec3(.005,.125,.33),smoothstep(.42,.9,dp));
          // 每一段有每一段的水：入口是翡翠，石幔厅渗了矿，是茶色琥珀；地下星河近黑带一点紫；天坑底下是乳绿，出口清得见沙。湖蓝只留在天窗底下那一潭
          vec2 cq=(p-uCv.xy)*uCv.zw; for(int i=0;i<5;i++){ vec2 dq=(cq-uCvP[i].xy)/uCv.zw; float k=exp(-dot(dq,dq)/(uCvP[i].z*uCvP[i].z))*uCvP[i].w; vec3 wc=uCvQ[i]; w=mix(w,wc*mix(1.45,.72,dp),k); }
          float cs=vn(p*1.5+n*3.+t*.22); w*=1.+.5*smoothstep(.5,.85,cs)*cv.x*(1.-.6*dp); w=mix(w,w*vec3(2.2,1.22,.84)+vec3(.006,.02,.01),cv.x*.8); vec3 lit=w*lum*(.13+1.25*cv.x)*mix(1.,.62+.38*sh,cv.x);
          body=mix(body*mix(1.,cv.x,cv.y),lit,cv.z*.94); body+=(w*.5+vec3(.02,.05,.05))*pointLights(vW,vec3(0.,1.,0.))*cv.y; refl=mix(refl,min(refl,day*(.22+1.6*cv.x)+refl*.12)*mix(vec3(1.),vec3(.72,.95,1.04),.8),cv.z); fr*=1.-cv.z*(.16+.34*cv.x); }
        vec3 c=mix(body,refl,clamp(fr,0.,1.));
        // 月光碎金：以高频法线求镜面
        vec3 H0=normalize(V+uMoonDir); if(uGlit>.01&&H0.y>.70){ /* 离日月的倒影太远，碎金落不到，不必算 */
          vec2 hn=n*1.5+wn(p*vec2(1.1,2.6)+vec2(0.,t*.5),t*.4)*.075*near+wn(p*vec2(.22,.8),t*.3)*.10;
          vec3 H=H0; vec3 gn=normalize(vec3(hn.x,1.,hn.y)); float s=pow(max(dot(gn,H),0.),260.)*1.5+pow(max(dot(gn,H),0.),50.)*.12;
          s=s/(1.+s*1.1*uNight); c+=uGlitCol*s*sh*uGlit*cv.x*uMoonA*mix(1.,.62,uNight)*smoothstep(-.03,.06,uMoonDir.y); }
        // 点光碎影
        /* 灯在船里，船舷挡着：近舷处照不到，越往外越显，被水纹揉成一片片碎金 */ if(uNight>.02){ float nk=smoothstep(.02,.09,uNight); vec2 gn2=n*2.2+wn(p*vec2(1.5,3.4)+vec2(0.,t*.6),t*.5)*.055*near; float own=smoothstep(.10,1.5,hdd), fk=.45+.75*smoothstep(.35,.75,vn(p*vec2(1.2,4.2)+vec2(t*.25,t*.5)));
        for(int i=0;i<${6};i++){ vec3 L=uPL[i].xyz-vW; float d2=dot(L,L); vec3 H=normalize(V+normalize(L)); float s=pow(max(dot(normalize(vec3(gn2.x,1.,gn2.y)),H),0.),120.); c+=uPC[i]*s*.85*fk*nk*mix(own,1.,smoothstep(30.,60.,dot(uPL[i].xz-uHull.xy,uPL[i].xz-uHull.xy)))/(1.+d2*.006); } }
        if(rp.b>.03){ float fo=smoothstep(.10,.9,rp.b)*(.3+.7*vn(p*4.+t)); c+=uFoamCol*(uAmbCol+uLightCol*.5)*fo*.17; c+=uTrailCol*smoothstep(.03,1.,rp.b)*uTrail*(.5+.7*vn(p*3.-t)); }
        if(hdd<.034) c+=uFoamCol*(uAmbCol+uLightCol*.5)*smoothstep(.034,.006,hdd)*smoothstep(.42,.75,vn(p*5.+t*.5))*.085; // 水线上断续的一丝亮
        c*=1.-.13*gu; c+=uPulseCol*pu*.17;
        // 灵息：水下微光
        if(uAlive>.01){ float a=smoothstep(.62,.95,vn(p*.5+t*.12)*vn(p*1.3-t*.2)*1.9); c+=uTrailCol*a*uAlive*near; }
        gl_FragColor=vec4(applyFog(c,vec3(vW.x,vW.y,vW.z)),0.);
      }` });
    const geo = new THREE.PlaneGeometry(2400, 2400, 160, 160); geo.rotateX(-Math.PI / 2);
    // 中心加密
    const P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const f = v => Math.sign(v) * Math.pow(Math.abs(v) / 1200, 2.2) * 1200; P.setX(i, f(P.getX(i))); P.setZ(i, f(P.getZ(i))); }
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 0.5; engine.scene.add(this.mesh);
    engine.hideInRefl.push(this.mesh); this.mesh.layers.set(1);
    engine.preRender.push(e => this.step(e));
  }
  drop(x, z, r = 0.6, s = 0.25) { if (this.drops.length < 40) this.drops.push([x, z, r, s]); }
  update(dt, cx, cz) {
    this.acc = Math.min(this.acc + dt, 0.05);
    this.next = [cx, cz];
    this.mesh.position.set(Math.round(cx / 4) * 4, 0, Math.round(cz / 4) * 4);
  }
  step(e) {
    this.u.tRefl.value = e.refl.texture;
    let n = 0; const cell = SPAN / N;
    while (this.acc >= 1 / 60 && n < 3) {
      this.acc -= 1 / 60; n++;
      const nx = Math.round(this.next[0] / cell) * cell, nz = Math.round(this.next[1] / cell) * cell;
      this.sim.uniforms.uShift.value.set((nx - this.center.x) / SPAN, (nz - this.center.y) / SPAN);
      this.center.set(nx, nz);
      const D = this.sim.uniforms.uDrops.value; for (let i = 0; i < 10; i++) { const d = this.drops.shift(); if (d) D[i].set(d[0], d[1], d[2], d[3]); else D[i].set(0, 0, 1, 0); }
      this.sim.uniforms.t.value = this.a.texture; e.pass(this.sim, this.b); [this.a, this.b] = [this.b, this.a];
    }
    this.u.tRip.value = this.a.texture;
  }
  clear(e) { for (const t of [this.a, this.b]) { e.renderer.setRenderTarget(t); e.renderer.clear(); } }
}
