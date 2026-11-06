// Spine (아틀라스 .txt/.atlas + 스켈레톤 .json/.prefab/.skel) 렌더링
// 오프스크린 WebGL 캔버스에 그린 뒤 메인 2D 캔버스에 합성한다.
import { assets } from './assets.js';

const SIZE = 2048;

class SpineManager {
  constructor() { this.cache = new Map(); this.inst = new Map(); this.ok = !!window.spine; }

  _init() {
    if (this.renderer) return true;
    const S = window.spine;
    if (!S) return false;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = SIZE;
    try {
      this.gl = new S.ManagedWebGLRenderingContext(this.canvas, { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
      this.renderer = new S.SceneRenderer(this.canvas, this.gl, true);
    } catch (e) { console.error(e); return false; }
    return true;
  }

  // 스켈레톤 에셋 → 데이터 로드 (캐시)
  load(skelAsset, atlasAsset) {
    if (!skelAsset) return Promise.reject(new Error('스켈레톤 없음'));
    const key = skelAsset.id + '|' + (atlasAsset ? atlasAsset.id : 'auto');
    if (!this.cache.has(key)) {
      const p = this._load(skelAsset, atlasAsset);
      p.then(d => { p.value = d; assets.dispatchEvent(new Event('ready')); }, e => { p.error = e; });
      this.cache.set(key, p);
    }
    return this.cache.get(key);
  }
  now(skelAsset, atlasAsset) {
    if (!skelAsset) return null;
    const p = this.load(skelAsset, atlasAsset);
    return p.value || (p.error ? { error: p.error } : null);
  }

  async _load(skelAsset, atlasAsset) {
    if (!this._init()) throw new Error('WebGL/Spine 런타임을 사용할 수 없습니다');
    const S = window.spine;
    atlasAsset = atlasAsset || assets.findAtlasFor(skelAsset);
    if (!atlasAsset) throw new Error(`"${skelAsset.name}" 에 맞는 아틀라스(.txt/.atlas)를 찾을 수 없습니다. 같은 이름의 아틀라스를 함께 불러오세요.`);
    const atlasText = (await assets.text(atlasAsset)).replace(/^﻿/, '').replace(/\r/g, '');
    const atlas = new S.TextureAtlas(atlasText);
    const dir = atlasAsset.path.replace(/[^/]+$/, '');
    const missing = [];
    for (const page of atlas.pages) {
      const cands = assets.list.filter(a => a.type === 'image' && a.name.toLowerCase() === page.name.toLowerCase());
      const img = cands.find(a => a.path.startsWith(dir)) || cands[0] || assets.find(page.name, 'image');
      if (!img) { missing.push(page.name); continue; }
      const el = await assets.loadImage(img);
      page.setTexture(new S.GLTexture(this.gl, el));
    }
    if (missing.length) throw new Error('아틀라스 이미지 누락: ' + missing.join(', '));
    const pma = /pma\s*:\s*true/i.test(atlasText) || atlas.pages.some(p => p.pma);
    const loader = new S.AtlasAttachmentLoader(atlas);
    let data;
    const buf = new Uint8Array(await skelAsset.file.arrayBuffer());
    const txt = new TextDecoder().decode(buf).replace(/^﻿/, '');
    if (txt.trim().startsWith('{')) {
      const json = JSON.parse(txt);
      const ver = json.skeleton && json.skeleton.spine;
      if (ver && !/^4\./.test(ver)) console.warn('Spine 버전', ver, '- 4.0 런타임과 호환되지 않을 수 있음');
      data = new S.SkeletonJson(loader).readSkeletonData(json);
    } else {
      data = new S.SkeletonBinary(loader).readSkeletonData(buf);
    }
    // 대략적 경계 (셋업 포즈 + 첫 애니메이션 몇 프레임)
    const sk = new S.Skeleton(data);
    const bb = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
    const off = new S.Vector2(), size = new S.Vector2();
    const grow = () => { sk.updateWorldTransform(); sk.getBounds(off, size, []); if (isFinite(off.x)) { bb.x1 = Math.min(bb.x1, off.x); bb.y1 = Math.min(bb.y1, off.y); bb.x2 = Math.max(bb.x2, off.x + size.x); bb.y2 = Math.max(bb.y2, off.y + size.y); } };
    sk.setToSetupPose(); if (data.defaultSkin) sk.setSkin(data.defaultSkin); else if (data.skins[0]) sk.setSkin(data.skins[0]);
    sk.setSlotsToSetupPose(); grow();
    for (const anim of data.animations.slice(0, 6)) for (let i = 0; i <= 4; i++) {
      sk.setToSetupPose(); anim.apply(sk, 0, anim.duration * i / 4, false, null, 1, S.MixBlend.setup, S.MixDirection.mixIn); grow();
    }
    if (!isFinite(bb.x1)) { bb.x1 = -500; bb.y1 = 0; bb.x2 = 500; bb.y2 = 1000; }
    return {
      data, atlas, pma, bounds: bb,
      animations: data.animations.map(a => ({ name: a.name, duration: a.duration })),
      skins: data.skins.map(s => s.name),
    };
  }

  // ctx 는 이미 레이어 변환(원점=스켈레톤 루트, 1단위=스켈레톤 1단위)이 적용된 상태
  draw(ctx, instKey, entry, { anim, time = 0, loop = true, skin } = {}) {
    const S = window.spine;
    if (!entry || entry.error || !this.renderer) return false;
    let sk = this.inst.get(instKey);
    if (!sk || sk.data !== entry.data) { sk = new S.Skeleton(entry.data); this.inst.set(instKey, sk); }
    const skinName = skin || (entry.data.defaultSkin ? entry.data.defaultSkin.name : entry.skins[0]);
    if (skinName && (!sk.skin || sk.skin.name !== skinName)) { try { sk.setSkinByName(skinName); } catch {} }
    sk.setToSetupPose();
    const a = anim ? entry.data.findAnimation(anim) : entry.data.animations[0];
    if (a) {
      let t = time;
      if (!loop && a.duration) t = Math.min(t, a.duration);
      a.apply(sk, t, t, loop, null, 1, S.MixBlend.setup, S.MixDirection.mixIn);
    }
    sk.x = 0; sk.y = 0; sk.scaleX = 1; sk.scaleY = 1;
    sk.updateWorldTransform();

    const b = entry.bounds;
    const bw = b.x2 - b.x1, bh = b.y2 - b.y1;
    const region = Math.max(bw, bh) * 1.6 + 100;
    const rs = Math.min(2, SIZE / region);
    const cx = (b.x1 + b.x2) / 2, cy = (b.y1 + b.y2) / 2;
    sk.scaleX = sk.scaleY = rs; sk.updateWorldTransform();
    const gl = this.gl.gl, r = this.renderer;
    r.camera.setViewport(SIZE, SIZE);
    r.camera.position.x = cx * rs; r.camera.position.y = cy * rs; r.camera.update();
    gl.viewport(0, 0, SIZE, SIZE);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    r.begin(); r.drawSkeleton(sk, entry.pma); r.end();
    const half = SIZE / 2 / rs;
    ctx.drawImage(this.canvas, 0, 0, SIZE, SIZE, cx - half, -(cy + half), half * 2, half * 2);
    return true;
  }
}

export const spineMgr = new SpineManager();
