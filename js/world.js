// 무대: 달과 폭풍 구름, 젖은 석판 광장(평면 반사), 폐허, 비
class World {
  constructor(scene, renderer) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    scene.fog = new THREE.FogExp2(0x0c1622, .017);
    // 하늘
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...U, uMoon: { value: MOON } },
      vertexShader: 'varying vec3 vD; void main(){vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 vD; uniform vec3 uMoon; uniform sampler2D uNoise; uniform float uTime,uFlash,uRed;
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); 
        vec3 hz=mix(vec3(.10,.17,.23),vec3(.42,.05,.02),uRed), top=mix(vec3(.008,.018,.04),vec3(.03,.004,.008),uRed);
        vec3 c=mix(hz,top,pow(smoothstep(-.02,.6,y),.6));
        float m=dot(d,uMoon), ang=acos(clamp(m,-1.,1.)); vec3 mc=mix(vec3(.95,.97,1.),vec3(1.,.16,.05),uRed);
        vec3 X=normalize(cross(vec3(0,1,0),uMoon)),Y=cross(uMoon,X); vec2 q=vec2(dot(d,X),dot(d,Y))/.19;
        float disc=smoothstep(.19,.187,ang); float cr=texture2D(uNoise,q*.22+.3).r*.7+texture2D(uNoise,q*.7).a*.3;
        c=mix(c,mc*(1.05+.0*cr)*mix(.38,1.1,smoothstep(.25,.7,cr))*1.35,disc);
        c+=mc*(exp(-max(ang-.18,0.)*9.)*.42+exp(-ang*2.6)*.18)*(1.-disc*.8);
        vec2 p=d.xz/(d.y+.16)*.09; float n=texture2D(uNoise,p+uTime*.004).r*.6+texture2D(uNoise,p*2.7-uTime*.009).r*.3+texture2D(uNoise,p*7.).a*.12;
        float cl=smoothstep(.42,.86,n)*smoothstep(-.02,.12,d.y); float lit=exp(-ang*3.2);
        vec3 cc=mix(vec3(.02,.035,.055),vec3(.07,.012,.01),uRed)+mc*lit*.55*smoothstep(1.,.45,n)+vec3(.7,.8,1.)*uFlash*(.25+n*.9);
        c=mix(c,cc,cl*mix(.93,.55,disc)); c*=mix(.42,.62,disc); c+=vec3(.25,.33,.45)*uFlash*.35; gl_FragColor=vec4(c,1.); }` })); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.group.add(this.sky);
    // 환경 반사 (금속 재질용)
    const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), sk = this.sky.clone(); es.add(sk);
    const strip = (x, y, z, w, h, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
    strip(-40, 14, 10, 14, 50, [.8, 1.5, 2.6]); strip(40, 10, 14, 10, 50, [2.4, .5, .25]); strip(0, 40, 20, 60, 8, [.9, 1.1, 1.5]);
    scene.environment = pm.fromScene(es, .02, .1, 500).texture; scene.environmentIntensity = .55;
    // 조명: 달 역광 + 카메라 연동 림 + 이펙트 점광원
    const sun = this.sun = new THREE.DirectionalLight(0xbfd4ff, 1.25); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 70 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 3; scene.add(sun, sun.target);
    this.rim = new THREE.DirectionalLight(0xa8c8ff, .8); scene.add(this.rim, this.rim.target); this.key = new THREE.DirectionalLight(0x8fb0e0, .55); scene.add(this.key, this.key.target);
    scene.add(new THREE.HemisphereLight(0x33506e, 0x0c0e14, .45));
    this.lights = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffffff, 0, 24, 1.7); scene.add(l); return l; });
    this.makeGround(); this.makeRuins(); this.makeRain();
  }
  makeGround() {
    this.refl = { uRef: { value: null }, uRefM: { value: new THREE.Matrix4() } };
    const m = new THREE.MeshStandardMaterial({ color: 0x30363e, roughness: .8, metalness: 0 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.refl, { uNoise: U.uNoise, uTime: U.uTime });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec4 vRf; uniform mat4 uRefM;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz; vRf=uRefM*vec4(vW,1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec4 vRf; uniform sampler2D uNoise,uRef; uniform float uTime;
        vec4 slab(vec2 p){ p.x+=step(1.,mod(p.y/1.6,2.))*1.1; vec2 g=p/vec2(2.2,1.6),i=floor(g),f=(fract(g)-.5)*vec2(2.2,1.6); float n=texture2D(uNoise,p*.35).a;
          vec2 e=vec2(1.1,.8)-abs(f)-(n-.5)*.07; float d=min(e.x,e.y); float h=fract(sin(dot(i,vec2(12.98,78.23)))*43758.5); return vec4(smoothstep(.012,.06,d),h,d,n); }
        float hgt(vec2 p){ vec4 s=slab(p); float c=texture2D(uNoise,p*.11).b; return s.x*.05+s.y*.012+texture2D(uNoise,p*.6).r*.018*s.x-smoothstep(.07,.0,c)*.025; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 sl=slab(vW.xz); float big=texture2D(uNoise,vW.xz*.035+.2).r, crk=smoothstep(.06,.0,texture2D(uNoise,vW.xz*.11).b); float dist=length(vViewPosition);
        float wet=smoothstep(.40,.62,big+(1.-sl.x)*.25+crk*.15); diffuseColor.rgb*=(.55+.6*sl.y*.7+.5*texture2D(uNoise,vW.xz*.8).r)*mix(.35,1.,sl.x)*(1.-crk*.6)*mix(1.,.45,wet);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.62+.25*sl.w,.12,wet);')
        .replace('#include <normal_fragment_maps>', `
        { float e=.018+dist*.0012,a=hgt(vW.xz),b=hgt(vW.xz+vec2(e,0)),c=hgt(vW.xz+vec2(0,e)); vec3 n=normalize(vec3((a-b)/e,1.,(a-c)/e)*vec3(1.-wet*.88,1.,1.-wet*.88));
        // 빗방울 파문
        vec2 rp=vW.xz*1.7,ri=floor(rp),rf=fract(rp)-.5; float rh=fract(sin(dot(ri,vec2(41.3,289.1)))*4375.5),rt=fract(uTime*1.4+rh),rr=length(rf+vec2(rh-.5,fract(rh*7.)-.5)*.4);
        float rw=sin((rr-rt*.45)*60.)*exp(-abs(rr-rt*.45)*24.)*(1.-rt)*wet*exp(-dist*.09); n.xz+=normalize(rf+1e-4)*rw*.35; vNw=normalize(n); normal=normalize((viewMatrix*vec4(vNw,0.)).xyz); }`)
        .replace('#include <common>', '#include <common>\nvec3 vNw;')
        .replace('#include <opaque_fragment>', `
        { vec2 q=vRf.xy/vRf.w+vNw.xz*.09; float r=roughnessFactor; vec3 rc=texture2D(uRef,q).rgb*.4; float bl=.004+r*.02; rc+=(texture2D(uRef,q+vec2(0,bl)).rgb+texture2D(uRef,q-vec2(0,bl*1.6)).rgb+texture2D(uRef,q+vec2(bl*.5,bl*2.)).rgb)*.2;
        float fr=.05+.95*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.); outgoingLight+=min(rc,vec3(1.6))*mix(.18*fr,min(1.,fr+.2),wet); }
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
  stone(c = 0x3a4048) { const m = new THREE.MeshStandardMaterial({ color: c, roughness: .88, flatShading: false }); m.onBeforeCompile = s => { s.uniforms.uNoise = U.uNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 ww=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nww=instanceMatrix*ww;\n#endif\nvW=(modelMatrix*ww).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uNoise;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat sn=texture2D(uNoise,vW.xy*.3+vW.z*.21).r*.6+texture2D(uNoise,vW.zy*.9).a*.6; diffuseColor.rgb*=.35+sn*1.1;'); }; return m; }
  makeRuins() {
    const r = makeRng(21), st = this.stone(), add = (g, m = st) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; this.group.add(o); return o; };
    const pillarGeo = (h, R, broken) => { const g = new THREE.CylinderGeometry(R * .9, R, h, 20, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), f = 1 - .07 * Math.pow(Math.abs(Math.sin(a * 6)), 3); p.setX(i, x * f); p.setZ(i, z * f); if (broken && y > h * .38) p.setY(i, y - (Math.sin(a * 2 + h * 5) * .5 + .5 + hash1(Math.round(a * 4) + h) * .5) * h * .22 * sstep(h * .3, h * .5, y)); p.setY(i, p.getY(i) + h / 2); } g.computeVertexNormals(); return g; };
    this.pillarGeo = pillarGeo;
    // 뒤편에 늘어선 기둥
    for (let i = 0; i < 9; i++) for (const row of [-11, -21]) { const x = (i - 4) * 7.5 + r() * 1.5; if (Math.abs(x) < 5 && row < -15) continue; const h = 3 + r() * 6; add(pillarGeo(h, .65 + r() * .15, 1)).position.set(x, 0, row - r() * 2); add(new THREE.BoxGeometry(2, .5, 2)).position.set(x, .2, row - 1); }
    for (let i = 0; i < 8; i++) { const h = 3 + r() * 5; const x = (i - 3.5) * 9; add(pillarGeo(h, .7, 1)).position.set(x, 0, 17 + r() * 4); }
    // 부서질 기둥 (A가 날아가 충돌)
    this.breakable = add(pillarGeo(5.2, .55, 0)); this.breakable.position.set(-9, 0, -.75); this.stump = add(pillarGeo(1.1, .56, 1)); this.stump.position.set(-9, 0, -.75); this.stump.scale.y = .8;
    // 쓰러진 기둥과 돌무더기
    for (const [x, z, a, h] of [[-6, -7.5, .4, 5], [7.5, -8, -1.1, 4], [14, 5, .9, 4.5]]) { const o = add(pillarGeo(h, .6, 1)); o.rotation.set(PI / 2, 0, a); o.position.set(x, .5, z); }
    const N = 150, rk = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), st, N), M = new THREE.Matrix4(); for (let i = 0; i < N; i++) { const a = r() * TAU, d = 8.5 + r() * 22, s = .08 + r() * r() * .75; M.compose(V(Math.cos(a) * d * 1.3, s * .3, Math.sin(a) * d * .9), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), V(s, s * (.5 + r() * .5), s)); rk.setMatrixAt(i, M); } rk.castShadow = rk.receiveShadow = true; this.group.add(rk);
    // 달을 품은 거대한 도리이
    const rd = new THREE.MeshStandardMaterial({ color: 0x3a0d0a, roughness: .6 }), T = new THREE.Group(), tb = (g, x, y, z = 0) => { const o = new THREE.Mesh(g, rd); o.position.set(x, y, z); T.add(o); };
    for (const s of [1, -1]) { const g = new THREE.CylinderGeometry(.75, 1.05, 19, 18); const o = new THREE.Mesh(g, rd); o.position.set(9 * s, 9.5, 0); o.rotation.z = .035 * s; T.add(o); tb(new THREE.CylinderGeometry(1.5, 1.7, 1.6, 18), 9.3 * s, .8); }
    tb(new THREE.BoxGeometry(22, 1.1, .9), 0, 14.6); tb(new THREE.BoxGeometry(1.4, 2.8, .8), 0, 16.6);
    const top = new THREE.BoxGeometry(29, 1.5, 2, 30, 1, 1), tp = top.attributes.position; for (let i = 0; i < tp.count; i++) { const x = tp.getX(i) / 14.5; tp.setY(i, tp.getY(i) + x * x * x * x * 1.5 + x * x * .5); } top.computeVertexNormals(); tb(top, 0, 18.8); T.position.set(-3, 0, -44); this.group.add(T);
    for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(34, .5, 1.4)).position.set(-3, .25 + i * .5, -33 - i * 1.4);
    // 산 실루엣
    for (let l = 0; l < 2; l++) { const g = new THREE.PlaneGeometry(520, 1, 120, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? 14 + l * 9 + noise1(i * .13 + l * 40) * 11 + noise1(i * .5 + l * 9) * 4 : -5); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: l ? 0x070f17 : 0x04080e, fog: false })); m.position.z = -130 - l * 40; this.group.add(m); }
  }
  makeRain() {
    const N = 2600, r = makeRng(5), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iS', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N * 4 }, r), 4)); g.instanceCount = N;
    this.rain = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uSt: { value: 1 }, uCol: { value: new THREE.Color(.42, .55, .72) } },
      vertexShader: `attribute vec4 iS; uniform float uT,uSt; varying vec2 vU; varying float vA; void main(){ vec3 B=vec3(22.,13.,22.); float sp=15.+iS.w*6.; vec3 v=vec3(2.6,-1.,.8)*vec3(sp/15.,sp,1.);
        vec3 p=iS.xyz*B+v*uT; p=mod(p-cameraPosition+B*.5,B)-B*.5+cameraPosition; vec3 q=p-v*(.006+.028*uSt)*position.y; vec4 a=viewMatrix*vec4(q,1.); vec2 d=normalize((viewMatrix*vec4(v,0.)).xy+1e-4); a.xy+=vec2(-d.y,d.x)*position.x*(.0055+.003*(1.-uSt));
        vU=position.xy; vA=smoothstep(.4,2.5,-a.z)*smoothstep(12.,6.,-a.z)*step(0.,q.y); gl_Position=projectionMatrix*a; }`,
      fragmentShader: 'varying vec2 vU; varying float vA; uniform vec3 uCol; uniform float uFlash; void main(){ gl_FragColor=vec4(uCol*(.2+uFlash)*vA*(1.-abs(vU.x))*sin(vU.y*3.1416),1.); }' })); this.rain.frustumCulled = false; this.scene.add(this.rain);
  }
  update(cam, focus, rate, lights) {
    this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(MOON, 34); this.sun.color.setRGB(.75, .84, 1).lerp(new THREE.Color(1, .3, .18), U.uRed.value * .8);
    const v = V().subVectors(focus, cam.position).setY(0).normalize(), s = V(-v.z, 0, v.x); U.uRimDir.value.copy(v).addScaledVector(s, .5).setY(.5).normalize();
    this.rim.target.position.copy(focus); this.rim.position.copy(focus).addScaledVector(U.uRimDir.value, 10); this.key.target.position.copy(focus); this.key.position.copy(focus).addScaledVector(v, -6).addScaledVector(s, -8).add(V(0, 5, 0));
    this.rain.material.uniforms.uSt.value = clamp(rate, .03, 1); this.scene.fog.color.setRGB(.012, .022, .036).lerp(new THREE.Color(.075, .012, .01), U.uRed.value).addScalar(U.uFlash.value * .05);
    this.lights.forEach((l, i) => { const e = lights[i]; l.intensity = e ? Math.min(e.i, 60) * .5 : 0; if (e) { l.position.copy(e.p); l.color.copy(e.c); } });
  }
}
