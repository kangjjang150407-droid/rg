// 참고 영상을 분석해 새로 만든 미네 전용 VFX: 황금 타원 검기, 불꽃 창 베기, 가시 폭발, 백연 돌진, 구름 문양, 불기둥
const GOLD = new THREE.Color(1, .27, .035), CRIM = new THREE.Color(1, .035, .03);
const PREM = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const RAMP = 'vec3 ramp(vec3 c,float h){ vec3 y=mix(c,vec3(1.,.7,.25),.55)*1.9; return h<.5?mix(vec3(0.),c,h*2.):(h<.8?mix(c,y,(h-.5)/.3):mix(y,vec3(2.9,2.6,2.1),(h-.8)/.2)); }';
const BB = 'varying vec2 vU; uniform float uS,uRot; uniform vec2 uAsp; void main(){vU=uv*2.-1.; vec4 m=modelViewMatrix*vec4(0,0,0,1); float c=cos(uRot),s=sin(uRot); vec2 p=position.xy*uS*uAsp; m.xy+=mat2(c,s,-s,c)*p; gl_Position=projectionMatrix*m;}';
Object.assign(VFX.prototype, {
  bb(t, p, s, life, frag, u = {}, o = {}) { return this.quad(t, life, frag, { uS: { value: s }, uRot: { value: o.rot || 0 }, uAsp: { value: new THREE.Vector2(...(o.asp || [1, 1])) }, ...u }, m => m.position.copy(p), { vert: BB, order: 5, ...o }); },
  // 타원 검기: X,Y는 반지름을 포함한 축 벡터. 머리는 백열, 꼬리는 호박색에서 회백색으로 식는다
  arc(t, c, X, Y, a0, a1, col = GOLD, o = {}) {
    const N = 110, P = [], uv = [], T = [], th = o.th ?? .3; for (let i = 0; i <= N; i++) { const k = i / N, a = lerp(a0, a1, k), dz = V(0, 0, (o.dz || 0) * (k - .5)); for (const v of [0, 1]) { const r = lerp(1 - th, 1.02, v); P.push(...X.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(Y, Math.sin(a) * r).add(dz).toArray()); uv.push(k, v); } if (i < N) { const q = i * 2; T.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(T); const life = o.life ?? .42;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...U, uAge: { value: 0 }, uLife: { value: life }, uC: { value: col }, uI: { value: o.int ?? 1 }, uSd: { value: this.r() * 9 } }, vertexShader: 'varying vec2 vU; void main(){vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 vU; uniform float uAge,uLife,uI,uSd; uniform vec3 uC; ${GN} ${RAMP} void main(){ float k=uAge/uLife, h=1.-pow(1.-min(1.,k/.2),2.); float d=h-vU.x; if(d<0.) discard; float v=vU.y;
        float n=texture2D(uNoise,vec2(vU.x*.55+uSd,v*.9+uSd)).r, s=texture2D(uNoise,vec2(vU.x*.18+uSd,v*2.3)).a; float w=mix(.95,.22,smoothstep(0.,.75,d))*(1.-k*.55);
        float body=smoothstep(1.-w-.06,1.-w+.22,v+(n-.5)*.35)*smoothstep(1.,.965,v); float lines=smoothstep(.5,.72,s)*smoothstep(.0,.5,v)*(1.-smoothstep(.96,1.,v));
        float cut=smoothstep(k*1.5-.75,k*1.5-.35,n+(1.-d)*.35); float heat=clamp(exp(-d*3.4)*(1.25-k*1.1)+smoothstep(.86,.95,v)*.35*(1.-d)*(1.-k),0.,1.); float cold=smoothstep(.35,.75,k);
        vec3 c=ramp(uC,heat*body)*body+uC*lines*.75*exp(-d*1.4); c=mix(c,vec3(dot(c,vec3(.4,.4,.2)))*vec3(.85,.9,1.)*.8+vec3(.35)*lines*(1.-k),cold); gl_FragColor=vec4(c*cut*smoothstep(1.,.75,k)*uI,1.); }` }));
    m.position.copy(c); m.renderOrder = o.order ?? 6; this.add(m, t, this.endFor(t, life)); if (o.fleck !== 0) { this.flecks(t + .02, c, X, Y, a0, a1, o.fleck ?? 14); this.arcSparks(t, c, X, Y, a0, a1, col); } return m;
  },
  flecks(t, c, X, Y, a0, a1, n) { return this.particles(t, n, (i, r) => { const a = lerp(a0, a1, r()), q = c.clone().addScaledVector(X, Math.cos(a) * (.8 + r() * .3)).addScaledVector(Y, Math.sin(a) * (.8 + r() * .3)); return { p: q, v: X.clone().multiplyScalar(-Math.sin(a) * .7).addScaledVector(Y, Math.cos(a) * .7).multiplyScalar(1 + r()), life: .3 + r() * .4, size: .035 + r() * .055 }; }, { kind: 'ink', drag: 2.5, grav: 0, stretch: .01 }); },
  arcSparks(t, c, X, Y, a0, a1, col) { return this.particles(t, 16, (i, r) => { const k = r(), a = lerp(a0, a1, k), s = Math.sign(a1 - a0); return { p: c.clone().addScaledVector(X, Math.cos(a)).addScaledVector(Y, Math.sin(a)), v: X.clone().multiplyScalar(-Math.sin(a) * s).addScaledVector(Y, Math.cos(a) * s).multiplyScalar(2 + r() * 4), life: .2 + r() * .4, size: .02 + r() * .02, delay: k * .06 }; }, { col, drag: 3, grav: 3, stretch: .04, int: 1.2 }); },
  // 불꽃 창 베기: a->b 직선. 밝은 심, 주황 화염, 검은 먹선
  lance(t, a, b, w, col = GOLD, o = {}) {
    const life = o.life ?? .4, g = new THREE.PlaneGeometry(1, 1, 24, 1);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREM, depthTest: !o.over, uniforms: { ...U, uAge: { value: 0 }, uLife: { value: life }, uC: { value: col }, uAa: { value: a }, uBb: { value: b }, uWd: { value: w }, uSd: { value: this.r() * 7 }, uDir: { value: o.side ?? 1 } },
      vertexShader: 'varying vec2 vU; uniform vec3 uAa,uBb; uniform float uWd; void main(){ vU=vec2(uv.x,uv.y*2.-1.); vec3 A=(viewMatrix*vec4(uAa,1.)).xyz,B=(viewMatrix*vec4(uBb,1.)).xyz; vec2 d=normalize(B.xy-A.xy+1e-5); vec3 p=mix(A,B,uv.x); p.xy+=vec2(-d.y,d.x)*(uv.y-.5)*2.*uWd; gl_Position=projectionMatrix*vec4(p,1.); }',
      fragmentShader: `varying vec2 vU; uniform float uAge,uLife,uSd,uDir; uniform vec3 uC; ${GN} ${RAMP} void main(){ float k=uAge/uLife,x=vU.x,y=vU.y*uDir; float grow=smoothstep(x-.12,x,k*9.); float sh=pow(max(0.,1.-x),.55)*smoothstep(0.,.14,x)*1.15;
        float n=texture2D(uNoise,vec2(x*.55-uAge*.9+uSd,y*.22+uSd)).r, m=texture2D(uNoise,vec2(x*.3-uAge*.5+uSd*2.,y*.55)).a, f=texture2D(uNoise,vec2(x*1.6+uSd,y*.35)).a;
        float w=sh*(1.-k*k*.9)*(.55+n*.75); float e=smoothstep(w,w-.13,abs(y)); float core=smoothstep(w*.55,0.,abs(y+w*.18)); float brk=smoothstep(k*1.5-.75,k*1.5-.55,m); float cold=smoothstep(.45,.85,k);
        float ink=smoothstep(.56,.68,m+y*.16)*smoothstep(.05,.3,abs(y)/max(w,.01))*(1.-core); vec3 c=ramp(uC,clamp(core*1.05+n*.32,0.,1.)); c=mix(c,vec3(dot(c,vec3(.33))),cold); float a=e*brk*grow; gl_FragColor=vec4(c*a*(1.-ink)*(1.25-k),a*max(ink,.35)*(1.-k*k)); }` }));
    m.renderOrder = o.order ?? 7; this.add(m, t, this.endFor(t, life)); const d = b.clone().sub(a), L = d.length(); if (o.sparks !== 0) this.particles(t + .02, o.sparks ?? 16, (i, r) => ({ p: a.clone().addScaledVector(d, r()).add(V((r() - .5) * w, (r() - .5) * w, 0)), v: d.clone().multiplyScalar((.6 + r() * 1.8) / L * 3), life: .25 + r() * .4, size: .022 + r() * .025 }), { col, drag: 2, grav: 0, stretch: .06, int: 1.3 }); return m;
  },
  // 가시 모양 폭발 고리와 방사형 불꽃
  spike(t, p, R, col = GOLD, o = {}) {
    this.bb(t, o.front ? p : p.clone().add(V(0, 0, -.45)), R * 2.1, o.life ?? .32, `uniform vec3 uC; uniform float uSd; void main(){ float k=uAge/uLife,e=1.-pow(1.-k,4.); float r=length(vU),a=atan(vU.y,vU.x)/6.2832; float st=floor(k*7.)*.13; float n=texture2D(uNoise,vec2(a*3.+uSd+st,.31)).a; float sp=abs(fract(a*15.+n*1.2)-.5)*2.; float out_=(.5+.28*pow(sp,1.6)+n*.2)*(.45+e*.6); float in_=e*e*.86*(.7+n*.4); float m=smoothstep(out_,out_-.025,r)*smoothstep(in_-.06,in_+.05,r); float ray=smoothstep(.62,.85,texture2D(uNoise,vec2(a*7.+uSd,.6)).a)*smoothstep(.75*e+.1,.2,r)*smoothstep(e*.3,e*.3+.12,r); vec3 c=mix(uC*.9,mix(uC,vec3(1.,.7,.3),.2)*1.5,smoothstep(out_*.4,out_,r)*.5+n*.25); float A=m*(1.-k*.7)*.88; gl_FragColor=vec4(c*A+mix(uC,vec3(1.,.9,.7),.7)*ray*2.6*(1.-k)+vec3(1.,.8,.5)*exp(-r*r*60.)*2.2*(1.-smoothstep(0.,.3,k)),A*.75); }`, { uC: { value: col }, uSd: { value: this.r() * 5 } }, { mat: PREM, order: o.front ? 6 : 1 });
    this.sparks(t, p, o.n ?? 40, o.sp ?? 13, col, { size: 1.5, drag: 5, grav: 2 });
  },
  // 돌진 출발: 백열 섬광 + 흰 연기 + 초승달 충격파
  dash(t, p, dir, col = GOLD, o = {}) {
    const s = o.s ?? 1, q = p.clone().add(V(-dir * .3, .55, .05));
    this.bb(t, q, 2.3 * s, .2, 'uniform vec3 uC; uniform float uSd; void main(){ float k=uAge/uLife; vec2 q=vU*(1.+k*.4); float n=texture2D(uNoise,q*.42+uSd-vec2(0.,k*.3)).r*.65+texture2D(uNoise,q*1.1+uSd).a*.5; float r=length(q*vec2(.85,1.)); float m=smoothstep(.0,.16,n*1.25-r*.95-k*.35); gl_FragColor=vec4((vec3(1.7)*m+uC*exp(-r*3.5)*1.*(1.-r))*(1.-k*k)*smoothstep(1.,.8,r),1.); }', { uC: { value: col }, uSd: { value: this.r() * 5 } }, { asp: [1.25, 1] });
    this.particles(t, 24, (i, r) => ({ p: q.clone().add(V((r() - .5) * .4, (r() - .5) * .6, (r() - .5) * .5)), v: V(-dir * (2 + r() * 9), (r() - .35) * 1.6, (r() - .5) * 1.2).multiplyScalar(s), life: .3 + r() * .55, size: (.7 + r() * .9) * s }), { kind: 'smoke', col: new THREE.Color(.34, .36, .41), drag: 4.2, grav: -.4, int: .95 });
    this.sparks(t, q, 34, 11 * s, col, { dir: V(-dir, .35, 0), spread: .8, size: 1.7, drag: 4, grav: 5 }); this.crescent(t, p.clone().add(V(dir * .55, .85, .06)), dir, 1.5 * s);
    this.light(t, q, col, 30, 11);
  },
  crescent(t, p, dir, s, col = new THREE.Color(.75, .8, .9)) { return this.bb(t, p, s * 2, .26, 'uniform vec3 uC; void main(){ float k=uAge/uLife; vec2 q=vU; q.x+=.55; float r=length(q),a=atan(q.y,q.x); float R=.72+k*.32,w=.3*pow(max(0.,cos(a*1.15)),.7)*(1.-k*.4); float n=texture2D(uNoise,vec2(a*.35,r*.5-k)).r; float m=smoothstep(R-w,R,r+(n-.5)*.14)*smoothstep(R+.02,R-.005,r)*step(abs(a),1.35); gl_FragColor=vec4(uC*m*(.5+n)*pow(1.-k,1.2)*1.7,1.); }', { uC: { value: col } }, { asp: [dir, 1.25] }); },
  // 상서로운 구름 문양 (캔버스에 직접 그린 선화)
  cloudTex() {
    if (this._ct) return this._ct; const c = document.createElement('canvas'); c.width = 512; c.height = 320; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
    const sp = (x, y, r, a, d, turns) => { g.beginPath(); for (let i = 0; i <= 60; i++) { const k = i / 60, R = r * (1 - k * .88), A = a + d * k * turns * TAU; g.lineTo(x + Math.cos(A) * R, y + Math.sin(A) * R); } g.stroke(); };
    g.lineWidth = 13; g.beginPath(); g.moveTo(18, 262); g.bezierCurveTo(60, 262, 90, 235, 104, 205); g.bezierCurveTo(70, 150, 140, 95, 196, 128); g.bezierCurveTo(205, 40, 330, 18, 366, 96); g.bezierCurveTo(440, 60, 512, 130, 470, 196); g.bezierCurveTo(500, 262, 430, 290, 392, 262); g.stroke();
    g.beginPath(); g.moveTo(18, 262); g.bezierCurveTo(120, 285, 180, 262, 236, 262); g.stroke(); g.lineWidth = 11; sp(196, 178, 50, -1.5, 1, 1.35); sp(330, 130, 46, -2.4, 1, 1.4); sp(410, 200, 44, -.9, 1, 1.3); sp(276, 236, 34, 2.6, 1, 1.25);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return this._ct = t;
  },
  cloud(t, p, s, col = new THREE.Color(1, 1, 1), life = .7, dir = 1) { return this.bb(t, p, s, life, 'uniform sampler2D uTex; uniform vec3 uC; void main(){ float k=uAge/uLife; vec2 q=vU*.5+.5; q.x+=k*.04; float a=texture2D(uTex,q).r; float rv=smoothstep(q.x-.1,q.x,k*4.5); float n=texture2D(uNoise,q*.8).r; float ds=smoothstep(k*1.8-1.,k*1.8-.75,n); gl_FragColor=vec4(uC*a*rv*ds*1.25*(1.-k*.5),1.); }', { uTex: { value: this.cloudTex() }, uC: { value: col } }, { asp: [dir, .625], order: 8 }); },
  // 땅에서 솟은 암석 줄
  rubble(t, p, len, dir, n = 26, o = {}) {
    this.particles(t, n, (i, r) => { const k = r(); return { p: p.clone().add(V(dir * k * len, .02, -.12 - r() * .7)), v: V(dir * .5, .3 + r() * .9 * k, 0), life: 5 + r() * 2, size: (.12 + r() * .3) * (.5 + k * .8), delay: k * .06 }; }, { kind: 'rock', geo: this.rockGeo(), drag: 9, grav: .5, base: new THREE.Color(.2, .17, .14), col: new THREE.Color(0, 0, 0) });
    this.toonRocks(t, p.clone().add(V(dir * len * .6, 0, 0)), o.n ?? 12, o.sp ?? 8, .34, { dir: V(dir * .7, .8, .1) });
  },
  toonRocks(t, p, n, sp, size, o = {}) { return this.rocks(t, p, n, sp, size, { base: new THREE.Color(.17, .135, .1), up: 1.3, ...o }); },
  // 바닥에 길게 번지는 붉은 자국
  streak(t, p, len, dir, w = .7) { return this.quad(t, 99, 'uniform float uSd; void main(){ float x=vU.x*.5+.5,y=vU.y; float g=1.-exp(-uAge*22.); float n=texture2D(uNoise,vec2(x*.35+uSd,y*.9+uSd)).a, m=texture2D(uNoise,vec2(x*1.5+uSd,y*.4)).r; float sh=pow(max(0.,1.-x),.6)*smoothstep(0.,.05,x); float a=smoothstep(.42,.6,n*(1.-abs(y)*.8)+sh*.22-.06+(m-.5)*.2)*step(x,g)*smoothstep(1.,.7,abs(y))*sh; gl_FragColor=vec4(vec3(.42,.012,.012)*a,a*.9); }', { uSd: { value: this.r() * 6 } }, m => { m.rotation.x = -PI / 2; m.scale.set(len * dir, w, 1); m.position.copy(p).add(V(dir * len / 2, 0, 0)).setY(.022 + this.r() * .004); }, { order: 1, mat: PREM }); },
  // 땅을 뚫는 불기둥 (필살 착탄)
  pillar(t, p, H, w, col = GOLD, big = 1) {
    this.lance(t, p.clone().setY(H), p.clone().setY(-.4), w, col, { life: .75, sparks: 40 }); const g = p.clone().setY(.03), q = p.clone().setY(.35);
    this.quad(t, .6, 'uniform vec3 uC; uniform float uSd; void main(){ float k=uAge/uLife,r=length(vU),a=atan(vU.y,vU.x)/6.2832; float n=texture2D(uNoise,vec2(a*4.,.2+uSd)).a,m=texture2D(uNoise,vec2(a*9.,.7)).r; float e=1.-pow(1.-k,3.); float ry=smoothstep(.35,.85,n)*smoothstep(e*(.5+m*.7),0.,r); gl_FragColor=vec4((uC*ry*1.9+mix(uC,vec3(1.),.4)*exp(-r*8.)*3.)*pow(1.-k,1.3),1.); }', { uC: { value: col }, uSd: { value: this.r() } }, m => { m.rotation.x = -PI / 2; m.position.copy(g).setY(.06); m.scale.setScalar(13 * big); });
    this.bb(t, q, 3.8 * big, .4, 'uniform vec3 uC; void main(){ float k=uAge/uLife,r=length(vU*vec2(.8,1.25)); float n=texture2D(uNoise,vU*.4).r; float m=smoothstep(0.,.35,n*1.3-r*1.05-k*.4); gl_FragColor=vec4((vec3(1.5,1.2,.8)*m*n*1.6+uC*exp(-r*3.)*1.2*(1.-r))*(1.-k)*smoothstep(1.,.75,r),1.); }', { uC: { value: col } }, { order: 8 });
    for (let i = 0; i < 9; i++) { const a = lerp(-1.25, 1.25, i / 8) + (this.r() - .5) * .15, L = (1.6 + this.r() * 2.3) * big; this.lance(t + .02, q.clone().setY(.1), q.clone().add(V(Math.sin(a) * L, Math.cos(a) * L * .85, (this.r() - .5))), .17 * big, col, { life: .3, sparks: 0, order: 6 }); }
    this.smoke(t + .03, p, 34, 8 * big, 2.1, { col: new THREE.Color(.17, .18, .21), flat: 1.05, life: 1.6, drag: 3.4, int: .8, lit: col.clone().multiplyScalar(.35) }); this.crack(t, p, 4.2 * big, col, 0, this.r() * 5); this.ring(t, p, 7 * big, col, .6); this.dome(t, q, 4.5 * big, col, .4);
    this.toonRocks(t, p, 40, 12, .5, { area: 1.4 }); this.sparks(t, q, 110, 17, col, { size: 1.6, dir: V(0, .7, 0), spread: 1 }); this.light(t, p.clone().setY(1.2), col, 90, 4.5);
  },
});
// 날아가는 황금 검기
VFX.prototype.wave = function (t, p, dir, sp, life, s = 1.5, col = GOLD) {
  this.bb(t, p, s, life, 'uniform vec3 uC; void main(){ float k=uAge/uLife; vec2 q=vU; q.x+=.45; float r=length(q),a=atan(q.y,q.x); float w=.42*pow(max(0.,cos(a*1.12)),.8); float n=texture2D(uNoise,vec2(a*.4,r*.6-uAge*2.)).r; float m=smoothstep(.98-w,.98,r+(n-.5)*.16)*smoothstep(1.,.975,r)*step(abs(a),1.38); float e=smoothstep(.86,.97,r); gl_FragColor=vec4(mix(uC,vec3(1.,.85,.5),e*.8)*m*(1.2+e*2.4)*smoothstep(0.,.08,k),1.); }', { uC: { value: col } }, { asp: [dir, 1.3], up: (T, a, o) => o.position.x = p.x + dir * sp * a });
  this.particles(t, 26, (i, r) => { const k = r(); return { p: p.clone().add(V(dir * sp * life * k, (r() - .5) * s * 1.5, 0)), v: V(dir * (2 + r() * 5), (r() - .5) * 1.5, 0), life: .2 + r() * .35, size: .025 + r() * .03, delay: k * life }; }, { col, drag: 3, grav: 1, stretch: .05, int: 1.2 });
};
