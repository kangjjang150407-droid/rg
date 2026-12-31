// 참고 영상을 프레임 단위로 비교해 맞춘 핵심 VFX. 경계는 또렷하게, 면은 붓으로 칠한 듯, 번짐은 최소로
const AA = 'float aa(float x){ return clamp(x/max(fwidth(x),1e-5)+.5,0.,1.); } float N(vec2 p){ return texture2D(uNoise,p).r; } float H(vec2 p){ return texture2D(uNoise,p).a; }';
const RINGV = 'attribute float aR; varying vec2 vU; void main(){ vU=vec2(uv.x,aR); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
Object.assign(VFX.prototype, {
  // 머리(a1)에서 끝나는 한 바퀴짜리 고리. vU.x: 머리에서 뒤로 잰 각도(라디안), vU.y: 반지름 비율
  hoop(t, c, X, Y, a0, a1, r0, r1, life, frag, u, order) {
    const M = 144, P = [], uv = [], R = [], T = [], s = Math.sign(a1 - a0) || 1; for (let i = 0; i <= M; i++) { const d = i / M * TAU, a = a1 - s * d; for (const r of [r0, r1]) { P.push(...X.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(Y, Math.sin(a) * r).toArray()); uv.push(d, 0); R.push(r); } if (i < M) { const q = i * 2; T.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aR', new THREE.Float32BufferAttribute(R, 1)); g.setIndex(T);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREM, uniforms: { ...U, uAge: { value: 0 }, uLife: { value: life }, uSpan: { value: Math.abs(a1 - a0) }, uSd: { value: this.r() * 9 }, ...u }, vertexShader: RINGV, fragmentShader: `varying vec2 vU; uniform float uAge,uLife,uSpan,uSd; ${GN} ${AA} ${frag}` }));
    m.position.copy(c); m.renderOrder = order; return this.add(m, t, this.endFor(t, life));
  },
  // 미네 검기: 머리가 굵은 백열 칼날 + 서로 어긋난 얇은 타원 선 여러 겹. 호박색에서 회백색으로 식는다
  arc(t, c, X, Y, a0, a1, col = GOLD, o = {}) {
    const m = this.hoop(t, c, X, Y, a0, a1, .5, 1.3, (o.life ?? .42) * 1.15, `uniform vec3 uC; uniform float uI,uTh; void main(){ float k=uAge/uLife,g=1.-pow(1.-min(1.,k/.16),2.); float d=vU.x-(1.-g)*uSpan; if(d<0.) discard; float r=vU.y;
      vec3 C=vec3(0.); float A=0.; float cold=smoothstep(.22,.6,k); vec3 amb=mix(uC*vec3(.5,.72,1.5)+vec3(.0,.015,.02),vec3(.34,.35,.38),cold);
      for(int i=0;i<6;i++){ float f=float(i),sd=fract(sin(f*17.3+uSd)*91.7); float ri=1.03-.03*f+cos(d-sd*6.28)*(.04+.1*sd)+sin(d*2.+sd*9.)*.022+k*.05*(sd-.3); float wv=N(vec2(d*.09+sd*3.,sd)); float w=(.012+.34*wv*wv*wv*(.5+sd))*smoothstep(6.1,3.4+sd,d)*(1.-k*.5); float s=ri-r; float body=aa(s)*smoothstep(1.,0.,s/w); float br=.35+.9*smoothstep(.3,.75,H(vec2(d*.05+sd*5.,s*3.5+sd))); float ln=exp(-pow(s/.0045,2.)); float er=smoothstep(k*1.5-.75,k*1.5-.45,N(vec2(d*.12+sd*7.,.2+f*.13))); float vis=smoothstep(.3,.55,N(vec2(d*.1+sd*11.,.8+sd)))*.8+.2; float a=(body*.55*br+ln*.4*vis)*er*smoothstep(0.,.25,d)*smoothstep(6.2,4.6,d); C=C*(1.-a*.5)+amb*a*1.25; A=A+(1.-A)*a*.55; }
      float L=2.0*(1.-k*.35),q=clamp(1.-d/L,0.,1.); float w=uTh*1.15*pow(q,1.1)*(1.-smoothstep(.3,.8,k))*(.94+.12*H(vec2(d*.3+uSd,.4))); float s=1.-r; float bl=aa(s)*aa(w-s)*step(.001,w); float ed=smoothstep(0.,.35,s/max(w,1e-3))*smoothstep(1.,.6,s/max(w,1e-3));
      vec3 hot=mix(mix(uC,vec3(1.,.72,.26),.8)*2.4,vec3(3.4,3.1,2.5),ed); float ds=abs(s-w*.5)-w*.5; float gl=exp(-max(ds,0.)*17.)*smoothstep(0.,.5,q)*q*smoothstep(0.,.45,d)*(1.-smoothstep(.25,.7,k)); float th=exp(-pow(s/.006,2.))*smoothstep(4.6,1.5,d)*(1.-smoothstep(.25,.6,k));
      C=C*(1.-bl)+hot*bl+mix(uC,vec3(1.,.6,.2),.5)*gl*.6+vec3(2.6,1.9,1.)*th; A=max(A,bl); float e=smoothstep(1.,.7,k)*uI; gl_FragColor=vec4(C*e,A*e); }`, { uC: { value: col }, uI: { value: o.int ?? 1 }, uTh: { value: .13 + (o.th ?? .3) * .18 } }, o.order ?? 6);
    if (o.fleck !== 0) { this.flecks(t + .02, c, X, Y, a0, a1, o.fleck ?? 14); this.arcSparks(t, c, X, Y, a0, a1, col); } return m;
  },
  // 두 점을 잇는 평면 띠. vU.x: 0→1 진행 방향, vU.y: -1→1 폭 방향
  strip(t, a, b, w, life, frag, u, o = {}) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 24, 1), new THREE.ShaderMaterial({ ...PREM, depthTest: !o.over, uniforms: { ...U, uAge: { value: 0 }, uLife: { value: life }, uAa: { value: a }, uBb: { value: b }, uWd: { value: w }, uSd: { value: this.r() * 7 }, ...u }, vertexShader: 'varying vec2 vU; uniform vec3 uAa,uBb; uniform float uWd; void main(){ vU=vec2(uv.x,uv.y*2.-1.); vec3 A=(viewMatrix*vec4(uAa,1.)).xyz,B=(viewMatrix*vec4(uBb,1.)).xyz; vec2 d=normalize(B.xy-A.xy+1e-5); vec3 p=mix(A,B,uv.x); p.xy+=vec2(-d.y,d.x)*(uv.y-.5)*2.*uWd; gl_Position=projectionMatrix*vec4(p,1.); }', fragmentShader: `varying vec2 vU; uniform float uAge,uLife,uSd,uWd; ${GN} ${AA} ${frag}` }));
    m.renderOrder = o.order ?? 7; return this.add(m, t, this.endFor(t, life));
  },
  // 미네 베기: 뾰족한 황금 줄기 다발과 검은 먹선. 끝에는 점선으로 끊어지며 사라진다. 자로의 색이면 쐐기 베기로 바뀐다
  lance(t, a, b, w, col = GOLD, o = {}) {
    if (col !== GOLD && col !== HOT) return this.shard(t, a, b, w, col, o);
    const d = b.clone().sub(a), L = d.length(), life = o.life ?? .4;
    const m = this.strip(t, a, b, w * 1.9, life, `uniform vec3 uC; void main(){ float k=uAge/uLife,x=vU.x,y=vU.y; float grow=smoothstep(x-.05,x,k*10.); vec3 C=vec3(0.); float A=0.; float dash=smoothstep(.34,.5,k), W=(1.-smoothstep(.25,.55,k)*.8)*(1.-smoothstep(.75,1.,k)); vec3 gold=mix(uC,vec3(1.,.7,.24),.75);
      for(int i=0;i<6;i++){ float f=float(i),r1=fract(sin(f*12.9+uSd)*437.5),r2=fract(sin(f*78.2+uSd*3.)*151.7); float yi=(r1-.5)*.42*step(.5,f)+(r2-.5)*(x-.45)*(f<.5?.0:.75); float x0=r2*.2*step(.5,f),x1=1.-r1*.28*step(.5,f); float u=clamp((x-x0)/(x1-x0),0.,1.); float pk=.66; float tp=u<pk?pow(u/pk,1.25):pow((1.-u)/(1.-pk),.8); float base=f<.5?.24:(f<2.5?.1:.085); float n=N(vec2(x*1.6+r1*9.,f*.21+uSd))-.5, n2=H(vec2(x*1.1+r2*9.,f*.37))-.5; float wi=base*tp*(1.+n*1.1+n2*.5)*W; float e=y-yi-n*.07*(1.-tp); float in_=aa(wi-abs(e))*step(.0015,wi);
        float cn=x*(7.+r1*6.)+r2*9.-k*1.5,cu=fract(cn),ch=fract(sin(floor(cn)*91.7+f*13.)*43.7); float cw=.055*sqrt(max(0.,cu*(1.-cu)*4.-.25))*step(.42,ch)*(1.-smoothstep(.6,1.,k)); float ds=1.-dash; in_=mix(in_,aa(cw-abs(e))*step(.004,cw)*step(f,2.5),dash); float q=abs(e)/max(wi,1e-3); vec3 c; if(f>3.5) c=vec3(.012,.006,.002); else if(f>2.5) c=uC*vec3(.8,.62,.5)*.8; else c=mix(vec3(3.3,2.9,2.2),gold*1.7,smoothstep(.35,.95,q+(1.-tp)*.55)); if(f>3.5) in_*=(1.-dash)*.95; C=mix(C,c,in_); A=max(A,in_); if(f<2.5) C+=gold*exp(-max(abs(e)-wi,0.)*9.)*tp*ds*.22*W*(1.-in_); }
      float ed=smoothstep(1.,.7,abs(y))*grow; gl_FragColor=vec4(C*ed,A*ed); }`, { uC: { value: col } }, o);
    if (o.sparks !== 0) this.particles(t + .02, o.sparks ?? 14, (i, r) => ({ p: a.clone().addScaledVector(d, .15 + r() * .8).add(V((r() - .5) * w, (r() - .5) * w, 0)), v: d.clone().multiplyScalar((.6 + r() * 1.8) / L * 3), life: .2 + r() * .35, size: .03 + r() * .025 }), { col, drag: 2, grav: 0, stretch: .05, int: 1.2 }); return m;
  },
  // 자로 베기: 꺾인 윤곽의 납작한 쐐기. 흰색에서 살구색으로 식으며 가늘어진다
  shard(t, a, b, w, col = PEACH, o = {}) {
    const m = this.strip(t, a, b, w * 1.9, (o.life ?? .4) * .95, `uniform vec3 uC; void main(){ float k=uAge/uLife,x=vU.x,y=vU.y; float g=min(1.,k*9.); float W=(1.-pow(k,1.6))*g; float pk=.74; float up=x<pk?x/pk:(1.-x)/(1.-pk); float jag=(floor(N(vec2(x*.35+uSd,.3))*7.)/7.-.5)*.16; float wu=.42*up*(.85+jag)*W, wd=.3*(x<.9?pow(x/.9,1.1):(1.-x)/.1)*W; float e=y; float in_=aa(wu-e)*aa(e+wd)*step(.0008,wu); float hot=smoothstep(.5,.12,k)*smoothstep(.12,.42,x); vec3 fl=mix(uC*1.15+vec3(.05,.03,.02),vec3(2.9,2.6,2.3)*(uC/max(uC.r,max(uC.g,uC.b))*.3+.7),hot); float sh=smoothstep(-wd,wu,e); fl*=.86+.22*sh; float ds=max(max(e-wu,-e-wd),0.); float gl=exp(-ds*8.)*up*(1.-k)*(1.-in_); float ed=smoothstep(1.,.7,abs(y)); gl_FragColor=vec4((fl*in_+uC*gl*.42)*ed,in_*ed); }`, { uC: { value: col } }, o);
    if (o.sparks !== 0) { const d = b.clone().sub(a); this.particles(t + .02, Math.min(10, o.sparks ?? 8), (i, r) => ({ p: a.clone().addScaledVector(d, .3 + r() * .65), v: V((r() - .5) * 2.5, (r() - .3) * 2.5, 0), life: .25 + r() * .4, size: .035 + r() * .05 }), { kind: 'dot', col, drag: 3, grav: 3, stretch: 0 }); } return m;
  },
  // 자로 붓 고리: 또렷한 살구색 면, 찢긴 붓끝, 안쪽의 갈색 붓 자국과 먹
  brushRing(t, c, X, Y, a0, a1, th, life, lime, order) {
    return this.hoop(t, c, X, Y, a0, a1, .42, 1.16, life, `uniform vec3 uC; uniform float uTh,uL; void main(){ float k=uAge/uLife,g=1.-pow(1.-min(1.,k/.13),2.2); float d=vU.x-(1.-g)*uSpan; float r=vU.y; float rag=H(vec2(uSd,r*1.1))*.5+H(vec2(uSd+.3,r*3.1))*.22; float hd=d-rag*mix(.42,.3,uL); if(d<0.) discard;
      float R=1.+(N(vec2(d*.16+uSd,.7))-.5)*.02, s=R-r; float pr=mix(.72,1.,smoothstep(0.,1.1,d))*mix(1.,.2,smoothstep(1.,3.2,d))*mix(1.,.06,smoothstep(3.,5.7,d)); float thin=1.-smoothstep(.3,1.,k)*.75; float w=uTh*pr*thin;
      float br=H(vec2(d*.03+uSd,s*1.25+uSd*2.)), br2=N(vec2(d*.09+uSd*3.,s*1.1)); float cut=(br-.5)*1.5+(br2-.5)*.7; float inner=w*(1.+cut*.75*smoothstep(3.6,1.,d)); float head=aa(hd); float out_=aa(s);
      float body=out_*aa(inner-s)*head*step(.002,w); float tongue=out_*aa(w*1.75-s)*aa(br-.6)*head*smoothstep(2.8,1.6,d);
      float rim=out_*aa(.013*(1.-k*.5)-s)*smoothstep(6.1,5.2,d)*head;
      float cold=smoothstep(.36,.78,k+(br2-.5)*.35+s*.5); vec3 lite=uC*mix(1.12,1.5,uL)+vec3(.05,.035,.03); vec3 pe=mix(uC*.82,lite,smoothstep(inner,0.,s)); pe*=.94+.12*br2; vec3 brown=mix(vec3(.11,.035,.012),vec3(.035,.032,.0),uL); pe=mix(pe,brown*(.5+br*1.2),cold);
      float dw=(uTh*1.95+.07)*smoothstep(5.4,2.,d)*thin+.004; float dk=out_*smoothstep(dw,dw*.45,s+(br-.5)*.14)*head*smoothstep(.1,.9,d)*smoothstep(.22,.42,br2+.12); float dark=dk*mix(.9,.55,uL)*(1.-smoothstep(.6,1.,k)); vec3 dc=mix(vec3(.012,.006,.004),brown*2.3,smoothstep(.3,.7,br2*.6+br*.45)*smoothstep(5.,1.5,d));
      float ink=out_*aa(H(vec2(d*.07+uSd*5.,s*3.4))-.7)*smoothstep(.42,.12,s)*smoothstep(2.4,3.6,d)*smoothstep(6.1,5.,d)*.8*(1.-k);
      vec3 C=dc*dark; float A=dark; C=mix(C,vec3(.004),ink); A=max(A,ink); float bd=max(max(body,tongue),rim); C=mix(C,pe,bd); A=max(A,bd); float gl=exp(-max(-s,0.)*22.)*(1.-out_)*smoothstep(4.5,1.,d)*(1.-smoothstep(.2,.6,k)); C+=uC*gl*.3; float die=smoothstep(k*2.2-1.35,k*2.2-1.2,br*.5+br2*.5); gl_FragColor=vec4(C*die,A*die); }`, { uC: { value: lime ? LIME : PEACH }, uTh: { value: lime ? th * .62 : th * .62 }, uL: { value: lime ? 1 : 0 } }, order);
  },
  // 자로 돌진 광선: 완전히 곧은 형광 선 여러 줄과 어두운 띠
  hline(t, p, dir, len, w = .5, life = .34) {
    return this.strip(t, p.clone(), p.clone().add(V(dir * len, 0, .02)), w, life, `uniform vec3 uC; void main(){ float k=uAge/uLife,x=vU.x,y=vU.y; vec3 C=vec3(0.); float gr=smoothstep(x-.04,x,k*9.),fa=1.-smoothstep(.45,1.,k); float dk=smoothstep(.62,.5,abs(y+.05))*.5+smoothstep(.16,.1,abs(y-.6))*.4; float A=dk*smoothstep(0.,.1,x)*smoothstep(1.,.6,x)*fa;
      for(int i=0;i<6;i++){ float f=float(i),r1=fract(sin(f*31.7+uSd)*51.3),r2=fract(sin(f*11.1+uSd*2.)*97.1); float yi=f<.5?0.:(r1-.5)*(f<3.5?.3:1.1); float wi=(f<.5?.075:.018+.016*r2)*(1.-k*.85)*smoothstep(1.02,.35+.4*r2,x)*smoothstep(-.01,.3,x); float in_=aa(wi-abs(y-yi)); C=mix(C,f<.5?mix(vec3(2.6,2.7,1.5),uC*1.9,smoothstep(.2,.9,abs(y-yi)/max(wi,1e-3))):uC*1.5,in_); A=max(A,in_); C+=uC*exp(-abs(y-yi)*(f<.5?9.:22.))*(f<.5?.4:.08)*smoothstep(1.,.4,x)*(1.-k); } float ed=smoothstep(1.,.8,abs(y)); gl_FragColor=vec4(C*fa*gr*ed,A*gr*ed); }`, { uC: { value: LIME } }, { order: 6 });
  },
  // 날 끝의 반짝임: 작은 핵과 아주 가늘고 긴 가로선
  flare(t, p, s, col, life = .16) { const hot = col.clone().lerp(new THREE.Color(1, .92, .72), .7); return this.quad(t, life, 'uniform vec3 uC,uH; void main(){ float k=uAge/uLife; vec2 q=vU*vec2(1.,1.); float r=length(q*vec2(1.,1.2)); float e=1.-pow(k,2.); float x=abs(q.x); float th=.012*(1.-x)*e+.0015; float ln=smoothstep(th,th*.3,abs(q.y))*(1.-x)*(1.-x); float c=smoothstep(.032*e,.012*e,r); float g=exp(-r*9.)*.7; gl_FragColor=vec4((uH*(ln*2.2+c*3.)+uC*(g+exp(-abs(q.y)*26.)*pow(1.-x,3.)*.5))*e*smoothstep(1.,.6,r),1.); }', { uC: { value: col }, uH: { value: hot }, uS: { value: s } }, m => m.position.copy(p), { order: 9, mat: { depthTest: false }, vert: 'varying vec2 vU; uniform float uS,uAge,uLife; void main(){vU=uv*2.-1.; vec4 m=modelViewMatrix*vec4(0,0,0,1); m.xy+=position.xy*uS*(.9+.3*uAge/uLife); gl_Position=projectionMatrix*m;}' }); },
  // 타격: 방사형으로 튀는 캡슐 불똥과 짧은 굴절 파동
  impact(t, p, s = 1, col = GOLD) {
    this.particles(t, 10 + 8 * s | 0, (i, r) => { const a = r() * TAU, q = V(Math.cos(a), Math.sin(a), (r() - .5) * .5); return { p: p.clone().addScaledVector(q, (.15 + r() * .35) * s), v: q.multiplyScalar((3 + r() * 9) * s), life: .16 + r() * .3, size: .026 + r() * .026 }; }, { col, drag: 7, grav: 0, stretch: .035, int: 1.3 });
    this.warpBall(t, p, 1.3 * s, .3, .018 * Math.min(1.4, s));
  },
  // 가시 왕관 폭발: 속이 빈 주황 붓 폭발
  spike(t, p, R, col = GOLD, o = {}) {
    this.bb(t, o.front ? p : p.clone().add(V(0, 0, -.45)), R * 1.9, (o.life ?? .32) * 1.1, `uniform vec3 uC; uniform float uSd; ${AA} void main(){ float k=uAge/uLife,e=1.-pow(1.-min(1.,k*1.6),3.); float r=length(vU),a=atan(vU.y,vU.x)/6.2832; float n=H(vec2(a*2.+uSd,.31)),n2=N(vec2(a*3.+uSd,r*.5-k*.2)); float tr=abs(fract(a*13.+n*.8)-.5)*2.; float O=(.42+.3*pow(tr,1.8)*(.5+n)+.1*n)*(.62+e*.42); float I=(.16+.5*k+.14*n2)*(.7+e*.4); float br=H(vec2(a*5.+uSd,r*.45)); float m=smoothstep(O,O-.05-.03*n,r)*smoothstep(I-.02,I+.16,r+(br-.5)*.2); float die=smoothstep(k*1.9-1.,k*1.9-.75,n2*.6+br*.4); vec3 c=mix(uC*vec3(.75,.75,.8)+vec3(0.,.03,.02),uC*vec3(1.1,1.3,1.6)+vec3(.05,.05,.03),smoothstep(I,O,r)*.7+br*.3); float A=m*die*.86*(1.-k*.5); gl_FragColor=vec4(c*A,A*.85); }`, { uC: { value: col }, uSd: { value: this.r() * 5 } }, { mat: PREM, order: o.front ? 6 : 1 });
    this.sparks(t, p, (o.n ?? 40) * .5 | 0, o.sp ?? 13, col, { size: 1.1, drag: 6, grav: 2 });
  },
});
