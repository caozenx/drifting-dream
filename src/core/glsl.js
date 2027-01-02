import * as THREE from 'three';

const col = h => ({ value: new THREE.Color(h) });
export const NL = 6;
/** 噪声查找图：把 512×512 个格点的随机数预先算好，一个像素里存同一格的四个角。
 *  着色器取一次就够，不必每次现算四回哈希；插值仍由着色器做，画面不变 */
const noiseTex = (() => { const N = 512, fr = x => x - Math.floor(x), H = new Uint8Array(N * N), D = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = fr(x * 123.34), b = fr(y * 456.21); const k = a * (a + 45.32) + b * (b + 45.32); a += k; b += k; H[y * N + x] = Math.round(fr(a * b) * 255); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, x1 = (x + 1) % N, y1 = (y + 1) % N; D[i] = H[y * N + x]; D[i + 1] = H[y * N + x1]; D[i + 2] = H[y1 * N + x]; D[i + 3] = H[y1 * N + x1]; }
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; })();

/** 全局共享 uniform —— 所有材质引用同一对象，改一处即全局生效 */
export const G = {
  tNz: { value: noiseTex },
  uTime: { value: 0 },
  uSkyTop: col('#1a2744'), uSkyMid: col('#4a5a80'), uSkyLow: col('#c8a8a0'),
  uMidH: { value: 0.3 },
  uSunDir: { value: new THREE.Vector3(0, 0.2, -1).normalize() },
  uSunCol: col('#fff0d8'), uGlow: { value: 1 },
  uLightDir: { value: new THREE.Vector3(0.3, 0.6, -0.6).normalize() },
  uLightCol: col('#ffffff'), uAmbCol: col('#8090b0'), uGndCol: col('#303848'),
  uFogD: { value: 0.004 }, uMistH: { value: 9 }, uMistA: { value: 0.6 },
  uReflM: { value: new THREE.Matrix4() }, uSnow: { value: 0 }, uFrost: { value: 0 }, uWind: { value: 1 },
  uReflS: { value: 1 }, // 倒影只用画布的几成
  uClip: { value: 0 }, // 0 主画面 1 倒影 2 投影
  uNear: { value: 1 }, uRain: { value: 0 }, uWet: { value: 0 }, uFlash: { value: 0 }, uNight: { value: 0 }, uBud: { value: new THREE.Vector4(0, -999, 0, 0) }, uAlpen: { value: new THREE.Vector3(200, 0, 0) /* 日照金山：光照到多低、多浓、由红转金几分 */ }, uHush: { value: new THREE.Vector3(0, 0, 0) /* 熄灯的一段：中心 z、半长、几分暗 */ }, uGust: { value: new THREE.Vector2(0, 0) }, uAir: { value: new THREE.Vector4(1, 0, 0, 0) }, uAirK: { value: 0.3 }, /* 风：往哪儿吹(x,z)，已经吹过多远(z,w)；多大 */ uSync: { value: 0 }, uBeat: { value: 0 }, uPB: { value: new THREE.Vector4(0, 0, 0, 1e9) }, uRoof: { value: 0 }, uDamp: { value: 0 }, /* 船上与人身上：积了多厚的雪、湿到几分 */ uCloudS: { value: new THREE.Vector3(0, 0, 0) }, uBeam: { value: new THREE.Vector4(0, 0, 14, 0) }, uFar: { value: 330 }, uMan: { value: new THREE.Vector4(0, 0, 0, 0) }, uMan2: { value: new THREE.Vector4(0, 0, 0, 1.24) }, uMan3: { value: new THREE.Vector4(0, 0, 0.88, 0) }, uOwn: { value: 1 }, uLate: { value: 0 }, uFogC: { value: new THREE.Vector4(0.5, 0, 0.2, 0) }, uCurt: { value: new THREE.Vector3(0, 0, 0.3) }, uDuck: { value: new THREE.Vector4() }, uDuck2: { value: new THREE.Vector4() }, uPan: { value: new THREE.Vector4() }, uPan2: { value: new THREE.Vector4() }, uDraft: { value: 0.05 }, uHull: { value: new THREE.Vector4(1e5, 1e5, 0, 0) }, uShB: { value: new THREE.Vector3(1e5, 1e5, 0) }, uTrk: { value: Array.from({ length: 14 }, () => new THREE.Vector3(1e5, 1e5, -99)) }, /* 船：x,z,航向,1=在水上 */
  tShadow: { value: null }, uShM: { value: new THREE.Matrix4() }, uShA: { value: 0 }, uShPx: { value: 1 / 2048 },
  uPL: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uPC: { value: Array.from({ length: NL }, () => new THREE.Color(0, 0, 0)) },
  uPulse: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -1, 0)) }, // x,z,半径,强度
  uPulseCol: col('#ffdca0'),
  uInkCol: col('#141a26'),
  uCamPos: { value: new THREE.Vector3() }, tCave: { value: null }, uCv: { value: new THREE.Vector4() }, uCvOn: { value: 0 }, uQtr: { value: new THREE.Vector4() }, // 山腹水道里的天光
};

export const NOISE = /* glsl */`
uniform highp sampler2D tNz;
float h21(vec2 p){ p=mod(p,512.); p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p=mod(p,1024.); p=fract(p*.1031); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  vec4 h=texture2D(tNz,(i+.5)/512.); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
/* 值与坡度一次取齐：省得为了求起伏再多取几回 */
vec3 vnd(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),d=6.*f*(1.-f); vec4 h=texture2D(tNz,(i+.5)/512.); float a=mix(h.x,h.y,u.x),b=mix(h.z,h.w,u.x); return vec3(mix(a,b,u.y),d.x*mix(h.y-h.x,h.w-h.z,u.y),d.y*(b-a)); }
float fbm(vec2 p){ float a=.5,s=0.; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<4;i++){ s+=a*vn(p); p=m*p; a*=.5; } return s; }
`;

