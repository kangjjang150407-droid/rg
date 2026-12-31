// 메인: 렌더러, 재생 제어, 프레임 렌더링
(async () => {
  const $ = i => document.getElementById(i), msg = $('msg'), Q = new URLSearchParams(location.search), CAP = Q.has('cap');
  try {
    if (!window.THREE) throw new Error('3D 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
    const cv = $('cv'), R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: CAP }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace;
    U.uNoise.value = makeNoiseTexture(); await loadSprites(); await loadBackdrop();
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 16 / 9, .1, 700), post = new Post(R), world = new World(scene, R), movie = buildMovie(scene), END = movie.end, POSTER = movie.poster; let W = 1280, H = 720, last = -1, cut = -1;
    // 이펙트가 또렷하게 보이도록 배우 뒤의 배경만 어둡게 누르는 막
    const dim = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { k: { value: 0 } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform float k; void main(){gl_FragColor=vec4(.004,.004,.006,k);}' })); dim.frustumCulled = false; dim.renderOrder = .5; scene.add(dim);
    const size = (w, h) => { W = w; H = h; R.setPixelRatio(1); R.setSize(w, h, false); cam.aspect = w / h; post.size(w, h); };
    const draw = t => {
      const gt = clamp(t, 0, END - .001), { film, i: clip, t: lt } = movie.at(gt), W1 = film.warp; t = lt; for (const f of movie.films) if (f !== film) f.A.g.visible = f.B.g.visible = f.fx.g.visible = false; film.A.g.visible = film.B.g.visible = true;
      const s = film.state(t), C = s.cam, cutId = clip * 1000 + s.cut; U.uT.value = W1.at(t); U.uTime.value = W1.at(t) * .7 + gt * .3; U.uFlash.value = s.flash; dim.visible = !s.imp; dim.material.uniforms.k.value = Math.min(.68, s.dim); U.uRed.value = s.red;
      cam.up.set(0, 1, 0); cam.position.copy(C.p).add(s.shake); cam.position.y = Math.max(.12, cam.position.y); cam.lookAt(C.l.clone().addScaledVector(s.shake, .4)); cam.rotateZ(C.r + s.roll); cam.fov = C.f * (1 - s.punch); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      const lights = film.fx.activeLights(t); film.fx.update(t); film.A.update(t, cam, { ...s.A, lights }); film.B.update(t, cam, { ...s.B, lights });
      const auraL = []; if (s.B.glow > .6 && !s.B.hide) auraL.push({ p: film.B.mid(t).add(V(0, .3, .8)), c: s.red > .5 ? CRIM : LIME, i: s.B.glow * 5 }); if (s.A.glow > .5 && !s.A.hide) auraL.push({ p: film.A.mid(t).add(V(0, .3, .8)), c: GOLD, i: s.A.glow * 5 });
      world.breakable.visible = gt < 9.6; world.stump.visible = gt >= 9.6; world.group.visible = !s.imp; world.rain.visible = !s.imp; scene.background = s.imp ? new THREE.Color(1.5, 1.5, 1.5) : null; if (s.imp) film.fx.g.visible = false; else film.fx.g.visible = true;
      world.update(cam, C.l.clone().setY(0), W1.rate(t), [...lights, ...auraL].slice(0, 4)); scene.updateMatrixWorld();
      if (!s.imp) { const m = world.setReflection(cam, post.ref); world.ground.visible = false; world.rain.visible = false; R.setRenderTarget(post.ref); R.render(scene, m); world.ground.visible = true; world.rain.visible = true; R.shadowMap.autoUpdate = false; }
      const u = post.u; let i = 0; u.uSh.value.forEach(q => q.set(0, 0, 0, 0)); for (const [st, p, a] of film.SHOCK) { const g = t - st; if (g >= 0 && g < .7 && i < 4) { const q = p.clone().project(cam); if (q.z < 1) u.uSh.value[i++].set(q.x * .5 + .5, q.y * .5 + .5, (1 - Math.exp(-g * 5)) * 1.1, a * Math.exp(-g * 6)); } }
      u.uRad.value = s.rad; u.uLines.value = s.lines; u.uImp.value = s.imp; u.uWhite.value = Math.min(.4, s.white * .42); u.uFade.value = s.fade; u.uTm.value = t; u.uSplit.value = s.split; u.uDes.value = s.des; u.uCA.value = .0003 + s.rad * .015 + s.punch * .02; u.uMB.value = s.imp ? 0 : .32; u.uBar.value = Math.max(0, .5 - (W / H) / 2.2 / 2);
      post.render(scene, cam, { imp: s.imp, src: lights[0], cut: cutId !== cut || Math.abs(gt - last) > .12 || gt < last }); R.shadowMap.autoUpdate = true; cut = cutId; last = gt;
    };
    window.FILM = { draw, size, END, EV: movie.EV, clips: movie.clips, info: R.info };
    if (CAP) { document.body.className = 'cap'; size(+Q.get('w') || 1280, +Q.get('h') || 720); draw(0); window.READY = true; return; }

    // 화면 크기와 성능에 맞춰 해상도를 자동 조절
    let q = 1, slow = 0, ctx, buf, src, playing = false, t0 = 0, at = 0, muted = false, poster = true, gain; /* poster: 재생 전과 종료 후에는 대표 장면을 보여 준다 */ const stage = $('stage');
    const fit = () => { const r = stage.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 3); let w = r.width * d * q; w = clamp(w, 1280 * q, SMALL ? 1920 : 2560); size(Math.round(w / 2) * 2, Math.round(w / 32 * 9) * 2); draw(poster ? POSTER : at); };
    const now = () => ctx ? ctx.currentTime : performance.now() / 1000;
    const stopSrc = () => { try { src?.stop(); } catch { } src = null; };
    const play = async from => {
      poster = false;
      if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); gain = ctx.createGain(); gain.connect(ctx.destination); } catch { } }
      if (ctx) { await ctx.resume(); if (!buf && window.MIX) { const b = atob(MIX), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); try { buf = await ctx.decodeAudioData(a.buffer); } catch { } } }
      stopSrc(); if (buf) { src = ctx.createBufferSource(); src.buffer = buf; src.connect(gain); src.start(0, from); } gain && (gain.gain.value = muted ? 0 : 1); t0 = now() - from; playing = true; stage.classList.add('on'); $('pp').textContent = '일시정지'; requestAnimationFrame(loop);
    };
    const pause = () => { playing = false; stopSrc(); $('pp').textContent = '재생'; stage.classList.remove('on'); };
    let pf = 0; const loop = ms => { if (!playing) return; at = now() - t0; if (at >= END) { at = 0; poster = true; pause(); $('big').textContent = '다시 보기'; draw(POSTER); $('sk').value = 0; return; } draw(at); $('sk').value = at; const d = ms - pf; pf = ms; if (d > 30 && d < 400) { if (++slow > 25 && !post.lite) { post.setLite(); slow = 0; } else if (slow > 40 && q > .7) { q *= .85; slow = 0; fit(); } } else slow = Math.max(0, slow - .3); requestAnimationFrame(loop); };
    $('sk').max = END; $('big').onclick = () => play(at); $('pp').onclick = () => playing ? pause() : play(at); cv.onclick = () => playing ? pause() : play(at);
    $('sk').oninput = e => { const p = playing; if (p) { playing = false; stopSrc(); } at = +e.target.value; poster = false; draw(at); if (p) $('sk').onchange = () => { $('sk').onchange = null; play(at); }; };
    $('mu').onclick = () => { muted = !muted; if (gain) gain.gain.value = muted ? 0 : 1; $('mu').textContent = muted ? '소리 켜기' : '소리 끄기'; }; $('fs').onclick = () => document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen?.().catch(() => { });
    addEventListener('keydown', e => { if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); playing ? pause() : play(at); } });
    let rz; new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(fit, 120); }).observe(stage); fit(); msg.remove(); $('big').hidden = false; window.READY = true;
  } catch (e) { console.error(e); msg.textContent = '실행할 수 없습니다: ' + e.message; window.READY = 'err'; }
})();
