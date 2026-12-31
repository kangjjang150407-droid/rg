// 참고 영상을 분석해 새로 만든 자로 전용 VFX: 살구색 붓 원형 검기, 형광 노랑 보조 검기, 수평 광선, 노란 지면 폭발
const LIME = new THREE.Color(.74, .92, .02), PEACH = new THREE.Color(.95, .3, .13);
Object.assign(VFX.prototype, {
  brushRing(t, c, X, Y, a0, a1, th, life, lime, order) {
    const N = 120, P = [], uv = [], T = []; for (let i = 0; i <= N; i++) { const k = i / N, a = lerp(a0, a1, k); for (const v of [0, 1]) { const r = lerp(1 - th, 1.03, v); P.push(...X.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(Y, Math.sin(a) * r).toArray()); uv.push(k, v); } if (i < N) { const q = i * 2; T.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(T);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREM, uniforms: { ...U, uAge: { value: 0 }, uLife: { value: life }, uL: { value: lime ? 1 : 0 }, uC: { value: lime ? LIME : PEACH }, uSd: { value: this.r() * 9 } }, vertexShader: 'varying vec2 vU; void main(){vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 vU; uniform float uAge,uLife,uL,uSd; uniform vec3 uC; ${GN} void main(){ float k=uAge/uLife,x=vU.x,v=vU.y; float h=1.-pow(1.-min(1.,k/.16),2.5);
        float n=texture2D(uNoise,vec2(x*.4+uSd,v*.7)).r, s=texture2D(uNoise,vec2(x*.16+uSd,v*2.6+uSd)).a, rag=texture2D(uNoise,vec2(uSd,v*1.9)).a; float d=h-x-rag*.07; if(d<0.) discard;
        float w=mix(.98,.1,pow(smoothstep(0.,.95,d),.8))*(1.-k*.45); float top=smoothstep(1.,.975,v);
        float band=smoothstep(1.-w*.55,1.-w*.55+.05,v+(n-.5)*.16)*top; float in_=smoothstep(1.-w*1.7,1.-w*.7,v)*smoothstep(.36,.62,s+.1)*top*(1.-uL);
        float cool=smoothstep(.45,.85,k); float die=smoothstep(k*1.9-1.,k*1.9-.75,n*.7+s*.5);
        vec3 br=mix(vec3(.13,.035,.012),vec3(.02,.006,.003),s); vec3 hot=mix(uC*1.25,mix(uC,vec3(1.,.95,.7),.45)*1.9,smoothstep(.86,.97,v)*(1.-d)+uL*.35); hot=mix(hot,br,cool*(1.-uL)*.85);
        float A=max(band,in_*.85)*die*smoothstep(1.,.85,k); gl_FragColor=vec4(mix(br,hot,band)*A,A*(1.-uL*.6)); }` }));
    m.position.copy(c); m.renderOrder = order; return this.add(m, t, this.endFor(t, life));
  },
  // 원형 대검기: 살구색 큰 고리 + 안쪽 갈색 붓 자국 + 형광 노랑 보조 검기 + 바깥 방울
  jarc(t, c, X, Y, a0, a1, o = {}) {
    const k = o.k ?? 1.18, x = X.clone().multiplyScalar(k), y = Y.clone().multiplyScalar(k), s = Math.sign(a1 - a0), life = o.life ?? .5; this.brushRing(t, c, x, y, a0, a1, o.th ?? .4, life, 0, 6);
    if (o.lime !== 0) { this.brushRing(t + .015, c.clone().add(V(0, 0, .03)), x.clone().multiplyScalar(.74).addScaledVector(y, .1), y.clone().multiplyScalar(.62).addScaledVector(x, -.12), a0 + s * .5, a1 - s * .5, .2, life * .85, 1, 7); this.arcSparks(t, c, x.clone().multiplyScalar(.74), y.clone().multiplyScalar(.62), a0, a1, LIME); }
    this.particles(t + .01, 18, (i, r) => { const q = r(), a = lerp(a0, a1, q), R = 1.04 + r() * .1; return { p: c.clone().addScaledVector(x, Math.cos(a) * R).addScaledVector(y, Math.sin(a) * R), v: x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)).multiplyScalar(.5 + r()), life: .25 + r() * .35, size: .03 + r() * .035, delay: q * .07 }; }, { col: PEACH, drag: 4, grav: 1.5, stretch: 0, int: 1.1 });
  },
  // 교차 창 베기: 희고 뜨거운 살구색 + 얇은 형광 노랑
  jcross(t, p, d, ti = .15, s = 1) { const X = (r, a) => V(Math.cos(a) * r, Math.sin(a) * r, .1); this.lance(t, p.clone().add(X(-2.6 * s * d, ti)), p.clone().add(X(2.9 * s * d, ti)), .3 * s, PEACH, { life: .38, sparks: 12 }); this.lance(t + .03, p.clone().add(X(-1.9 * s * d, -ti * 1.4)), p.clone().add(X(2.1 * s * d, -ti * 1.4)), .16 * s, LIME, { life: .34, sparks: 12 }); },
  // 화면을 가로지르는 얇은 수평 광선 다발
  hline(t, p, dir, len, w = .5, life = .34) { return this.bb(t, p.clone().add(V(dir * len / 2, 0, .02)), len / 2, life, 'uniform vec3 uC; uniform float uSd; void main(){ float k=uAge/uLife,x=vU.x,y=vU.y; float n=texture2D(uNoise,vec2(x*.05+uSd-uAge*.6,y*1.3+uSd)).a, m=texture2D(uNoise,vec2(x*.09+uSd,y*3.1)).a; float en=smoothstep(1.,.55,abs(x)),g=smoothstep(x*.5+.4,x*.5+.5,k*7.); float core=exp(-y*y*220.*(1.+k*8.)); float ln=smoothstep(.6,.72,n)*exp(-y*y*5.); float dk=smoothstep(.35,.6,m)*exp(-y*y*3.)*.55; float f=(1.-k)*en*g; gl_FragColor=vec4((mix(uC,vec3(1.,1.,.75),core)*core*2.6+uC*ln*1.1)*f,dk*f); }', { uC: { value: LIME }, uSd: { value: this.r() * 7 } }, { asp: [1, w / len * 2], mat: PREM, order: 6 }); },
  // 노란 지면 폭발: 납작한 섬광, 균열, 흙먼지, 돌조각
  limeBurst(t, p, s = 1) {
    this.quad(t, .5, 'uniform vec3 uC; uniform float uSd; void main(){ float k=uAge/uLife,r=length(vU),a=atan(vU.y,vU.x)/6.2832; float n=texture2D(uNoise,vec2(a*4.,.2+uSd)).a,m=texture2D(uNoise,vec2(a*9.,.7)).r; float e=1.-pow(1.-k,3.); float ry=smoothstep(.35,.8,n)*smoothstep(e*(.55+m*.6),0.,r); gl_FragColor=vec4((uC*ry*1.5+mix(uC,vec3(1.,1.,.8),.6)*exp(-r*9.)*2.6)*pow(1.-k,1.6),1.); }', { uC: { value: LIME }, uSd: { value: this.r() } }, m => { m.rotation.x = -PI / 2; m.position.copy(p).setY(.055); m.scale.setScalar(7 * s); });
    this.crack(t, p, 2 * s, LIME, 0, this.r() * 5); this.smoke(t + .02, p, 14, 5 * s, 1.1 * s, { col: new THREE.Color(.19, .19, .17), flat: 1, life: 1 }); this.toonRocks(t, p, 16 * s | 0, 7, .28); this.sparks(t, p.clone().setY(.2), 40, 11 * s, LIME, { dir: V(0, .7, 0), spread: 1, size: 1.4 }); this.light(t, p.clone().setY(.7), LIME, 45 * s, 8);
  },
  jdash(t, p, dir, o = {}) { const s = o.s ?? 1; this.limeBurst(t, p, s); this.hline(t + .02, p.clone().setY(p.y + .95), dir, o.len ?? 9, .7 * s); this.particles(t, 16, (i, r) => ({ p: p.clone().add(V(0, .3 + r() * .7, (r() - .5) * .5)), v: V(-dir * (2 + r() * 7), (r() - .3) * 1.5, 0), life: .3 + r() * .5, size: .6 + r() * .8 }), { kind: 'smoke', col: new THREE.Color(.24, .24, .21), drag: 4, grav: -.3, int: .8 }); },
});