export const COMMON = /* glsl */`
precision highp float;
uniform float uNear,uTime,uMidH,uGlow,uFogD,uMistH,uMistA,uSnow,uFrost,uWind,uClip,uRain,uWet,uFlash,uShA,uShPx,uNight,uFar,uOwn,uLate,uSync,uBeat,uRoof,uDamp,uAirK; uniform vec4 uAir,uPB; uniform vec2 uGust; uniform vec3 uCloudS; uniform vec4 uBeam; uniform vec4 uFogC; uniform vec3 uCurt;
uniform highp sampler2D tShadow; uniform mat4 uShM;
uniform vec3 uSkyTop,uSkyMid,uSkyLow,uSunDir,uSunCol,uLightDir,uLightCol,uAmbCol,uGndCol,uPulseCol,uInkCol,uCamPos;
uniform vec4 uBud; uniform vec3 uHush,uAlpen; uniform float uDraft; uniform vec4 uHull,uDuck,uDuck2,uPan,uPan2; uniform vec3 uShB; uniform vec3 uTrk[14]; uniform vec4 uPL[${NL}]; uniform vec3 uPC[${NL}]; uniform vec4 uPulse[4];
${NOISE}
// 水面上的叶与花给船让路：o 为它的位置，r 为半径。船头前两三米开始往两边让，船尾过后慢慢合拢
/* 船身让开整片叶子（连同起伏的叶边）；正对中线的压到船底下去，转弯时才不会从一侧跳到另一侧。
   船尾过去以后沿着真正走过的路（uTrk：x,z,何时）慢慢回来，快慢各不相同 */
struct Hull { vec2 pu; float sk; float age; float lx; vec2 rt; vec2 fw; float lz; float e; };
Hull hullAt(vec2 o,float r){
  vec2 d=o-uHull.xy, fw=-vec2(sin(uHull.z),cos(uHull.z)); Hull H=Hull(vec2(0.),0.,99.,99.,vec2(-fw.y,fw.x),fw,dot(d,fw),0.); if(r<0.||uHull.w<.5||dot(d,d)>2300.) return H; /* r<0：盆里的，不归河管 */
  H.lx=dot(d,H.rt); float e=0.;
  if(H.lz>-3.4){ H.age=0.; e=smoothstep(5.2+r*1.1,3.2+r*.6,H.lz); }
  else { float best=36.; for(int i=0;i<13;i++){ vec2 a=uTrk[i].xy, ab=uTrk[i+1].xy-a; float L2=dot(ab,ab); if(L2<.01) continue; float t=clamp(dot(o-a,ab)/L2,0.,1.); vec2 q=o-a-ab*t; float dd=dot(q,q); if(dd<best){ best=dd; vec2 f=-ab/sqrt(L2); H.fw=f; H.rt=vec2(-f.y,f.x); H.lx=dot(q,H.rt); H.age=uTime-mix(uTrk[i].z,uTrk[i+1].z,t); } }
    if(best>=36.) return H; float T=4.6+3.4*fract(sin(dot(o,vec2(12.9,78.2)))*437.5), k=clamp((H.age-.25)/T,0.,1.); e=1.-k*k*(3.-2.*k); }
  float c=clamp(H.lx/.3,-1.,1.); H.pu=H.rt*c*max((1.24+r*1.1)*e-abs(H.lx),0.); H.sk=(1.-c*c)*e; H.e=e; return H; }
// 荷的杆：根在泥里不动，风和船推着上头走。L=(晃动x,z, 离船多近要让, 高)
vec2 leanOf(vec2 o,vec4 L,Hull H){ if(L.z<0.) o=vec2(L.z*3.,0.); /* 盆栽跟着船走，摇摆的节拍不能跟着位置变 */ float h=L.w, ph=o.x*1.7+o.y*2.3; float r1=fract(ph*.3713), r2=fract(ph*.7317), om=.55+.45*r1-.06*h; /* 各朵各的快慢和幅度：高的慢而开，矮的短而轻 */ vec2 g=vec2(sin(uTime*om+ph)+.35*sin(uTime*om*1.7+ph*2.),.7*sin(uTime*om*.83+ph*1.3))*.042*(.35+.9*uAirK)*(.35+h*.6)*(.55+.9*r2); g+=L.xy*(.3+.25*h)+uAir.xy*(uAirK*(.05+.10*h)*(.6+.8*r1)+.10*h*exp(-pow((o.y-uGust.x+o.x*.25)/16.,2.))*uGust.y);
  if(H.age>30.) return g; float near=smoothstep(3.4,.6,abs(H.lx)), fr=fract(ph*.37); /* 立起来以后再悠悠晃两三下 */ float w=smoothstep(1.2,4.2,H.age)*exp(-max(H.age-4.,0.)*.26)*near, a=H.age*(1.15+.45*fr)+ph;
  g+=H.pu+H.rt*(.17*sin(a)*w)+H.fw*(.08*cos(a*.83)*w+.18*(H.age>0.?exp(-H.age*.8):smoothstep(4.,0.,abs(H.lz-1.)))*near*clamp(uHull.w-1.,0.,1.)); return g; }
float bendT(float y,float h){ float f=clamp((y+1.5)/(h+1.5),0.,1.); return f*mix(f,1.,.35); }
void bendTip(inout vec3 w,inout vec3 n,vec3 o,vec4 L){ Hull U=hullAt(o.xz,L.z); float sk=U.sk*(L.w+1.1); w.y-=sk; o.y-=sk; vec2 d=leanOf(o.xz,L,U); float l=length(d), H=L.w+1.5; if(l<1e-4) return; vec2 u=d/l; float a=min(l*1.35/H,.95), c=cos(a), s=sin(a); vec3 k=vec3(u.y,0.,-u.x), v=w-o; v=v*c+cross(k,v)*s+k*dot(k,v)*(1.-c); n=n*c+cross(k,n)*s+k*dot(k,n)*(1.-c); w=o+v+vec3(d.x,-min(l*l*.5/H,L.w*.55),d.y); }
void bendStem(inout vec3 w,inout vec3 n,vec3 o,vec4 L){ Hull U=hullAt(o.xz,L.z); vec2 d=leanOf(o.xz,L,U); float H=L.w+1.5, f=bendT(w.y,L.w), q=clamp((w.y+1.5)/H,0.,1.), l=length(d); float ph=o.x*5.1+o.z*3.7; w.xz+=d*f+vec2(sin(ph),cos(ph))*.11*L.w*q*(1.-q); w.y-=min(l*l*.5/H,L.w*.55)*f*q+U.sk*(L.w+1.1)*f; n.y-=dot(n.xz,d)*1.2/H*q; n=normalize(n); }
uniform sampler2D tCave; uniform vec4 uCv; uniform float uCvOn; uniform vec4 uQtr;
// 山腹水道里各处见得到多少天光（x）、是不是在洞里（y）、水有多碧（z）；外头一律 (1,0,0)
/* 人挑的季节：草木按本来的颜色换装。绿的入秋转黄转红、入冬枯褐；红叶到了春夏是绿的；花夏天落成叶 */
vec3 seaF(vec3 c,vec2 p){ float W=uQtr.x+uQtr.y+uQtr.z+uQtr.w; if(W<.003) return c; float mx=max(c.r,max(c.g,c.b))+1e-4; vec3 q=c/mx; float gr=smoothstep(.03,.18,q.g-max(q.r,q.b)), bg=smoothstep(0.,.05,q.b-q.g), rd=smoothstep(.35,.65,q.r-q.g)*(1.-bg), pk=bg*smoothstep(.1,.3,q.r-q.g), h=vn(p*.11)*.65+vn(p*.9+4.)*.35;
  vec3 o=c*(1.-W); o+=uQtr.x*mix(mix(c,vec3(.66,1.,.26)*mx*1.12,gr*.5),vec3(.52,1.,.20)*mx*.52,rd); o+=uQtr.y*mix(mix(mix(c,c*vec3(.74,.98,.78),gr),vec3(.36,1.,.22)*mx*.34,rd),vec3(.38,1.,.22)*mx*.24,pk);
  o+=uQtr.z*mix(mix(c,mix(vec3(1.,.66,.14),vec3(1.,.30,.05),smoothstep(.35,.7,h))*mx*1.45,gr*.88),vec3(1.,.52,.12)*mx*.42,pk); o+=uQtr.w*mix(mix(c,vec3(1.,.84,.56)*mx*.55,gr*.8),vec3(1.,.66,.42)*mx*.30,rd); return o; }
/* 云影：大片的暗慢慢移过山坡和水面；云开一线时，远处一小块地方亮起来。在顶点上算，不添每个像素的活 */
float cloudAt(vec2 p){ float l=1.; if(uCloudS.z>.01){ vec2 q=p*.0105+uCloudS.xy; vec2 r=q*3.1+1.3*sin(q.yx*2.3+vec2(.7,2.1)); l=1.-uCloudS.z*smoothstep(-.05,.75,sin(r.x)*sin(r.y)+.28*sin(r.x*1.9+r.y*2.3)); } if(uBeam.w>.005){ float d=distance(p,uBeam.xy)/uBeam.z; l=mix(l,1.75,uBeam.w*smoothstep(1.,.3,d)); } return l; }
float gCl=1.;
vec3 caveT(vec3 w){ if(uCvOn<.5) return vec3(1.,0.,0.); vec2 q=(w.xz-uCv.xy)*uCv.zw; if(min(q.x,q.y)<0.||max(q.x,q.y)>1.) return vec3(1.,0.,0.); vec3 t=texture2D(tCave,q).rgb; float k=step(w.y,t.g*32.)*smoothstep(0.,.10,t.g); return vec3(mix(1.,t.r,k),k,t.b*k); }
float caveL(vec3 w){ return caveT(w).x; }
vec3 skyBase(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uSkyLow,uSkyMid,smoothstep(0.,uMidH,h));
  c=mix(c,uSkyTop,smoothstep(uMidH*.55,.85,h));
  float s=max(dot(d,uSunDir),0.);
  c+=uSunCol*(pow(s,6.)*.08+pow(s,40.)*.13)*uGlow;
  return c;
}
// 远处先看见的雨幕：天边斜斜垂下来的一片灰，uCurt = 浓淡、方位、宽窄
vec3 curtain(vec3 c,vec3 d){
  float az=atan(d.x,-d.z)-uCurt.y+d.y*.32, w=exp(-az*az/(uCurt.z*uCurt.z));
  float st=.80+.14*vn(vec2(az*22.+uTime*.05,d.y*3.+uTime*.12))-.20*vn(vec2(az*6.,uTime*.03+3.));
  return mix(c,mix(uSkyMid,uAmbCol,.6)*.66,clamp(uCurt.x*w*st*smoothstep(-.02,.03,d.y)*smoothstep(.40,.06,d.y),0.,.85));
}
vec3 applyFog(vec3 c,vec3 wp){
  vec3 v=wp-uCamPos; float d=length(v); v/=max(d,.001);
  // 雾有浓有淡：成片地飘（uFogC.x），近处留一圈清楚（.y），远山腰里另有几缕（.z）
  float hy=max(wp.y,0.), n=smoothstep(.22,.78,vn(wp.xz*.023-uAir.zw*.0042+uTime*.004+hy*.045)), P=uFogC.x;
  float f=1.-exp(-max(d-uFogC.y,0.)*uFogD*mix(1.,.35+1.25*n,P));
  float m=exp(-hy/(uMistH*mix(1.,.45+.95*n,P)))*smoothstep(25.,190.,d)*uMistA*mix(1.,.5+.62*n,P);
  float w=P*n*exp(-hy*.55)*smoothstep(12.+uFogC.y,52.+uFogC.y,d)*uMistA*.5;
  f=clamp(1.-(1.-f)*(1.-m)*(1.-w),0.,1.);
  float hv=smoothstep(.003,.011,uFogD); f=min(f,1.-.17*hv); /* 雾再浓也留一层淡影，岸和树不至于整片化没 */
#ifdef FAR
  { float az=atan(v.x,-v.z), q=vn(vec2(az*5.+uTime*.007,hy*.030-uTime*.004))*.62+vn(vec2(az*13.-uTime*.011,hy*.075+4.))*.38;
    f=1.-(1.-f)*(1.-uFogC.z*smoothstep(.34,.66,q+.34*exp(-hy/34.)-.10*smoothstep(30.,110.,hy)));
    { float ft=smoothstep(120.,330.,d)*(1.-smoothstep(.0,1.,hy/(14.+d*.085))); f=1.-(1.-f)*(1.-ft); } /* 山脚整个化进天边那片雾色：不然山底齐齐断在地平线上，后头亮的雾气就成了一道白条 */
    // 雨后，山谷里一团一团的云气慢慢升起来
    if(uFogC.w>.01){ float up=uTime*.045, k=vn(vec2(az*7.+3.,hy*.034-up))*.6+vn(vec2(az*17.,hy*.08-up*1.7))*.4; f=max(f,uFogC.w*smoothstep(.36,.60,k)*smoothstep(150.,30.,hy)); } }
#else
  f=max(f,smoothstep(uFar*.5,uFar*.8,d));
#endif
  vec3 fd=normalize(vec3(v.x,max(v.y,0.)*.6+.015,v.z));
  vec3 sk=skyBase(fd);
#ifdef FAR
  sk=mix(sk,skyBase(normalize(vec3(v.x,max(v.y,0.)+.004,v.z))),smoothstep(.45,.95,f)); /* 雾盖得住的远山，就和它身后那片天一个颜色，不留一道比天还亮的边 */
#endif
#ifdef WF
  sk*=mix(vec3(1.),vec3(.80,.85,.89),hv*(1.-smoothstep(150.,520.,d))); // 雾里的远水比天沉一点、冷一点，水和岸才分得开
#endif
  if(uCvOn>.5){ vec3 cv=caveT(wp); f*=1.-.75*cv.y; sk*=cv.x; }
  vec3 o=mix(c,sk,f);
#ifdef FAR
  if(uCurt.x>.01) o=curtain(o,v);
#endif
  return o;
}
// 投影：旋转泊松采样的软阴影
#ifdef attribute
float shadowAt(vec3 wp,vec3 n){ return 1.; }
float shadowSoft(vec3 wp,vec2 wob){ return 1.; }
#else
// 影子图隔帧才画一次，船却每帧在走：船身近旁的点先退回到画影子图那一刻的位置再查，影子便始终贴着船
vec3 shBack(vec3 wp){ vec2 d=wp.xz-uHull.xy; float k=smoothstep(9.,6.,length(d)); if(k<=0.) return wp; float c=cos(uShB.z),s=sin(uShB.z); vec2 o=uShB.xy+vec2(c*d.x+s*d.y,-s*d.x+c*d.y); return vec3(mix(wp.xz,o,k),wp.y).xzy; }
// 水面专用：边缘更软，随波推移变形
float shadowSoft(vec3 wp,vec2 wob){
  if(uShA<.01||uClip>.5) return 1.;
  vec3 w0=shBack(wp); w0.xz+=wob; vec4 q=uShM*vec4(w0,1.); vec3 s=q.xyz*.5+.5; vec2 e=abs(s.xy-.5); float edge=smoothstep(.5,.40,max(e.x,e.y)); if(edge<=0.||s.z>1.) return 1.;
  float k=0.; vec2 P=uShPx*vec2(3.2); float N=dot(wp-uCamPos,wp-uCamPos)>1000.?4.:8.; /* 三十米外柔边已不到一个像素 */ for(int i=0;i<8;i++){ if(float(i)>=N) break; float a=float(i)*2.39996, r=sqrt((float(i)+.5)/8.); k+=smoothstep(-.0004,.0012,texture2D(tShadow,s.xy+vec2(cos(a),sin(a))*r*P).r-s.z+.0009); }
  return 1.-(1.-k/N)*edge*uShA; }
float shadowAt(vec3 wp,vec3 n){
  if(uShA<.01||uClip>.5) return 1.;
  wp=shBack(wp);
  vec4 q=uShM*vec4(wp+n*.10,1.); vec3 s=q.xyz*.5+.5; vec2 e=abs(s.xy-.5); float edge=smoothstep(.5,.40,max(e.x,e.y)); if(edge<=0.||s.z>1.) return 1.;
  float a=6.2831*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))); vec2 r=vec2(cos(a),sin(a))*uShPx; mat2 R=mat2(r.x,r.y,-r.y,r.x); float k=0.,b=.0009;
  k+=step(s.z-b,texture2D(tShadow,s.xy+R*vec2(.4,.1)).r); k+=step(s.z-b,texture2D(tShadow,s.xy+R*vec2(-.7,1.1)).r); k+=step(s.z-b,texture2D(tShadow,s.xy+R*vec2(1.6,-.8)).r);
#ifdef LEAF
  k*=2.; // 叶子本就细碎，查三处就够
#else
  k+=step(s.z-b,texture2D(tShadow,s.xy+R*vec2(-1.5,-1.3)).r); k+=step(s.z-b,texture2D(tShadow,s.xy+R*vec2(.6,2.3)).r); k+=step(s.z-b,texture2D(tShadow,s.xy+R*vec2(-2.4,.3)).r);
#endif
  return 1.-(1.-k/6.)*edge*uShA; }
#endif
float pulseAt(vec2 xz){
  float s=0.;
  for(int i=0;i<4;i++){ float w=uPulse[i].w; if(w>0.001){ float d=distance(xz,uPulse[i].xy)-uPulse[i].z; s+=w*exp(-d*d*.012); } }
  return s;
}
vec3 pointLights(vec3 wp,vec3 n){
  vec3 s=vec3(0.);
#ifdef FAR
  return s; /* 远山照不到灯 */
#endif
  if(uNight<.02) return s; { vec3 q=wp-uPB.xyz; if(dot(q,q)>uPB.w) return s; } /* 灯都照不到的地方不必一盏盏算 */
  for(int i=0;i<${NL};i++){ vec3 l=uPL[i].xyz-wp; float d2=dot(l,l); float r=uPL[i].w; float u=d2/(r*r); float a=1./(1.+u); a*=a*max(0.,1.-u/49.);
    s+=uPC[i]*a*(.35+.65*max(dot(n,normalize(l)),0.)); }
  return s/(1.+.55*max(s.r,max(s.g,s.b)))*(1.-.55*uSnow);
}
// snowA≥2 表示哑光（竹篾、布、草），不带任何镜面
// lp、ln：物体自己的坐标。纹理与积雪跟着物体走，船动时花纹不会在船上滑
float gSh=1.; /* 刚算过的投影，后头要用时不必再查一遍 */
vec3 inkLightL(vec3 base,vec3 n,vec3 wp,vec3 lp,vec3 ln,float stroke,float snowA){
  float matte=step(1.5,snowA); snowA-=2.*matte; float deep=step(1.5,snowA); snowA-=2.*deep; /* ≥4：篾与旧布，吸光，雪天也不映天色 */ float gloss=(1.-matte)*(1.-uSnow*.92);
  float dc=distance(wp,uCamPos), nr=smoothstep(55.,12.,dc);
  // 近处细节：沿法线主轴投影的细纹，给木、石、土以颗粒和起伏
#ifdef HULL
  float wood=step(1.5,stroke), alongZ=step(3.5,stroke); stroke-=2.*wood+2.*alongZ; /* 船上的木头：纹理顺着木料走 */
  if(wood>.5&&uClip<.5){ vec3 an=abs(ln); float top=step(.6,an.y)*(1.-alongZ), id=floor((lp.z+2.75)/.205+.5); float u=mix(mix(lp.y*1.1+lp.x*.25,lp.x,step(.6,an.y)),lp.z,top), a=mix(lp.z,lp.x+id*3.7,top);
    float wv=vn(vec2(u*4.+id*top*1.7,a*.8)); vec3 h=vnd(vec2(u*64.+wv*9.,a*2.2+wv)); float ring=.5+.5*sin((u*30.+wv*8.+h.x*.9)*3.1); /* 年轮被刨开成一道道水波纹，深浅相间 */
    base*=mix(vec3(1.),mix(vec3(.70,.64,.59),vec3(1.17,1.12,1.05),h.x*.62+ring*.38),.35+.65*nr); float g=-(h.y*.26+cos((u*30.+wv*8.+h.x*.9)*3.1)*.07)*nr; n=normalize(n+mix(vec3(0.,g,0.),vec3(0.,0.,g),top)); }
  else
#endif
#if !defined(LEAF)&&!defined(SLIM)
  if(nr>.01&&uClip<.5){ vec3 an=abs(ln); vec2 tp=an.y>.6?lp.xz:(an.x>an.z?lp.zy:lp.xy);

#ifdef ROCK
    vec3 h1=vnd(tp*9.), h2=vec3(.5,-h1.zy*.5); /* 崖面自己有岩层和裂隙，这里少取一次 */
#else
    vec3 h1=vnd(tp*7.), h2=vnd(tp*19.);
#endif
    float h0=h1.x+.5*h2.x; vec2 g=-(h1.yz*.205+h2.yz*.19)*(.5+1.3*stroke)*nr; n=normalize(n+(an.y>.6?vec3(g.x,0.,g.y):(an.x>an.z?vec3(0.,g.y,g.x):vec3(g.x,g.y,0.)))); base*=1.+(h0-.75)*.34*nr*(.4+stroke); }
#endif
  // 皴法：沿坡面拉伸的噪声 → 墨线
#ifdef GROUND
  vec2 sp=mat2(.8,.6,-.6,.8)*lp.xz*.62; /* 平地上没有高低可顺，改成一团团的深浅，不然会拉成平行的长道 */
#else
  vec2 sp=vec2(dot(lp,vec3(.8,.0,.6)),lp.y*.35);
#endif
  stroke*=smoothstep(260.,40.,dc)*.8+.2;
#if !defined(SLIM)&&!defined(ROCK)
  if(stroke>.02&&uClip<.5){ float st=vn(sp*1.7+vn(sp*.6)*3.); st=smoothstep(.35,.75,st); base*=mix(1.,.62+.5*st,stroke); }
#endif
#ifdef HULL
  float up=uRoof>.01?smoothstep(1.12-.85*uRoof,1.34-.74*uRoof,ln.y+(vn(lp.xz*3.1)*.7+vn(lp.xz*13.)*.3-.5)*.7)*min(1.,.4+1.6*uRoof):0., sn=uRoof;
#else
  float sn=uSnow;
#ifdef SNOWY
  float up=uRoof>.01?smoothstep(.90-.55*uRoof,1.15-.5*uRoof,n.y+(vn(lp.xz*5.)-.5)*.5):0.; sn=max(.15,uRoof);
#else
  float up=uSnow+uFrost>.005?smoothstep(.25,.75,n.y+(vn(lp.xz*.7)-.5)*.5):0.;
#endif
#endif
  float ny=ln.y;
#ifdef CREW
  ny+=.62*uRoof*smoothstep(.98,1.3,lp.y)*step(lp.y,1.42)+.2*step(1.54,lp.y); /* 肩上先积雪 */
#elif defined(HULL)
  float sheet=step(.84,snowA)*deep; vec3 sn0=normalize(vec3(lp.x/.97,(lp.y-.36)/1.61,0.)); ny=mix(ny,sn0.y,sheet); /* 篷面上的雪是连成一片的，不跟着一根根篾走 */
#endif
  float fl=0.; float rf=uRoof; if(deep*snowA*rf>.01){ float q=vn(lp.xz*2.3)*.6+vn(lp.xz*7.)*.28+vn(lp.xz*24.)*.12; fl=smoothstep(.0,.3-.12*rf,ny-1.28+q*.62+rf*.56)*min(1.,snowA*(.75+.35*rf))*smoothstep(.03,.42,rf); } // 篷上的雪：小雪只在顶上零星几片、露着篾纹，大雪盖满、往两侧铺下去；没有高光也不映天
  base=mix(base,mix(vec3(.93,.95,.98),vec3(.9,.9,.885)*(.9+.14*vn(lp.xz*40.)),deep),
#ifdef HULL
    mix(up*min(1.,snowA*2.2),fl,deep));
#else
    mix(up*sn*snowA,fl,deep));
#endif

  if(uFrost>.005) base=mix(base,vec3(.72,.8,.9),up*uFrost*snowA*(.4+.6*vn(lp.xz*3.)));
#if defined(HULL)&&!defined(CREW)
  n=normalize(mix(n,normalize(mix(vec3(0.,1.,0.),n,.55)),sheet*fl));
#endif
  float sh=shadowAt(wp,n); gSh=sh; float l=dot(n,uLightDir)*.5+.5; l=l*l; float dl=max(dot(n,uLightDir),0.);
  l=mix(l,mix(l*.16,.30*l+dl*.98,sh),step(.01,uShA));
#ifdef HULL
  /* 湿：小雨先湿出一块块深色，大雨全透；篷下是干的。木色沉下去，上面一层薄水光 */
  float wt=0.; if(uDamp>.01){ float dry=0.;
#ifndef CREW
    dry=step(abs(lp.x),.93)*step(-.86,lp.z)*step(lp.z,1.5)*step(lp.y,.34+1.22*sqrt(max(0.,1.-lp.x*lp.x)));
#endif
    float q=vn(lp.xz*5.+lp.y*3.)*.65+vn(lp.xz*17.+lp.y*9.)*.35; wt=smoothstep(.0,.3,uDamp*1.35-q)*(1.-dry)*(1.-max(fl,(1.-deep)*up)); base*=mix(vec3(1.),vec3(.48,.43,.41),wt); }
#else
  base*=1.-uWet*.28*(1.-uSnow);
#endif
  vec3 ab=mix(uGndCol,uAmbCol,n.y*.5+.5); ab=mix(ab,vec3(1.04,1.,.93)*dot(ab,vec3(.3,.6,.1))*mix(.9,.55,uSnow),deep); l*=1.-deep*.45*uSnow;
  vec3 c=base*(ab*(1.-.18*uShA*(1.-sh))+uLightCol*l*gCl*(1.+uFlash*3.)+uFlash*vec3(.5,.55,.7));
  { vec3 V=normalize(uCamPos-wp), Hh=normalize(V+uLightDir); if(nr*gloss>.01&&uClip<.5){ float gl=pow(max(dot(n,Hh),0.),mix(18.,70.,uWet)); float fre=pow(1.-max(dot(n,V),0.),4.); c+=uLightCol*gl*sh*(.03+.32*uWet)*nr*gloss;
#ifdef ROCK
 if(uWet>.05)
#endif
 c+=skyBase(reflect(-V,n))*fre*(.03+.24*uWet)*max(n.y,.15)*nr*gloss; } }
#ifdef HULL
  if(wt>.02&&uClip<.5){ vec3 V=normalize(uCamPos-wp); /* 水顺着往下淌，一道亮一道暗 */ float rn=smoothstep(.1,.95,vn(vec2(lp.z*11.+lp.x*5.,lp.y*2.6+uTime*.9*step(.02,uRain)))); vec3 wn=normalize(n+ln*.8); float fre=.045+.55*pow(1.-max(dot(wn,V),0.),4.); float k=wt*(.5+.4*rn);
#ifdef CREW
    k*=.3;
#endif
    c+=skyBase(reflect(-V,wn))*fre*k*(.35+.65*max(wn.y,0.)); c+=uLightCol*pow(max(dot(wn,normalize(V+uLightDir)),0.),60.)*.35*sh*k; }
#endif
  if(uCvOn>.5){ vec3 cv=caveT(wp); c*=mix(1.,.09+.95*cv.x,cv.y); }
  c+=base*pointLights(wp,n);
  c+=(base*.8+.05)*uPulseCol*pulseAt(wp.xz)*.55;
  return c;
}
vec3 inkLight(vec3 base,vec3 n,vec3 wp,float stroke,float snowA){ return inkLightL(base,n,wp,wp,n,stroke,snowA); }
`;

