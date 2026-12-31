// 2.5D 스프라이트 배우: 포즈 전환, 스쿼시, 잔상, 림 라이트, 소멸
const PX = 128; // 원본 128픽셀 = 1미터
const TEX = {};
const SMALL = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600; // 휴대폰: 메모리를 아끼려고 그림과 해상도를 조금 줄인다
function loadSprites() {
  return Promise.all(Object.entries(SPRITES).map(([n, s]) => new Promise((ok, no) => {
    const im = new Image(); im.onload = () => { let src = im; if (SMALL) { src = document.createElement('canvas'); src.width = Math.round(im.width * .6); src.height = Math.round(im.height * .6); const x = src.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, src.width, src.height); } const t = new THREE.Texture(src); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; TEX[n] = t; delete s.d; ok(); };
    im.onerror = () => no(new Error('스프라이트를 불러오지 못했습니다: ' + n)); im.src = 'data:image/webp;base64,' + s.d;
  })));
}
class Actor {
  constructor(scene, o) {
    Object.assign(this, { pos: [], fr: [], shadowKind: o.shadow, col: o.col, gcol: o.ghost || o.col }); this.g = new THREE.Group(); scene.add(this.g);
    this.main = this.make(false); this.ghosts = Array.from({ length: 5 }, () => this.make(true)); this.meshes = [this.main, ...this.ghosts];
  }
  make(ghost) {
    const u = { map: { value: null }, uE: { value: this.shadowKind ? 1 : 0 }, uW: { value: 0 }, uC: { value: ghost ? this.gcol : this.col }, uG: { value: 0 }, uDis: { value: 0 }, uA: { value: 1 }, uL: { value: new THREE.Color() }, uTx: { value: new THREE.Vector2() }, uR: { value: 1 }, uSz: { value: new THREE.Vector4() }, uNoise: U.uNoise, uTime: U.uTime, uRed: U.uRed, uFlash: U.uFlash };
    const g = new THREE.PlaneGeometry(1, 1, 14, 14);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: !ghost, blending: ghost ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: u,
      vertexShader: `uniform vec4 uSz; uniform float uTime; varying vec2 v; varying vec2 vP; void main(){ v=uv; vec2 p=vec2(uv.x*uSz.x-uSz.z,(uv.y-1.)*uSz.y+uSz.w); vP=p; float b=smoothstep(.05,-.9,p.x)*smoothstep(.05,.6,p.y)*(1.-smoothstep(1.2,1.6,p.y)); p.x+=sin(uTime*5.+p.y*4.)*.022*b; p.y+=sin(uTime*6.3+p.x*5.)*.018*b; p.y*=1.+sin(uTime*2.6)*.006; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,0.,1.); }`,
      fragmentShader: ghost ? `uniform sampler2D map; uniform vec3 uC; uniform float uA; varying vec2 v; varying vec2 vP; void main(){ vec4 c=texture2D(map,v); float l=dot(c.rgb,vec3(.33)); gl_FragColor=vec4(uC*c.a*(.12+l*.9)*uA,1.); }`
        : `uniform sampler2D map,uNoise; uniform float uE,uW,uG,uDis,uA,uR,uTime,uRed,uFlash; uniform vec3 uC,uL; uniform vec2 uTx; varying vec2 v; varying vec2 vP;
        float A(vec2 o){return texture2D(map,v+o*uTx).a;}
        void main(){ vec4 t=texture2D(map,v,-.7); if(t.a<.04) discard; vec3 c=pow(t.rgb,vec3(2.2)); float l=dot(c,vec3(.3,.6,.1)); float gold=smoothstep(.08,.35,t.r-t.b);
          float dn=texture2D(uNoise,vP*.45+.1).r*.7+texture2D(uNoise,vP*1.7).a*.3; if(uDis>0.&&dn<uDis*1.15-.03) discard;
          float r1=1.-A(vec2(.7*uR,-.75)*1.6), r2=1.-(A(vec2(.7*uR,-.75)*3.4)+A(vec2(.7*uR,-.75)*4.2)+A(vec2(.7*uR,-.75)*5.))/3.; float ed=1.-min(min(A(vec2(1.4,0)),A(vec2(-1.4,0))),min(A(vec2(0,1.4)),A(vec2(0,-1.4))));
          vec3 rim=mix(vec3(.86,.9,.8),vec3(1.,.3,.16),uRed); vec3 col=c*(1.35+uFlash*1.2)+vec3(.006,.008,.012);
          col+=c*gold*1.3;
          if(uE>.5){ float n=texture2D(uNoise,vP*.5+vec2(0.,-uTime*.35)).r; col=vec3(.012,.0,.003)+vec3(1.,.09,.05)*(l*.75+pow(l,.5)*.16)+vec3(1.4,.25,.1)*gold*(.35+l*2.); col+=vec3(1.,.05,.03)*ed*(.5+n*1.6)*(1.+uG*1.4)+vec3(.9,.03,.02)*pow(n,3.)*.35*smoothstep(1.2,0.,vP.y); }
          col+=rim*(r1*.55+r2*.16)*(uE>.5?.35:1.)*(1.+uFlash*2.); col+=uL*(.05+l*.8+(r1+r2+ed)*.35);
          col+=uC*uG*(ed*.55+r2*.2+.008); col=mix(col,vec3(1.3),uW); if(uDis>0.) col+=uC*8.*smoothstep(.1,0.,dn-uDis*1.15+.03);
          gl_FragColor=vec4(col,t.a*uA); }` }));
    m.frustumCulled = false; m.renderOrder = ghost ? 1 : 2;
    if (!ghost) { m.castShadow = true; m.customDepthMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: u.map, uSz: u.uSz }, vertexShader: 'uniform vec4 uSz; varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(uv.x*uSz.x-uSz.z,(uv.y-1.)*uSz.y+uSz.w,0.,1.);}', fragmentShader: '#include <packing>\nuniform sampler2D map; varying vec2 v; void main(){ if(texture2D(map,v).a<.5) discard; gl_FragColor=packDepthToRGBA(gl_FragCoord.z); }' }); }
    this.g.add(m); return m;
  }
  sort() { this.pos.sort((a, b) => a[0] - b[0]); this.fr.sort((a, b) => a[0] - b[0]); }
  at(t) { // 위치: [t, x, y, 이징, 포물선높이, z]
    const P = this.pos; let i = 0; while (i < P.length - 1 && t >= P[i + 1][0]) i++; const a = P[i], b = P[i + 1]; if (!b || t <= a[0]) return V(a[1], a[2], a[5] || 0);
    const s = (t - a[0]) / (b[0] - a[0]), k = EASE[b[3] || 'io'](s); return V(lerp(a[1], b[1], k), lerp(a[2], b[2], k) + (b[4] || 0) * 4 * s * (1 - s), lerp(a[5] || 0, b[5] || 0, k));
  }
  mid(t, h = 1) { return this.at(t).add(V(0, h, 0)); }
  frame(t) { const F = this.fr; let i = 0; while (i < F.length - 1 && t >= F[i + 1][0]) i++; return F[i]; }
  tip(t, right) { const f = this.frame(t), s = SPRITES[f[1]], p = this.at(t); return p.add((right || V(1, 0, 0)).clone().multiplyScalar(f[2] * (s.tip[0] - s.ax) / PX)).add(V(0, (s.gy - s.tip[1]) / PX, .02)); }
  place(m, t, cam, extra) {
    const f = this.frame(t), s = SPRITES[f[1]], p = this.at(t), o = f[3] || {}, age = t - f[0], u = m.material.uniforms, pop = (o.pop ?? .1) * Math.exp(-age * 16) * Math.cos(age * 34);
    m.position.copy(p); const dir = V().subVectors(cam.position, p); m.rotation.set(0, Math.atan2(dir.x, dir.z), 0); m.rotateZ(-(o.rot || 0) * f[2] - (o.spin || 0) * age * f[2]); m.scale.set(f[2] * (1 + pop), 1 - pop * .8, 1);
    u.map.value = TEX[f[1]]; u.uSz.value.set(s.w / PX, s.h / PX, s.ax / PX, s.gy / PX); if (u.uTx) u.uTx.value.set(1 / s.w, 1 / s.h); u.uR.value = f[2] * (o.rim || 1);
    if (o.shake) m.position.x += Math.sin(t * 160) * .05 * Math.exp(-age * 7);
  }
  update(t, cam, o) {
    this.g.visible = !o.hide; if (o.hide) return; const m = this.main, u = m.material.uniforms; this.place(m, t, cam); u.uG.value = o.glow || 0; u.uDis.value = o.dis || 0; u.uW.value = o.white || 0; u.uA.value = o.alpha ?? 1;
    const p = this.mid(t), L = u.uL.value.setRGB(0, 0, 0); for (const l of o.lights) { const k = .4 * Math.min(l.i, 60) / (6 + 9 * l.p.distanceToSquared(p)); L.r += l.c.r * k; L.g += l.c.g * k; L.b += l.c.b * k; }
    const sp = this.at(t).distanceTo(this.at(t - .02)) / .02, gh = Math.max(sstep(5, 16, sp), sstep(5, 16, this.at(t - .08).distanceTo(this.at(t - .1)) / .02) * .7);
    this.ghosts.forEach((g, i) => { g.visible = gh > .02; if (g.visible) { this.place(g, t - (i + 1) * .02, cam); g.material.uniforms.uA.value = gh * (1 - i * .17) * .38; } });
  }
}
