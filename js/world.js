// 무대: 배경 원화(용진빌딩 입구)를 층으로 나눈 폐허 거리, 돌바닥(평면 반사), 안개, 흩날리는 종이와 재
let BG_TEX = null;
const loadBackdrop = async () => { BG_TEX = await new THREE.TextureLoader().loadAsync('data:image/webp;base64,' + BACKDROP); BG_TEX.anisotropy = 8; };
class World {
  constructor(scene, renderer) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    scene.fog = new THREE.FogExp2(0x0c1622, .017);
    // 하늘
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...U, uMoon: { value: MOON } },
      vertexShader: 'varying vec3 vD; void main(){vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 vD; uniform sampler2D uNoise; uniform float uTime,uFlash,uRed;
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); vec2 p=d.xz/(y+.35)*.11; float n=texture2D(uNoise,p+uTime*.003).r*.65+texture2D(uNoise,p*2.6-uTime*.006).r*.35;
        vec3 c=mix(vec3(.36,.4,.36),vec3(.12,.135,.125),smoothstep(.1,.9,y))*mix(.55,1.2,smoothstep(.25,.75,n));
        vec3 r=mix(vec3(.5,.06,.02),vec3(.09,.008,.008),smoothstep(0.,.7,y))*mix(.4,1.3,smoothstep(.25,.75,n)); c=mix(c,r,uRed); c+=vec3(.7,.8,.8)*uFlash*(.2+n*.6); gl_FragColor=vec4(c,1.); }` })); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.group.add(this.sky);
    // 환경 반사 (금속 재질용)
    const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), sk = this.sky.clone(); es.add(sk);
    const strip = (x, y, z, w, h, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
    strip(-40, 14, 10, 14, 50, [.8, 1.5, 2.6]); strip(40, 10, 14, 10, 50, [2.4, .5, .25]); strip(0, 40, 20, 60, 8, [.9, 1.1, 1.5]);
    scene.environment = pm.fromScene(es, .02, .1, 500).texture; scene.environmentIntensity = .35;
    // 조명: 달 역광 + 카메라 연동 림 + 이펙트 점광원
    const sun = this.sun = new THREE.DirectionalLight(0xfff0d8, 1.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 70 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 3; scene.add(sun, sun.target);
    this.rim = new THREE.DirectionalLight(0xdfe8dc, .8); scene.add(this.rim, this.rim.target); this.key = new THREE.DirectionalLight(0xc8cfc4, .5); scene.add(this.key, this.key.target);
    scene.add(new THREE.HemisphereLight(0x5c645e, 0x14100c, .5));
    this.lights = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffffff, 0, 24, 1.7); scene.add(l); return l; });
    this.makeGround(); this.makeStreet(); this.makeRuins(); this.makePapers(); this.makeRain();
  }
  makeGround() {
    // 돌바닥 거리장을 미리 구워 둔다 (R: 틈까지 거리, G: 돌 고유값)
    const Z = 1024, C = 9, d = new Uint8Array(Z * Z * 4), h = (i, j, k) => hash1(((i + C) % C) * 7.13 + ((j + C) % C) * 31.7 + k * 101.3);
    for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) { const u = x / Z * C, v = y / Z * C, a = Math.floor(u), b = Math.floor(v); let f = 9, g = 9, id = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = a + i + .12 + h(a + i, b + j, 1) * .76 - u, Y = b + j + .12 + h(a + i, b + j, 2) * .76 - v, r = Math.hypot(X, Y); if (r < f) { g = f; f = r; id = h(a + i, b + j, 3); } else if (r < g) g = r; } const o = (y * Z + x) * 4; d[o] = Math.min(255, (g - f) * 400); d[o + 1] = id * 255; d[o + 3] = 255; }
    const tex = new THREE.DataTexture(d, Z, Z); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
    this.refl = { uCob: { value: tex }, uRef: { value: null }, uRefM: { value: new THREE.Matrix4() } };
    const m = new THREE.MeshStandardMaterial({ color: 0x463629, roughness: .85, metalness: 0 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.refl, { uNoise: U.uNoise, uTime: U.uTime });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec4 vRf; uniform mat4 uRefM;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz; vRf=uRefM*vec4(vW,1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec4 vRf; uniform sampler2D uNoise,uRef,uCob; uniform float uTime;
        vec4 slab(vec2 p){ vec2 w=(vec2(texture2D(uNoise,p*.13).r,texture2D(uNoise,p*.13+.5).r)-.5)*.5; vec4 c=texture2D(uCob,(p+w)*vec2(.125,.19)); float n=texture2D(uNoise,p*.35).a; float d=c.r-(n-.4)*.12; return vec4(smoothstep(.07,.2,d),c.g,d,n); }
        float hgt(vec2 p){ vec4 s=slab(p); return s.x*.045+s.y*.02+texture2D(uNoise,p*.6).r*.02*s.x; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 sl=slab(vW.xz); float big=texture2D(uNoise,vW.xz*.035+.2).r; float dist=length(vViewPosition);
        float wet=smoothstep(.52,.7,big+(1.-sl.x)*.12)*.75; float pool=exp(-pow((vW.x+5.)/21.,2.))*smoothstep(13.,1.,vW.z);
        diffuseColor.rgb*=(.35+.7*sl.y+.5*texture2D(uNoise,vW.xz*.8).r)*mix(.05,1.,sl.x)*mix(1.,.5,wet); diffuseColor.rgb+=vec3(.13,.1,.07)*smoothstep(.17,.24,sl.z)*smoothstep(.36,.26,sl.z)*(.3+sl.w); diffuseColor.rgb*=.06+.94*pool;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.62+.25*sl.w,.12,wet);')
        .replace('#include <normal_fragment_maps>', `
        { float e=.018+dist*.0012,a=hgt(vW.xz),b=hgt(vW.xz+vec2(e,0)),c=hgt(vW.xz+vec2(0,e)); vec3 n=normalize(vec3((a-b)/e,1.,(a-c)/e)*vec3(1.-wet*.88,1.,1.-wet*.88));
        vNw=normalize(n); normal=normalize((viewMatrix*vec4(vNw,0.)).xyz); }`)
        .replace('#include <common>', '#include <common>\nvec3 vNw;')
        .replace('#include <opaque_fragment>', `
        { vec2 q=vRf.xy/vRf.w+vNw.xz*.09; float r=roughnessFactor; vec3 rc=texture2D(uRef,q).rgb*.4; float bl=.004+r*.02; rc+=(texture2D(uRef,q+vec2(0,bl)).rgb+texture2D(uRef,q-vec2(0,bl*1.6)).rgb+texture2D(uRef,q+vec2(bl*.5,bl*2.)).rgb)*.2;
        float fr=.05+.95*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.); outgoingLight+=min(rc,vec3(1.6))*mix(.05*fr,min(.7,fr*.8+.12),wet)*(.25+.75*pool); }
        #include <opaque_fragment>`);
    };
    const g = this.ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-PI / 2), m); g.receiveShadow = true; this.group.add(g);
    this.mcam = new THREE.PerspectiveCamera();
  }
  setReflection(cam, rt) { // y=0 평면에 대해 거울 카메라 배치
    const m = this.mcam, p = V().setFromMatrixPosition(cam.matrixWorld), f = V(0, 0, -1).transformDirection(cam.matrixWorld), u = V(0, 1, 0).transformDirection(cam.matrixWorld);
    const t = p.clone().add(f); p.y *= -1; t.y *= -1; u.y *= -1; m.position.copy(p); m.up.copy(u); m.lookAt(t); m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse); m.updateMatrixWorld(true);
    this.refl.uRefM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse); this.refl.uRef.value = rt.texture; return m;
  }
  stone(c = 0x5e564b) { const m = new THREE.MeshStandardMaterial({ color: c, roughness: .88, flatShading: false }); m.onBeforeCompile = s => { s.uniforms.uNoise = U.uNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 ww=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nww=instanceMatrix*ww;\n#endif\nvW=(modelMatrix*ww).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uNoise;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat sn=texture2D(uNoise,vW.xy*.3+vW.z*.21).r*.6+texture2D(uNoise,vW.zy*.9).a*.6; diffuseColor.rgb*=.35+sn*1.1;'); }; return m; }
  // 원화를 앞 건물과 뒤 거리로 나눠 서로 다른 깊이에 세운다. 좌우는 거울 반전으로 잇고, 건물 위층은 창문 줄을 반복해 올린다
  makeStreet() {
    const K = .047, X0 = -4, mk = (order, side) => { const P = [], T = [], I = [], m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { ...U, map: { value: BG_TEX }, uS: { value: side } }, vertexShader: 'varying vec2 v; varying vec3 w; void main(){ v=uv; w=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D map,uNoise; uniform float uS,uRed,uFlash,uTime; varying vec2 v; varying vec3 w; void main(){ vec3 c=pow(texture2D(map,v,-.5).rgb,vec3(2.2)); float l=dot(c,vec3(.3,.6,.1)); c*=mix(1.,.5,smoothstep(.06,.55,l));
        c=mix(c,vec3(l*1.1,l*.13,l*.05)+c*vec3(.35,.1,.09),uRed); c*=1.+uFlash*1.6; vec3 mist=mix(vec3(.115,.13,.115),vec3(.17,.018,.01),uRed); float n=texture2D(uNoise,w.xy*.03+vec2(uTime*.008,0.)).r;
        c=mix(c,mist,clamp(smoothstep(4.,0.,w.y)*n*.8+smoothstep(9.,27.,w.y)*.75*(1.-uS),0.,.85)); float a=mix(1.-smoothstep(23.,27.,w.y),smoothstep(1.,.78,v.y),uS); if(a<.01) discard; gl_FragColor=vec4(c,a); }` })); m.renderOrder = order; m.frustumCulled = false; this.group.add(m);
      return { q: (x0, x1, y0, y1, u0, u1, t0, t1, zf) => { const n = P.length / 3; for (const [x, y, u, t] of [[x0, y0, u0, t0], [x1, y0, u1, t0], [x1, y1, u1, t1], [x0, y1, u0, t1]]) { const X = (x - 640) * K; P.push(X + X0, (335 - y) * K, zf(X)); T.push(u / 1280, 1 - t / 340); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); }, end: () => { const g = m.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); } }; };
    const s = mk(-9, 1), zs = X => -17 + Math.max(0, Math.abs(X) - 26) * .55; // 바깥쪽은 앞으로 꺾어 거리를 감싼다
    for (const [x0, x1, u0, u1] of [[0, 377, 0, 377], [377, 640, 377, 114], [640, 928, 1216, 928], [928, 1280, 928, 1280], [-377, 0, 377, 0], [-754, -377, 0, 377], [1280, 1632, 1280, 928], [1632, 1984, 928, 1280]]) s.q(x0, x1, 338, 0, u0, u1, 338, 0, zs); s.end();
    const b = mk(-8, 0), zb = () => -13; b.q(378, 927, 338, 0, 378, 927, 338, 0, zb); b.q(378, 927, 0, -39, 378, 927, 82, 43, zb); for (let i = 0; i < 3; i++) b.q(378, 927, -39 - i * 82, -121 - i * 82, 378, 927, 125, 43, zb); b.end();
    // 지면에 깔린 안개 층
    for (const [z, a] of [[-15, .5], [-11.5, .32], [-6, .13]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(110, 7), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uA: { value: a } }, vertexShader: 'varying vec2 v; varying vec3 w; void main(){ v=uv; w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: 'uniform sampler2D uNoise; uniform float uA,uTime,uRed; varying vec2 v; varying vec3 w; void main(){ float n=texture2D(uNoise,w.xy*vec2(.035,.06)+vec2(uTime*.02+w.z,0.)).r*.65+texture2D(uNoise,w.xy*.12-vec2(uTime*.03,0.)).r*.35; float a=smoothstep(.3,.75,n)*pow(1.-v.y,1.6)*smoothstep(0.,.07,v.y)*uA*1.6; gl_FragColor=vec4(mix(vec3(.17,.19,.17),vec3(.3,.04,.02),uRed),a); }' })); m.position.set(X0, 3.3, z); m.renderOrder = -7; this.group.add(m); }
  }
  // 바닥에 흩어진 종이와 바람에 날리는 종이
  makePapers() {
    const r = makeRng(77), g = new THREE.PlaneGeometry(.5, .32, 3, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.pow(p.getX(i) * 2, 2) * .1); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0x8d9184, roughness: .95, side: THREE.DoubleSide }), M = new THREE.Matrix4(), N = 130, o = new THREE.InstancedMesh(g, m, N); for (let i = 0; i < N; i++) { const s = .5 + r() * .7; M.compose(V(-5 + (r() - .5) * 42, .03, -11 + r() * 19), new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2, 0, r() * TAU)), V(s, s, s)); o.setMatrixAt(i, M); } o.receiveShadow = true; this.group.add(o);
    this.fly = new THREE.InstancedMesh(g, m, 46); this.fly.frustumCulled = false; this.flyR = Array.from({ length: 46 }, () => [r(), r(), r(), r()]); this.group.add(this.fly);
  }
  updatePapers() { const t = U.uT.value, M = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(); this.flyR.forEach(([a, b, c, d], i) => { const sp = 2.2 + d * 2.4, x = ((a * 44 + t * sp) % 44) - 27, y = .25 + b * b * 6.5 + Math.sin(t * (1 + c) + a * 9) * .45; e.set(t * (1.5 + a * 3) + b * 9, t * (1 + c * 2.5), d * 9); M.compose(V(x, Math.max(.1, y), -9.5 + c * 8.6), q.setFromEuler(e), V(.8, .8, .8)); this.fly.setMatrixAt(i, M); }); this.fly.instanceMatrix.needsUpdate = true; }
  makeRuins() {
    const r = makeRng(21), st = this.stone(), add = (g, m = st) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; this.group.add(o); return o; };
    const pillarGeo = (h, R, broken) => { const g = new THREE.CylinderGeometry(R * .9, R, h, 20, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), f = 1 - .07 * Math.pow(Math.abs(Math.sin(a * 6)), 3); p.setX(i, x * f); p.setZ(i, z * f); if (broken && y > h * .38) p.setY(i, y - (Math.sin(a * 2 + h * 5) * .5 + .5 + hash1(Math.round(a * 4) + h) * .5) * h * .22 * sstep(h * .3, h * .5, y)); p.setY(i, p.getY(i) + h / 2); } g.computeVertexNormals(); return g; };
    this.pillarGeo = pillarGeo;
    // 부서질 기둥 (A가 날아가 충돌)
    this.breakable = add(pillarGeo(5.2, .55, 0)); this.breakable.position.set(-9, 0, -.75); this.stump = add(pillarGeo(1.1, .56, 1)); this.stump.position.set(-9, 0, -.75); this.stump.scale.y = .8;
    // 쓰러진 기둥과 돌무더기
    for (const [x, z, a, h] of [[-17, -7.5, .9, 4], [9, -8.5, -1.1, 3.4]]) { const o = add(pillarGeo(h, .6, 1)); o.rotation.set(PI / 2, 0, a); o.position.set(x, .5, z); }
    const N = 150, rk = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), st, N), M = new THREE.Matrix4(); for (let i = 0; i < N; i++) { const a = r() * TAU, d = 7.5 + r() * 9, s = .08 + r() * r() * .75; M.compose(V(-4 + Math.cos(a) * d * 2.1, s * .3, -Math.abs(Math.sin(a)) * d * .75 - .6), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), V(s, s * (.5 + r() * .5), s)); rk.setMatrixAt(i, M); } rk.castShadow = rk.receiveShadow = true; this.group.add(rk);
    // 원화와 같은 모양의 녹슨 가로등
    const ir = new THREE.MeshStandardMaterial({ color: 0x17150f, roughness: .7 }); for (const [x, z] of [[-19.5, -6.5], [8.5, -7], [-1.5, -10.5]]) { const p = (g, y) => { add(g, ir).position.set(x, y, z); }; p(new THREE.CylinderGeometry(.05, .09, 5, 10), 2.5); p(new THREE.CylinderGeometry(.17, .22, .5, 10), .25); p(new THREE.CylinderGeometry(.09, .06, .14, 8), 4.3); p(new THREE.CylinderGeometry(.24, .13, .55, 6), 5.2); p(new THREE.ConeGeometry(.32, .3, 6), 5.6); }
  }
  makeRain() {
    const N = 900, r = makeRng(5), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iS', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N * 4 }, r), 4)); g.instanceCount = N;
    this.rain = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uSt: { value: 1 }, uCol: { value: new THREE.Color(.55, .52, .42) } },
      vertexShader: `attribute vec4 iS; uniform float uT,uSt; varying vec2 vU; varying float vA; void main(){ vec3 B=vec3(22.,13.,22.); vec3 v=vec3(2.4,-.45,.5)*(.5+iS.w);
        vec3 p=iS.xyz*B+v*uT; p=mod(p-cameraPosition+B*.5,B)-B*.5+cameraPosition; vec3 q=p-v*(.012+.02*uSt)*position.y; vec4 a=viewMatrix*vec4(q,1.); vec2 d=normalize((viewMatrix*vec4(v,0.)).xy+1e-4); a.xy+=vec2(-d.y,d.x)*position.x*(.006+iS.z*.012);
        vU=position.xy; vA=smoothstep(.4,2.5,-a.z)*smoothstep(12.,6.,-a.z)*step(0.,q.y); gl_Position=projectionMatrix*a; }`,
      fragmentShader: 'varying vec2 vU; varying float vA; uniform vec3 uCol; uniform float uFlash; void main(){ gl_FragColor=vec4(uCol*(.2+uFlash)*vA*(1.-abs(vU.x))*sin(vU.y*3.1416),1.); }' })); this.rain.frustumCulled = false; this.scene.add(this.rain);
  }
  update(cam, focus, rate, lights) {
    this.sun.target.position.copy(focus); this.sun.position.copy(focus).add(V(9, 28, -15)); this.updatePapers(); this.sun.color.setRGB(1, .93, .82).lerp(new THREE.Color(1, .3, .18), U.uRed.value * .8);
    const v = V().subVectors(focus, cam.position).setY(0).normalize(), s = V(-v.z, 0, v.x); U.uRimDir.value.copy(v).addScaledVector(s, .5).setY(.5).normalize();
    this.rim.target.position.copy(focus); this.rim.position.copy(focus).addScaledVector(U.uRimDir.value, 10); this.key.target.position.copy(focus); this.key.position.copy(focus).addScaledVector(v, -6).addScaledVector(s, -8).add(V(0, 5, 0));
    this.rain.material.uniforms.uSt.value = clamp(rate, .03, 1); this.scene.fog.color.setRGB(.04, .045, .041).lerp(new THREE.Color(.075, .012, .01), U.uRed.value).addScalar(U.uFlash.value * .05);
    this.lights.forEach((l, i) => { const e = lights[i]; l.intensity = e ? Math.min(e.i, 60) * .5 : 0; if (e) { l.position.copy(e.p); l.color.copy(e.c); } });
  }
}