/** 实体材质（顶点色 + 墨韵光照） */
/** 渐入：远处的东西一点点溶出来，远近两档模型在四十几到六十米间互相溶换。
 *  DR 水上与活物（更近处才现身）  LN/LF 近档/远档  GR 只在近处长的草  uOwn 单个物件自己的淡入 */
export const FADE = /* glsl */`
float ign(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); }
void melt(vec3 w){
  float d=distance(w.xz,uCamPos.xz), k=uOwn, n=ign();
#ifndef FAR
  k*=1.-smoothstep(uFar*.74,uFar*.84,d);
#endif
#ifdef DR
  k*=1.-smoothstep(90.,122.,d*uNear);
#endif
  if(uClip>.5){ if(n>=k) discard; return; } // 倒影也跟着慢慢显出来，不会先于实物突然亮起
#ifdef GR
  k*=1.-smoothstep(38.,62.,d);
#endif
#ifdef LN
  if(n>=1.-smoothstep(37.,51.,d)) discard;
#endif
#ifdef LF
  if(n<1.-smoothstep(37.,51.,d)) discard;
#endif
#if defined(LN)||defined(GR)
  k*=smoothstep(3.,9.,distance(w,uCamPos)); // 草木擦着镜头过去时让开
#endif
  if(n>=k) discard;
}
`;
/** 同一材质加一个开关的分身 */
const _var = new Map(); export function variant(m, def) { const k = m.uuid + def; let v = _var.get(k); if (!v) { v = m.clone(); v.uniforms = m.uniforms; v.defines = { ...m.defines, [def]: 1 }; v.userData.shared = true; _var.set(k, v); } return v; }
/** 让一个物件（可含多件网格）由透明慢慢变实 */
export function fadeIn(o, sec = 2.2) {
  const u = o.userData; u.fade = 0; u.fadeV = 1 / sec; if (u.fadeSet) return; u.fadeSet = true; let last = 0;
  o.traverse(m => { if (!m.isMesh) return; m.onBeforeRender = (r, s, c, g, mat) => { if (u.fade >= 1 || !mat.uniforms?.uOwn) return; const t = G.uTime.value; if (t !== last) { u.fade = Math.min(1, u.fade + Math.min(0.1, Math.max(0, t - last)) * u.fadeV); last = t; } mat.uniforms.uOwn.value = u.fade; mat.uniformsNeedUpdate = true; }; m.onAfterRender = (r, s, c, g, mat) => { if (mat.uniforms?.uOwn && mat.uniforms.uOwn.value !== 1) { mat.uniforms.uOwn.value = 1; mat.uniformsNeedUpdate = true; } }; });
}
let _solid;
const VERT_HEAD = /* glsl */`
#ifdef USE_INSTANCING
#define ORG (modelMatrix*instanceMatrix[3]).xz
#else
#define ORG (w.xz*.035)
#endif
attribute vec4 aFx; attribute vec3 aCenter;
/* 取三角形盖住的那一点来算：极细的边上若按像素正中往外推，颜色会冲得极亮，岸石、水鸟身上就凭空一闪 */
centroid varying vec3 vW,vN,vC,vL,vLN; centroid varying vec4 vFx; centroid varying vec2 vUv; centroid varying float vCl;
/* 一阵风走过来：宽宽一道，缓缓推过去 */
float gustAt(vec3 w,float d){ float g=(w.z-uGust.x+w.x*.25)/d; return exp(-g*g)*uGust.y; }
/* s：离根多远、多软（根上是 0，一点不动）；ph：这片叶子自己的拍子；o：这棵树站在哪儿，整棵同一个节拍，各棵不同。
   节拍只认时间和位置，不认风向——风向一转，乘上几千米的坐标，满世界都会抖 */
vec3 swayF(vec3 w,float s,float ph,vec2 o){
  #ifdef SPAN
  {
  /* 索桥：整座桥一道长长的缓波，只看沿桥走到哪里，同一块板处处一样，所以不扭；风来时整体往一边让一点 */
  float q=min(s/3.4,1.); q=q*q*(3.-2.*q); float T=uTime, gz0=(w.z-uGust.x+w.x*.25)/16., g0=exp(-gz0*gz0)*uGust.y, k=.35+.9*uAirK;
  w.y+=q*k*(.085*sin(T*1.02-w.x*.15)+.035*sin(T*1.63+w.x*.24)); w.z+=q*(uAir.y*(.16*uAirK+.20*g0)+.07*k*sin(T*.58)); return w;
    }
  #endif
  if(s<=0.) return w;
  #if !defined(LEAF) && !defined(WIL) && !defined(USE_INSTANCING)
  /* 檐角的铜铎：s-10 是离挂钩多远，挂着荡，一秒多一个来回，各荡各的 */
  if(s>9.){ float q=s-10., g=gustAt(w,16.), a=w.x*1.1+w.z*1.4; w.xz+=q*(uAir.xy*(.16*uAirK*uAirK+.22*g)+(uAir.xy*sin(uTime*4.6+a)+vec2(-uAir.y,uAir.x)*.5*sin(uTime*3.9+a*1.7))*(.03+.17*uAirK+.20*g)); return w; }
  #endif
  float T=uTime, K=uAirK, P=dot(o,vec2(.731,.517)), om=.82+.30*fract(P*.318); vec2 A=uAir.xy, B=vec2(-A.y,A.x);
  #ifdef WIL
  /* 柳条：s 是离挂着的枝头多远。平时只是梢头轻轻荡，波从枝头缓缓传下去；风大了才整帘往下风处斜 */
  { float q=min(s,6.5), k=.28+.72*K, g=gustAt(w,15.), h=ph*.22+P;
    float lift=q*q*(.003*K+.013*K*K+.007*g)*(1.+.22*sin(T*.47+P)), fl=q*k*(.021*sin(T*om-q*.34+h)+.007*sin(T*1.53-q*.62+ph)), cr=q*k*(.013*sin(T*om*.71-q*.28+h*1.7)+.004*sin(T*1.27-q*.55+ph*2.));
    w.xz+=A*(lift+fl)+B*cr; w.y+=lift*lift*.14; return w; }
  #endif
  /* 树干、树冠、芦苇、竹：往下风处微微倾，再慢慢地来回，五六秒一个来回 */
  float g=gustAt(w,16.), k=.24+.76*K, m=sin(T*om+P)+.42*sin(T*om*1.63+P*2.3), e=s*(.05*K+.10*K*K+.085*g+k*.042*m);
  w.xz+=A*e+B*(s*k*.022*sin(T*om*.79+P*1.9)); w.y-=e*e*.25/max(s,.3);
  #ifdef LEAF
  /* 叶子自己细细地颤，只有几厘米 */
  { float f=min(s*2.,1.)*(.004+.017*K+.012*g); w.x+=f*sin(T*2.1+ph*5.); w.y+=f*.8*sin(T*2.7+ph*7.); }
  #endif
  return w; }
`;
/* 鸭：脖子一节一节地弯。uDuck=(转头,低头,伸长,前探) uDuck2=(摆尾,头自己的俯仰,歪头,喘息) */
const DUCKV = /* glsl */`
#ifdef DUCK
void duckBend(inout vec3 p,inout vec3 n){
  float k=smoothstep(.10,.262,p.y)*smoothstep(-.045,-.10,p.z), hd=smoothstep(.7,1.,k);
  // 头：绕自己的颈根点一点、歪一歪
  float a=uDuck2.y*hd, c=cos(a), s=sin(a); vec3 o=vec3(0.,.235,-.18), v=p-o; v.yz=mat2(c,s,-s,c)*v.yz; n.yz=mat2(c,s,-s,c)*n.yz; a=uDuck2.z*hd; c=cos(a); s=sin(a); v.xy=mat2(c,s,-s,c)*v.xy; n.xy=mat2(c,s,-s,c)*n.xy; p=o+v;
  // 颈：先俯仰，再扭转；越靠头转得越多
  o=vec3(0.,.10,-.125); v=p-o; v.y+=uDuck.z*k; v.z-=uDuck.w*k; a=uDuck.y*k; c=cos(a); s=sin(a); v.yz=mat2(c,s,-s,c)*v.yz; n.yz=mat2(c,s,-s,c)*n.yz; a=uDuck.x*k; c=cos(a); s=sin(a); v.xz=mat2(c,-s,s,c)*v.xz; n.xz=mat2(c,-s,s,c)*n.xz; p=o+v;
  float t=smoothstep(.10,.30,p.z)*(1.-k); p.x+=uDuck2.x*t*.09; p.y+=abs(uDuck2.x)*t*.012; float b=1.+uDuck2.w*(1.-k)*.03; p.x*=b;
}
#endif
`;
/* 睡着的熊猫：uPan=(呼吸,左耳,右耳,挪头) uPan2=(爪子,后腿,抬头,侧卧=1) */
const PANV = /* glsl */`
#ifdef PANDA
void turn2(inout vec2 v,float a){ float c=cos(a),s=sin(a); v=vec2(c*v.x-s*v.y,s*v.x+c*v.y); }
void panBend(inout vec3 p,inout vec3 n){
  float sd=uPan2.w, hx=-.05*sd; vec3 o;
  float ear=smoothstep(.47,.56,p.y)*smoothstep(-.36,-.42,p.z)*smoothstep(.09,.15,abs(p.x-hx)), e=p.x>hx?uPan.z:uPan.y; o=vec3(hx+sign(p.x-hx)*.16,.47,-.46); vec3 v=p-o; turn2(v.yz,e*ear*.75); turn2(v.xy,-sign(p.x-hx)*e*ear*.3); p=o+v;
  float hd=smoothstep(-.24,-.44,p.z)*smoothstep(.10,.22,p.y); o=vec3(hx,.22,-.30); v=p-o; turn2(v.xz,uPan.w*hd); turn2(n.xz,uPan.w*hd); turn2(v.yz,-uPan2.z*hd); turn2(n.yz,-uPan2.z*hd); turn2(v.xy,uPan.w*hd*.5); p=o+v;
  float pw=mix(smoothstep(.10,.2,p.x)*smoothstep(-.42,-.62,p.z)*smoothstep(.22,.15,p.y),smoothstep(-.34,-.46,p.x)*smoothstep(-.12,-.2,p.z)*smoothstep(.17,.24,p.y),sd); p.y+=uPan2.x*pw*.075; p.z-=uPan2.x*pw*.04; p.x-=uPan2.x*pw*.03*sd;
  float lg=mix(smoothstep(.36,.48,p.x)*smoothstep(.1,.25,p.z)*smoothstep(.26,.18,p.y),smoothstep(-.34,-.46,p.x)*smoothstep(.3,.4,p.z)*smoothstep(.2,.28,p.y),sd); p.y+=uPan2.y*lg*.05; p.x+=uPan2.y*lg*(sd>.5?-.05:.05);
  float by=smoothstep(-.32,-.05,p.z)*smoothstep(.06,.30,p.y); p.y+=uPan.x*by*.030; p.x+=uPan.x*by*.055*p.x/.38; p.y+=uPan.x*hd*.006; }
#endif
`;
/* 人：肩、肘、腰、颈、步子都在这里弯。uMan=(步相,步幅,弯腰,转头) uMan2=(右臂抬,左臂抬,喘息,肩高) uMan3=(右肘,左肘,胯高,侧身) */
const MANV = /* glsl */`
#ifdef MAN
uniform vec4 uMan,uMan2,uMan3;
void rt2(inout vec2 v,float a){ float c=cos(a),s=sin(a); v=vec2(c*v.x-s*v.y,s*v.x+c*v.y); }
void manBend(inout vec3 p,inout vec3 n){
  float sh=uMan2.w, hp=uMan3.z, sd=p.x<0.?-1.:1., st=step(.7,hp), y0=p.y, ax=abs(p.x);
  if(sh>.55&&uMan3.x<9.){ float m=smoothstep(mix(.185,.145,smoothstep(sh-.16,sh,y0)),mix(.215,.175,smoothstep(sh-.16,sh,y0)),ax)*smoothstep(sh-.50,sh-.47,y0)*smoothstep(sh+.10,sh+.03,y0)*(1.-(1.-st)*smoothstep(.29,.25,ax)*smoothstep(sh-.18,sh-.24,y0));
    if(m>.001){ float e=(sd>0.?uMan3.x:uMan3.y)*m*smoothstep(sh-.15,sh-.25,y0), a=(sd>0.?uMan2.x:uMan2.y)*m; p.x-=sd*m*.2*clamp(e-.3,0.,1.1)*smoothstep(sh-.12,sh-.42,y0); vec3 o=vec3(0.,sh-.2,.03), v=p-o; rt2(v.yz,e); rt2(n.yz,e); p=o+v; o=vec3(0.,sh+.02,0.); v=p-o; rt2(v.yz,a); rt2(n.yz,a); p=o+v; } }
  if(st>.5&&uMan.y>.001&&y0<hp){ float q=clamp(p.x/.09,-1.,1.), k=1.-y0/hp; p.z-=q*sin(uMan.x)*uMan.y*.34*k; p.y+=max(q*cos(uMan.x),0.)*uMan.y*.085*smoothstep(.22,.05,y0); }
  float up=smoothstep(hp-.06,hp+.16,y0);
  if(up>.001){ p.z-=uMan2.z*.008*smoothstep(hp+.1,sh,y0)*sign(-p.z); vec3 o=vec3(0.,hp,0.), v=p-o; rt2(v.yz,-uMan.z*up); rt2(n.yz,-uMan.z*up); rt2(v.xy,uMan3.w*up); p=o+v;
    float hd=smoothstep(sh+.10,sh+.16,y0); if(hd>.001){ o=vec3(0.,hp+(sh+.12-hp)*cos(uMan.z),-(sh+.12-hp)*sin(uMan.z)); v=p-o; rt2(v.xz,-uMan.w*hd); rt2(n.xz,-uMan.w*hd); p=o+v; } }
}
#endif
`;
export function solidMaterial() {
  if (_solid) return _solid;
  _solid = new THREE.ShaderMaterial({
    uniforms: G, vertexColors: true,
    vertexShader: COMMON + VERT_HEAD + DUCKV + PANV + MANV + /* glsl */`
    #ifdef RIG
    attribute vec3 aB; uniform mat4 uBone[18];
    #endif
    varying float vGlow;
    #ifdef USE_INSTANCING
    attribute float iGlow;
    #ifdef STEM
    attribute vec4 iLean;
    #endif
    #endif
    void main(){
      vGlow=1.;
      vec4 p=vec4(position,1.); vec3 n=normal;
      vFx=aFx; vUv=uv; vC=color;
      #ifdef HULL
      if(aFx.w>4.6) p.y+=uRoof*uRoof*.06*(aFx.w>4.84&&aFx.w<4.86?smoothstep(.45,1.,normalize(vec2(p.x/.97,(p.y-.36)/1.61)).y):smoothstep(.1,1.,n.y))*(.75+.5*vn(p.xz*3.)); // 雪厚了，轮廓也鼓起来
      #endif
      #ifdef DUCK
      duckBend(p.xyz,n);
      #endif
      #ifdef PANDA
      panBend(p.xyz,n);
      #endif
      #ifdef MAN
      manBend(p.xyz,n);
      #endif
      #ifdef RIG
      { mat4 b0=uBone[int(aB.x+.5)], b1=uBone[int(aB.y+.5)]; p=mix(b1*p,b0*p,aB.z); n=mix(mat3(b1)*n,mat3(b0)*n,aB.z); }
      #endif
      #ifdef FISH
      { float fz=p.z+.45, w=sin(uTime*17.-fz*3.4+instanceMatrix[3].x*3.); p.x+=w*.16*fz*fz+.0*n.x; p.x+=.16*(p.z*p.z)*sin(instanceMatrix[3].z*5.); }
      #endif
      #ifdef USE_INSTANCING
        p=instanceMatrix*p; n=mat3(instanceMatrix)*n; vGlow=iGlow;
        #ifdef USE_INSTANCING_COLOR
        vC*=instanceColor;
        #endif
      #endif
      vec4 w=modelMatrix*p;
      #ifndef SAND
      w.xyz=swayF(w.xyz,aFx.x,w.x,ORG);
      #endif
      vN=normalize(mat3(modelMatrix)*n); vW=w.xyz; vL=position; vLN=normal; vCl=cloudAt(w.xz);
      #if defined(GROUND)||defined(FAR)
      vL=vW; vLN=vN;
      #endif
      #if defined(STEM)&&defined(USE_INSTANCING)
      if(length(instanceMatrix[0].xyz)>.49){ float hs=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*437.5); w.y-=3.*max(uQtr.w,step(hs,.6)*smoothstep(0.,1.,uQtr.z)); } /* 花谢了，花杆跟着没进水里 */
      bendStem(w.xyz,vN,(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz,iLean); vW=w.xyz;
      #endif
      gl_Position=projectionMatrix*viewMatrix*w;
      #if defined(USE_INSTANCING)&&(defined(LN)||defined(LF))
      if(uClip<.5){ float td=distance((modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz,uCamPos.xz);
      #ifdef LN
        if(td>70.)
      #else
        if(td<38.)
      #endif
        gl_Position=vec4(2.,2.,2.,1.); } // 过渡带以外只留一档
      #endif
    }`,
    fragmentShader: COMMON + FADE + /* glsl */`
    centroid varying vec3 vW,vN,vC,vL,vLN; centroid varying vec4 vFx; centroid varying vec2 vUv; centroid varying float vCl;
    varying float vGlow;
    void main(){
      if(uClip>1.5){ gl_FragColor=vec4(1.); return; }
      #ifndef HULL
      if(uClip>.5&&vW.y<-.06) discard; // 船底不裁：裁了会留个洞，水面从洞里照见舱里的灯
      #endif
      melt(vW); gCl=vCl;
      vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
      vec3 bc=vC;
      #if defined(GROUND)||(defined(FAR)&&!defined(ALP))
      bc=mix(bc,seaF(bc,vW.xz),.8);
      #endif
      #ifdef GROUND
      { float d=distance(vW,uCamPos), q=smoothstep(70.,15.,d), hh=vW.y; float m1=uClip>.5?vn(vW.xz*.7):fbm(vW.xz*.35), m2=d<140.?vn(vW.xz*2.3):.5;
        float gr=smoothstep(.35,1.1,hh+m1*.9-.3)*smoothstep(.55,.8,n.y); vec3 G1=mix(vec3(.13,.19,.07),vec3(.27,.31,.11),m1)*(.7+.6*m2); bc=mix(bc,mix(bc,G1,.62),gr);
        if(q>.01&&uClip<.5) bc*=1.+(vn(mat2(.8,.6,-.6,.8)*vW.xz*15.+vec2(m2,m1)*5.)-.5)*.6*gr*q;                             // 草丛：一簇簇的，不朝一个方向
        float sz=smoothstep(.95,.35,hh+m1*.7+m2*.35)*q; if(sz>.01&&uClip<.5){ float bd=9.,b2=9.,hid=0.; vec2 sp=mat2(.8,.6,-.6,.8)*vW.xz*4.3+vec2(m1,m2)*.5, ip=floor(sp), fp=fract(sp); // 岸边卵石：大小不一，挤在一起
          for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); float h=h21(ip+g); vec2 dv=g+vec2(h,h21(ip+g+7.3))-fp; float dd=length(dv)*(.75+.6*h21(ip+g+3.1)); if(dd<bd){ b2=bd; bd=dd; hid=h; } else b2=min(b2,dd); }
          float eg=smoothstep(.02,.22,b2-bd); vec3 pcx=mix(vec3(.17,.165,.155),vec3(.34,.31,.265),hid*hid)*(.55+.45*eg)*(1.1-.5*bd); bc=mix(bc,pcx,sz*(.55+.45*eg)); }
      #ifdef SAND
        /* 沙：细浪似的沙纹顺着风向，滑面上没有；起风时一缕缕流沙贴着地跑 */
        if(vFx.x>.01){ float sm=vFx.x*smoothstep(.25,.9,hh+m1*.5); vec3 sc=vC*mix(.86,1.12,m1)*mix(.95,1.05,m2); bc=mix(bc,sc,sm); { float lk=dot(n,uLightDir); bc*=mix(vec3(1.),mix(vec3(.50,.47,.52),vec3(1.10,1.07,1.0),smoothstep(.10,.52,lk)),sm*(1.-.5*uNight)); } /* 沙脊一面亮一面暗 */
          if(uClip<.5){ float rq=sm*smoothstep(46.,9.,d)*smoothstep(.80,.92,n.y), wr=vn(vW.xz*.24)*5.+m2*1.3, ph=(vW.x*.52+vW.z*.85)*13.+wr*2.2; n=normalize(n+vec3(.52,0.,.85)*cos(ph)*.19*rq); bc*=1.+.06*sin(ph)*rq;
            if(uAirK>.25){ vec2 q=vW.xz-uAir.zw*1.6, a=uAir.xy; float sv=vn(vec2(dot(q,a)*.16,dot(q,vec2(-a.y,a.x))*1.5)); bc=mix(bc,bc*1.22+.02,sm*smoothstep(.25,.9,uAirK)*smoothstep(.56,.8,sv)*smoothstep(90.,30.,d)*.8); } } }
      #endif
        bc*=mix(.5,1.,smoothstep(.02,.42,hh+m2*.14));                                                       // 水线湿痕
        bc=mix(vec3(.062,.066,.064)*(.6+.8*fbm(vec2(vW.x+vW.z,vW.y*.6))),bc,smoothstep(0.,3.,vFx.w));
      }
      #endif
      #ifdef ROCK
      if(uClip<.5){ // 红砂岩：水平的岩层、竖向的裂隙、雨水冲出的深痕、石缝里的青苔
        float a=vW.z*.92+vW.x*.4, y=vW.y, k=smoothstep(.3,.75,vFx.z), nr=smoothstep(120.,30.,distance(vW,uCamPos)); float w1=vn(vec2(a,y)*.8), g1=nr>.01?vn(vec2(a*1.3,y)*9.):.5;
        #ifdef DRY
        const float STN=.38,JNT=1.;
        #elif defined(STATUE)
        const float STN=.0,JNT=.10; /* 佛身上不画水痕和裂缝，脸和胸口才干净；岩层的深浅照旧横着穿过去 */
        #else
        const float STN=.42,JNT=.62;
        #endif
        float b1=vn(vec2(a*.05+w1*.22,y*2.3+w1*.5)), b2=vn(vec2(a*.35+3.,y*8.5+w1*1.2)), st=vn(vec2(a*.62+w1*.9,y*.16+5.)), s2=vn(vec2(a*2.3+w1*1.6,y*.42)); /* 水痕少而断续，随石面起伏歪着走 */
        bc*=mix(1.,mix(.70,1.20,b1)*mix(.84,1.12,b2),k*(.45+.55*smoothstep(.0,.6,JNT)))*mix(1.,.80+.40*g1,k*nr);
        bc=mix(bc,bc*vec3(1.16,1.0,.82),k*smoothstep(.1,.9,sin(a*.23+1.)*sin(y*.55+a*.07)+.35*(w1-.5)));                 // 有的层偏黄
        bc=mix(bc,bc*vec3(.40,.39,.40),k*STN*smoothstep(.62,.90,st*.74+s2*.34)*smoothstep(-.2,.5,1.-n.y)); // 水痕
        /* 裂隙顺着节理：竖的一道道错落，横的沿岩层，都断断续续、中间宽两头尖 */
        float ju=a*.40+(w1-.5)*.16+(g1-.5)*.035, ji=floor(ju), jd=abs(ju-ji-.5-(fract(sin(ji*12.99)*43758.5)-.5)*.6)/.40, jm=smoothstep(.50,.82,(.5+.30*sin(y*.62+ji*4.13)+.18*sin(y*1.37+ji*9.7)));
        float hu=y*.52+(w1-.5)*.14+a*.035+(g1-.5)*.03, hi=floor(hu), hd=abs(hu-hi-.5-(fract(sin(hi*78.23)*24634.6)-.5)*.6)/.52, hm=smoothstep(.52,.84,(.5+.30*sin(a*.71+hi*3.7)+.18*sin(a*1.53+hi*8.3)));
        float px=.004*distance(vW,uCamPos)*.5; bc*=1.-k*JNT*(.36*jm*(1.-smoothstep(.0,.075*jm+px,jd))+.28*hm*(1.-smoothstep(.0,.06*hm+px,hd)));
        #ifndef DRY
        float ms=smoothstep(.42,.80,n.y+(w1-.5)*.7)+.7*smoothstep(.66,.80,w1*.6+st*.5)*smoothstep(16.,3.,y); bc=mix(bc,mix(vec3(.10,.125,.05),vec3(.22,.25,.10),g1),clamp(ms,0.,1.)*k*.75);
        #else
        bc=mix(bc,vec3(.66,.38,.14)*(.85+.3*w1),smoothstep(.45,.80,n.y+(w1-.5)*.35)*smoothstep(3.,6.,y)*.92); /* 崖顶和宽些的石棱上都落着沙 */
        #endif
      }
      #endif
      #ifdef ALP
      { float q=vn(vec2(vW.x+vW.y*.6,vW.z-vW.y*.3)*.17)*.5+vn(vec2(vW.x*.5+vW.y,vW.z*.5)*.55)*.32+vn(vW.xz*1.7+vW.y)*.18, hi=smoothstep(.5,.85,vC.g); /* 陡处的岩脊从雪里透出来，雪线参差 */ bc=mix(bc,vec3(.13,.14,.155)*(.7+.9*q),hi*smoothstep(.50,.66,q*.62+(1.-n.y)*.62)*.85); }
      #endif
      vec3 c=inkLightL(bc,n,vW,vL,normalize(vLN),vFx.z,vFx.w);
      float g=vGlow; /* 单件是 1，成批的各有各的亮度。three 只在顶点着色器里定义 USE_INSTANCING，不能在这里判断 */
      float fl=.88+.12*sin(uTime*3.1+vW.x)+.06*sin(uTime*11.+vW.z);
      #if defined(ROCK)||defined(BUD)
      /* 佛前长明灯：光从莲座下往上淡淡地映，越高越暗；头后龛壁上再有一圈更弱的，衬出轮廓 */
      if(uNight>.02){ vec3 q=vW-uBud.xyz; if(dot(q,q)<1400.){ vec2 o=vec2(cos(uBud.w),sin(uBud.w)); float ot=dot(q.xz,o), al=dot(q.xz,vec2(-o.y,o.x)), nt=smoothstep(.05,.75,uNight);
        vec3 l=vec3(o.x*9.-q.x,1.2-q.y,o.y*9.-q.z)+vec3(-o.y,0.,o.x)*al*.75; float df=.25+.75*max(dot(n,normalize(l)),0.);
        float up=exp(-max(q.y,0.)*.06)*exp(-al*al*.013)*smoothstep(26.,9.,abs(ot));
        float hl=exp(-(al*al+(q.y-17.)*(q.y-17.))*.017)*smoothstep(-1.,-4.,ot);
        float br=.95+.05*sin(uTime*1.7+al*.3)*sin(uTime*.9);
        c+=bc*nt*br*(vec3(1.30,.86,.46)*up*df+vec3(.95,.66,.36)*hl*.6); } }
      #endif
      float ey=vFx.y, bed=0.; if(ey<-9.){ bed=floor(-ey*.1); ey+=bed*10.; } /* 十位是几更熄灯 */ float em=ey<0.?-ey*(.06+.94*uNight)*(bed<.5?1.:1.-.94*smoothstep(bed*.1-.012,bed*.1+.012,uLate)):ey; if(ey<0.&&uHush.z>0.&&distance(vW.xz,uHull.xy)>5.) em*=1.-uHush.z*smoothstep(uHush.y+22.,uHush.y,abs(vW.z-uHush.x)); if(uClip>.5&&ey<0.) em=.46*em/(1.+.7*em); /* 倒影里不画窗格，整扇窗是实的一块：按窗格挡掉的那份收暗，特别亮的再压住，水里的灯总比岸上的暗 */ vec3 e=vC*em*g*fl;
      c=mix(c,c*.4+e,step(.001,em)*min(1.,em*3.));
      #ifdef ALP
      /* 大雪山：近看有雪有岩，远了只剩雪脊与几笔岩影，山脚仍化进雾里 */
      { float fd=distance(vW,uCamPos), ik=smoothstep(170.,620.,fd), sw=smoothstep(.35,.8,vC.g), ly=dot(c,vec3(.3,.6,.1)); vec3 pale=mix(uSkyLow,uSkyMid,.55), ink=mix(uInkCol,pale,.42+.34*smoothstep(260.,1000.,fd)), snw=mix(pale,vec3(dot(pale,vec3(.333))),.4)*(.72+.62*ly)+uLightCol*.05*max(dot(n,uLightDir),0.); c=mix(c,mix(ink*(.8+.5*ly),snw,sw),ik*.8); c=mix(c,pale,.5*exp(-max(vW.y,0.)/(7.+fd*.028))*smoothstep(110.,360.,fd)); }
      #elif defined(FAR)
      /* 远山是墨：越远越不见草木石纹，只剩一层比一层浅的淡墨，山脚化进雾里 */
      { float fd=distance(vW,uCamPos), ik=smoothstep(150.,520.,fd), ly=dot(c,vec3(.3,.6,.1)); vec3 pale=mix(uSkyLow,uSkyMid,.55), ink=mix(uInkCol,pale,.34+.44*smoothstep(260.,1000.,fd)); c=mix(c,ink*(.8+.5*ly),ik*.85); c=mix(c,pale,.62*exp(-max(vW.y,0.)/(10.+fd*.035))*smoothstep(110.,360.,fd)); }
      #endif
      #ifdef FAR
      /* 日照金山：低低的太阳先够着最高的尖，光界顺着山脊一寸寸往下走；黄昏反过来 */
      float ak=uAlpen.y*smoothstep(-5.,7.,vW.y-uAlpen.x+5.*n.x), sn0=dot(vC,vec3(.3,.6,.1)); vec3 gold=mix(vec3(1.12,.33,.20),vec3(1.22,.70,.32),uAlpen.z)*(.34+1.0*max(dot(n,vec3(.84,.38,.38)),0.))*(.40+.80*sn0);
      #ifndef ALP
      ak*=.62;
      #endif
      gold=max(gold,c*vec3(1.05,.82,.62)); c=mix(c,gold,ak*.9);
      #endif
      vec3 f=applyFog(c,vW);
      #ifdef FAR
      f=mix(f,gold,ak*.5);
      #endif
      f=mix(f,max(f,e*.75),step(.001,em)*g*(1.-smoothstep(uFar*.5,uFar*.8,distance(vW,uCamPos))));
      gl_FragColor=vec4(f,1.);
    }`,
    side: THREE.DoubleSide,
  });
  _solid.userData.shared = true;
  return _solid;
}

