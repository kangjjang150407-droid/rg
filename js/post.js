// 후처리: HDR -> 블룸/빛줄기 -> 모션블러·왜곡·색수차·톤매핑·임팩트 프레임
class Post {
  constructor(r) {
    this.r = r; const T = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...T, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.ref = new THREE.WebGLRenderTarget(4, 4, { ...T });
    this.N = 6; this.dn = Array.from({ length: this.N }, () => new THREE.WebGLRenderTarget(4, 4, { ...T, depthBuffer: false })); this.up = Array.from({ length: this.N - 1 }, () => new THREE.WebGLRenderTarget(4, 4, { ...T, depthBuffer: false })); this.ray = new THREE.WebGLRenderTarget(4, 4, { ...T, depthBuffer: false });
    const L = () => new THREE.WebGLRenderTarget(4, 4, { ...T, depthBuffer: false }); this.dist = L(); this.fxRay = L(); this.st1 = L(); this.st2 = L(); // 굴절, 이펙트 빛줄기, 가로 렌즈 번짐
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.q);
    const S = (u, f) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;' + f });
    this.mD = S({ a: { value: null }, p: { value: new THREE.Vector2() }, f: { value: 0 } }, 'uniform sampler2D a; uniform vec2 p; uniform float f; vec3 s(vec2 o){vec3 c=min(texture2D(a,v+o*p).rgb,vec3(40.)); if(f>.5){float l=max(c.r,max(c.g,c.b)); c*=max(0.,l-.85)/(l+1e-4)/(1.+l*.04);} return c;} void main(){ vec3 c=s(vec2(0))*.25+(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125+(s(vec2(2,0))+s(vec2(-2,0))+s(vec2(0,2))+s(vec2(0,-2)))*.0625; gl_FragColor=vec4(c,1.);}');
    this.mU = S({ a: { value: null }, b: { value: null }, p: { value: new THREE.Vector2() }, k: { value: .8 } }, 'uniform sampler2D a,b; uniform vec2 p; uniform float k; void main(){ vec3 c=texture2D(a,v).rgb*4.; for(int i=0;i<4;i++){float s=float(i)*1.5708; c+=texture2D(a,v+vec2(cos(s),sin(s))*p*1.4).rgb*2.; c+=texture2D(a,v+vec2(cos(s+.785),sin(s+.785))*p*1.9).rgb;} gl_FragColor=vec4(texture2D(b,v).rgb+c/16.*k,1.);}');
    this.mR = S({ a: { value: null }, m: { value: new THREE.Vector2() }, k: { value: 1 } }, 'uniform sampler2D a; uniform vec2 m; uniform float k; void main(){ vec3 c=vec3(0.); vec2 d=(m-v)/28.*.8; vec2 p=v+d*fract(sin(dot(v,vec2(12.9,78.2)))*43758.); float w=1.; for(int i=0;i<28;i++){c+=min(texture2D(a,p).rgb,vec3(3.))*w; w*=.94; p+=d;} gl_FragColor=vec4(c/18.*k,1.);}');
    this.mS = S({ a: { value: null }, p: { value: 0 } }, 'uniform sampler2D a; uniform float p; void main(){ vec3 c=vec3(0.); float s=0.; for(int i=-9;i<=9;i++){ float x=float(i),w=exp(-x*x*.03); c+=min(texture2D(a,v+vec2(x*p,0.)).rgb,vec3(12.))*w; s+=w; } gl_FragColor=vec4(c/s,1.); }');
    this.u = { a: { value: null }, bl: { value: null }, ry: { value: null }, r2: { value: null }, sk: { value: null }, ds: { value: null }, dp: { value: null }, uNoise: U.uNoise, uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uShp: { value: .35 }, uMB: { value: 1 }, uRad: { value: 0 }, uC: { value: new THREE.Vector2(.5, .5) }, uAs: { value: 1.78 }, uCA: { value: .003 }, uSh: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uImp: { value: 0 }, uLines: { value: 0 }, uFade: { value: 1 }, uWhite: { value: 0 }, uTm: { value: 0 }, uTint: { value: new THREE.Color(0, 0, 0) }, uBar: { value: .1 }, uSat: { value: 1 }, uDes: { value: 0 }, uSplit: { value: 0 }, uSpA: { value: -.7 } };
    this.mF = S(this.u, `uniform sampler2D a,bl,ry,r2,sk,ds,dp,uNoise; uniform vec2 uPx; uniform float uShp; vec3 tn(vec2 p){vec3 e=min(texture2D(a,p).rgb,vec3(60.)); return e/(1.+max(e.r,max(e.g,e.b)));} uniform mat4 uInv,uPrev; uniform float uMB,uRad,uAs,uCA,uImp,uLines,uFade,uWhite,uTm,uBar,uDes,uSplit,uSpA; uniform vec2 uC; uniform vec4 uSh[4]; uniform vec3 uTint;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+uTm*7.)*43758.5453);}
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){ vec2 q=v; float gap=0.;
        // 대각선 화면 절단
        if(uSplit>0.){ vec2 tg=vec2(cos(uSpA),sin(uSpA)),nn=vec2(-tg.y,tg.x); float sd=dot((q-uC)*vec2(uAs,1.),nn); q+=tg/vec2(uAs,1.)*sign(sd)*uSplit; gap=smoothstep(uSplit*.16+.002,uSplit*.16,abs(sd)); }
        for(int i=0;i<4;i++){ vec4 s=uSh[i]; if(s.w>0.){ vec2 d=(q-s.xy)*vec2(uAs,1.); float r=length(d),w=.03+s.z*.12; float x=(r-s.z)/w; q-=normalize(d+1e-5)/vec2(uAs,1.)*exp(-x*x)*x*s.w*.03; } }
        if(uImp<.5) q-=clamp(texture2D(ds,q).rg*.4,vec2(-.018),vec2(.018))/vec2(uAs,1.);
        float z=texture2D(dp,q).r; vec4 wp=uInv*vec4(q*2.-1.,z*2.-1.,1.); wp/=wp.w; vec4 pp=uPrev*vec4(wp.xyz,1.); vec2 vel=(q-(pp.xy/pp.w*.5+.5))*uMB; float vl=length(vel); vel*=min(1.,.012/(vl+1e-5));
        vec2 rd=(q-uC); vec2 st=vel+rd*uRad; vec2 ca=rd*dot(rd,rd)*uCA*4.+rd*uCA; float j=h(v)-.5; vec3 c=vec3(0.);
        float ws=0.; for(int i=0;i<15;i++){ float k=(float(i)+j)/14.-.5; vec2 o=q+st*k; vec3 e=min(vec3(texture2D(a,o+ca).r,texture2D(a,o).g,texture2D(a,o-ca).b),vec3(60.)); float w=1./(1.+max(e.r,max(e.g,e.b))); c+=e*w; ws+=w; } c/=ws; /* 밝기 가중 평균: 불똥이 블러에서 조각나 보이지 않게 한다 */
        { // 선명도 보정: 흔들림이 없는 곳의 선만 또렷하게 (밝은 이펙트는 눌러서 테가 생기지 않게)
          vec3 e0=tn(q),e1=tn(q+vec2(uPx.x,0.)),e2=tn(q-vec2(uPx.x,0.)),e3=tn(q+vec2(0.,uPx.y)),e4=tn(q-vec2(0.,uPx.y)); vec3 mn=min(e0,min(min(e1,e2),min(e3,e4))),mxx=max(e0,max(max(e1,e2),max(e3,e4)));
          float still=1.-smoothstep(.5,3.,length(st/uPx)); vec3 sh=clamp(e0+(e0*4.-e1-e2-e3-e4)*.25*uShp*2.,mn*.85,mxx*1.08); c*=mix(vec3(1.),clamp((sh+.002)/(e0+.002),.6,1.5),still); }
        vec3 blm=texture2D(bl,q).rgb; c+=blm*.04+texture2D(ry,q).rgb+texture2D(r2,q).rgb; vec3 sk_=texture2D(sk,q).rgb; c+=(sk_*.7+dot(sk_,vec3(.33))*vec3(.25,.3,.45))*.05; c+=blm*pow(texture2D(uNoise,v*vec2(uAs,1.)*1.3).b,3.)*.05;
        float l=dot(c,vec3(.25,.65,.1)); c=mix(c,vec3(l),uDes); c+=uTint*(.15+l);
        // 집중선
        if(uLines>0.){ vec2 d=(v-uC)*vec2(uAs,1.); float an=atan(d.y,d.x)*.9549,r=length(d); float n=texture2D(uNoise,vec2(an*1.7,floor(uTm*24.)*.137)).a*.6+texture2D(uNoise,vec2(an*5.,floor(uTm*24.)*.31)).a*.5; c+=vec3(.75,.88,1.)*.5*smoothstep(.62,.9,n)*smoothstep(.32,1.05,r)*uLines*.9; }
        { float mx=max(c.r,max(c.g,c.b))+1e-4; c=mix(aces(c*1.15),c/mx*aces(vec3(mx*1.15)),.62); } c=pow(c,vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.62); c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.12); c=mix(c,c*vec3(1.01,1.,.96)+vec3(.004,.006,.004)*(1.-min(l,1.)),.6);
        if(uImp>0.){ vec3 s=texture2D(a,q).rgb; float L=dot(s,vec3(.33)); vec2 d=(v-uC)*vec2(uAs,1.); float an=atan(d.y,d.x)*.9549,r=length(d); float n=texture2D(uNoise,vec2(an*2.,floor(uTm*30.)*.21)).a; float ink=step(.5-r*.16,n)*step(.28+n*.3,r); float fig=smoothstep(.35,.5,L); float b=mix(fig,1.-fig,ink); if(uImp>1.5) b=1.-b; vec3 A=uImp>2.5?vec3(.85,.04,.02):vec3(.97); c=mix(vec3(.01,.01,.02),A,b); }
        c=mix(c,vec3(0.),gap); vec2 vg=(v-.5); c*=1.-dot(vg,vg)*.85*(1.-step(.5,uImp)); c+=(h(v+.3)-.5)*.01; c=mix(c,vec3(1.),uWhite); c*=uFade; c*=step(uBar,v.y)*step(v.y,1.-uBar); gl_FragColor=vec4(c,1.); }`);
    this.prev = new THREE.Matrix4(); this.first = true;
  }
  size(w, h) { this.w = w; this.h = h; this.main.setSize(w, h); this.ref.setSize(w >> 1, h >> 1); let a = w, b = h; this.dn.forEach((t, i) => { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); if (i < this.N - 1) this.up[i].setSize(a, b); }); this.ray.setSize(w >> 2, h >> 2); this.fxRay.setSize(w >> 2, h >> 2); this.dist.setSize(w >> 1, h >> 1); this.st1.setSize(w >> 3, h >> 2); this.st2.setSize(w >> 3, h >> 2); this.u.uPx.value.set(1 / w, 1 / h); this.u.uAs.value = w / h; this.first = true; }
  // 느린 기기용: 해상도 대신 무거운 효과(다중 샘플링, 빛줄기, 가로 번짐)부터 줄인다
  setLite() { if (this.lite) return; this.lite = true; this.main.dispose(); this.main.samples = 0; for (const t of [this.fxRay, this.ray, this.st2]) { this.r.setRenderTarget(t); this.r.setClearColor(0, 1); this.r.clear(); } this.r.setRenderTarget(null); }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  render(scene, cam, o) {
    const r = this.r, D = this.mD.uniforms, P = this.mU.uniforms; if (!o.imp) { const g = scene.background; scene.background = null; cam.layers.set(2); r.setRenderTarget(this.dist); r.render(scene, cam); cam.layers.set(0); scene.background = g; } r.setRenderTarget(this.main); r.render(scene, cam);
    let s = this.main; this.dn.forEach((t, i) => { D.a.value = s.texture; D.p.value.set(1 / s.width, 1 / s.height); D.f.value = i ? 0 : 1; this.pass(this.mD, t); s = t; });
    let up = this.dn[this.N - 1]; for (let i = this.N - 2; i >= 0; i--) { P.a.value = up.texture; P.b.value = this.dn[i].texture; P.p.value.set(1 / up.width, 1 / up.height); P.k.value = 1; this.pass(this.mU, this.up[i]); up = this.up[i]; }
    const m = cam.position.clone().addScaledVector(MOON, 100).project(cam), vis = m.z < 1 ? clamp(1.7 - Math.max(Math.abs(m.x), Math.abs(m.y)), 0, 1) : 0; this.mR.uniforms.a.value = this.dn[2].texture; this.mR.uniforms.m.value.set(m.x * .5 + .5, m.y * .5 + .5); this.mR.uniforms.k.value = vis * .07; if (!this.lite) this.pass(this.mR, this.ray);
    // 가장 강한 이펙트 조명에서 뻗어 나오는 빛줄기와 가로 번짐
    if (!this.lite) { let k = 0; if (o.src) { const q = o.src.p.clone().project(cam); if (q.z < 1 && Math.abs(q.x) < 1.6 && Math.abs(q.y) < 1.6) { k = Math.min(.07, o.src.i * .0013); this.mR.uniforms.m.value.set(q.x * .5 + .5, q.y * .5 + .5); } } this.mR.uniforms.k.value = k; this.pass(this.mR, this.fxRay);
    this.mS.uniforms.a.value = this.dn[1].texture; this.mS.uniforms.p.value = .0045; this.pass(this.mS, this.st1); this.mS.uniforms.a.value = this.st1.texture; this.mS.uniforms.p.value = .02; this.pass(this.mS, this.st2); }
    const u = this.u, vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.first || o.cut) this.prev.copy(vp); this.first = false;
    u.a.value = this.main.texture; u.bl.value = this.up[0].texture; u.ry.value = this.ray.texture; u.r2.value = this.fxRay.texture; u.sk.value = this.st2.texture; u.ds.value = this.dist.texture; u.dp.value = this.main.depthTexture; u.uInv.value.copy(vp).invert(); u.uPrev.value.copy(this.prev); this.prev.copy(vp); this.pass(this.mF, null);
  }
}
