// Spine 4.0 애니메이션을 있는 그대로 PNG 프레임으로 변환한다.
// 사용법: node tools/spine_frames.js <spine-webgl.js> <스파인 폴더> <이름> <출력 폴더> [fps] [배율]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [, , RT, DIR, NAME, OUT, FPS = 10, SC = .4] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage();
  await pg.addScriptTag({ path: RT });
  const atlas = fs.readFileSync(path.join(DIR, NAME + '.atlas'), 'utf8').replace(/\r/g, '');
  const imgs = {};
  for (const f of atlas.match(/^.+\.png$/gm)) { const d = fs.readFileSync(path.join(DIR, f)); imgs[f] = `data:image/${d.toString('latin1', 0, 4) === 'RIFF' ? 'webp' : 'png'};base64,${d.toString('base64')}`; }
  const res = await pg.evaluate(async ({ atlas, imgs, json, fps, sc }) => {
    const W = 1600, H = 1400, c = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const ctx = new spine.ManagedWebGLRenderingContext(c, { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true }), gl = ctx.gl;
    // 파일의 투명도가 이미 곱해져 있는지 확인: 색이 투명도보다 크면 곱해지지 않은 그림이다.
    let straight = false; const tex = {};
    for (const k in imgs) {
      const im = new Image(); im.src = imgs[k]; await im.decode();
      const t = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), x = t.getContext('2d'); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, im.width, im.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 20 && d[i + 3] < 235 && d[i] > d[i + 3] + 8) n++;
      if (n > 50) straight = true; tex[k] = im;
    }
    const at = new spine.TextureAtlas(atlas);
    for (const p of at.pages) p.setTexture(new spine.GLTexture(ctx, tex[p.name]));
    // 곱해지지 않은 그림이면 그릴 때 곱한다.
    if (straight) for (const p of at.pages) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); p.texture.bind(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tex[p.name]); }
    const sj = new spine.SkeletonJson(new spine.AtlasAttachmentLoader(at)); const data = sj.readSkeletonData(json);
    const sk = new spine.Skeleton(data), an = data.animations[0];
    const skin = new spine.Skin('all'); for (const s of data.skins) if (s.name === 'default' || s.name === 'idle1') skin.addSkin(s); sk.setSkin(skin); sk.setSlotsToSetupPose();
    const r = new spine.SceneRenderer(c, ctx, true); r.camera.setViewport(W, H); r.camera.position.set(0, H / 2 / sc - 60, 0); r.camera.zoom = 1 / sc;
    const frames = [], n = Math.round(an.duration * fps);
    for (let i = 0; i < n; i++) {
      sk.setToSetupPose(); an.apply(sk, 0, i / n * an.duration, true, [], 1, spine.MixBlend.setup, spine.MixDirection.mixIn); sk.updateWorldTransform();
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); r.begin(); r.drawSkeleton(sk, true); r.end();
      frames.push(c.toDataURL('image/png'));
    }
    return { frames, straight, skins: data.skins.map(s => [s.name, s.getAttachments().map(a => a.name)]).filter(s => s[0] !== 'default') };
  }, { atlas, imgs, json: JSON.parse(fs.readFileSync(path.join(DIR, NAME + '.json'), 'utf8')), fps: +FPS, sc: +SC });
  fs.mkdirSync(OUT, { recursive: true });
  res.frames.forEach((f, i) => fs.writeFileSync(path.join(OUT, `idle${String(i).padStart(4, '0')}.png`), Buffer.from(f.split(',')[1], 'base64')));
  console.log(res.frames.length, '프레임, 곱해지지 않은 투명도:', res.straight, JSON.stringify(res.skins));
  await b.close();
})();