/** 叶/花材质：贴图镂空 + iBloom 控制开放程度 */
export function leafMaterial(tex) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...G, uMap: { value: tex } }, defines: { LEAF: 1 }, vertexColors: true, side: THREE.DoubleSide, alphaToCoverage: true,
    vertexShader: COMMON + VERT_HEAD + /* glsl */`
    attribute float iBloom; varying float vB;
    void main(){
      vFx=aFx; vUv=uv; vC=color; vB=iBloom;
      float r=fract(dot(aCenter,vec3(12.9,7.2,3.7)));
      float b=smoothstep(r*.6,r*.6+.4,iBloom);
      vec4 p=vec4(aCenter+(position-aCenter)*mix(aFx.y,1.,b),1.); vec3 n=normal;
      #ifdef USE_INSTANCING
        p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
        #ifdef USE_INSTANCING_COLOR
        vC*=instanceColor;
        #endif
      #endif
      vec4 w=modelMatrix*p; w.xyz=swayF(w.xyz,aFx.x,r*6.,ORG);
      vN=normalize(mat3(modelMatrix)*n); vW=w.xyz; vCl=cloudAt(w.xz);
      gl_Position=projectionMatrix*viewMatrix*w;
      #if defined(USE_INSTANCING)&&(defined(LN)||defined(LF))
      if(uClip<.5){ float td=distance((modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz,uCamPos.xz);
      #ifdef LN
        if(td>70.)
      #else
        if(td<38.)
      #endif
        gl_Position=vec4(2.,2.,2.,1.); } // 过渡带以外只留一档
      #endif
    }`,
    fragmentShader: COMMON + FADE + /* glsl */`
    uniform sampler2D uMap; centroid varying vec3 vW,vN,vC; centroid varying vec4 vFx; centroid varying vec2 vUv; centroid varying float vB,vCl;
    void main(){
      if(uClip>.5&&vW.y<-.06) discard; melt(vW); gCl=vCl;
      vec4 t=texture2D(uMap,vUv); float al=clamp((t.a-.4)/max(fwidth(t.a),.0001)+.5,0.,1.); if(al<.02) discard;
      if(uClip>1.5){ if(t.a<.5) discard; gl_FragColor=vec4(1.); return; }
      vec3 n=normalize(vN);
      vec3 base=vC*t.rgb*mix(.45,1.,vB);
      #ifdef POP
      { float mx=max(base.r,max(base.g,base.b)), gk=clamp(uQtr.x+uQtr.y,0.,1.)*(1.-smoothstep(.0,.12,base.b-base.g)); base=mix(base,mix(vec3(.44,.56,.20),vec3(.34,.46,.18),uQtr.y)*mx,gk); base=mix(base,vec3(.50,.40,.26)*mx,.8*uQtr.w); }
      #elif !defined(EV)
      base=seaF(base,vW.xz);
      #endif
      vec3 c=inkLight(base,n,vW,0.,vFx.w);
      // 透光
      float back=pow(max(dot(normalize(vW-uCamPos),uLightDir),0.),3.);
      c+=base*uLightCol*back*1.1*gCl*(uShA>.01?.35+.65*gSh:1.);
      c+=base*vFx.z*vB*mix(.14,.5,smoothstep(.1,.8,uNight));
      gl_FragColor=vec4(applyFog(c,vW),al);
    }`,
  });
  return m;
}
export { VERT_HEAD };

let _ground; export function groundMaterial() { if (_ground) return _ground; _ground = solidMaterial().clone(); _ground.uniforms = G; _ground.defines = { GROUND: 1 }; _ground.userData.shared = true; return _ground; }

/** 远山用：不受近景雾墙遮挡 */
let _far; export function farMaterial() { if (_far) return _far; _far = solidMaterial().clone(); _far.uniforms = G; _far.defines = { FAR: 1 }; _far.userData.shared = true; return _far; }
