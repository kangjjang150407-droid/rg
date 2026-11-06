// 스테이지 렌더러 (스토리 모드 / 스프라이트 연출 모드 공용)
import { W, H, clamp, noise1, EASINGS, hashStr } from './util.js';
import { assets } from './assets.js';
import { spineMgr } from './spine.js';
import { drawVfx, VFX_PRESETS } from './vfx.js';
import { layerPropsAt, camAt } from './project.js';
import { sheetNow, drawStanding } from './standing.js';

const fontStack = (f) => (f ? `"${f}", ` : '') + '"Pretendard", "Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

export function wrapText(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '', lastSpace = -1;
    for (const ch of para) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxW && line) {
        if (lastSpace > 0 && ch !== ' ') { out.push(line.slice(0, lastSpace)); line = line.slice(lastSpace + 1) + ch; }
        else { out.push(line); line = ch === ' ' ? '' : ch; }
        lastSpace = line.lastIndexOf(' ');
      } else { line = test; if (ch === ' ') lastSpace = line.length - 1; }
    }
    out.push(line);
  }
  return out;
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    canvas.width = W; canvas.height = H;
    this.hits = []; this.videos = new Map(); this.playing = false;
    this.editor = true;
  }

  _pushHit(id, kind, x, y, w, h) { this.hits.push({ id, kind, m: this.ctx.getTransform(), x, y, w, h }); }
  hitTest(px, py) {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const hb = this.hits[i];
      const p = hb.m.inverse().transformPoint(new DOMPoint(px, py));
      if (p.x >= hb.x && p.x <= hb.x + hb.w && p.y >= hb.y && p.y <= hb.y + hb.h) return hb;
    }
    return null;
  }

  _video(L, a) {
    let v = this.videos.get(L.id);
    if (!v || v._src !== a.id) {
      v = document.createElement('video'); assets.url(a).then(u => { v.src = u; }).catch(e => this._err(e.message)); v._src = a.id; v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.addEventListener('seeked', () => assets.dispatchEvent(new Event('ready')));
      this.videos.set(L.id, v);
    }
    return v;
  }

  // 레이어 내용물을 원점 기준으로 그린다. 반환: 로컬 bbox
  drawContent(L, lt, extra = {}) {
    const ctx = this.ctx;
    const a = L.asset ? assets.find(L.asset) : null;
    switch (L.type) {
      case 'image': {
        const img = assets.imageNow(a); if (!img) { if (a && a._err) this._err(a._err); return null; }
        if (L.stand) {
          const S = sheetNow(a); if (!S) return null;
          const B = S.body;
          ctx.translate(-(L.ax - 0.5) * B.w, -L.ay * B.h);
          const bb = drawStanding(ctx, a, L.face ?? -1);
          return bb ? { x: bb.x + -(L.ax - 0.5) * B.w, y: -L.ay * B.h, w: bb.w, h: bb.h } : null;
        }
        const w = img.width, h = img.height, x = -L.ax * w, y = -L.ay * h;
        ctx.drawImage(img, x, y); return { x, y, w, h };
      }
      case 'sheet': {
        const img = assets.imageNow(a); if (!img) return null;
        const fw = img.width / (L.cols || 1), fh = img.height / (L.rows || 1);
        const total = L.frames || L.cols * L.rows;
        let f = Math.floor(lt * (L.fps || 24)); f = L.loop ? ((f % total) + total) % total : Math.min(f, total - 1);
        const sx = (f % L.cols) * fw, sy = Math.floor(f / L.cols) * fh, x = -L.ax * fw, y = -L.ay * fh;
        ctx.drawImage(img, sx, sy, fw, fh, x, y, fw, fh); return { x, y, w: fw, h: fh };
      }
      case 'spine': {
        const entry = spineMgr.now(a, L.atlas ? assets.find(L.atlas) : null);
        if (!entry) return null;
        if (entry.error) { this._err(entry.error.message); return null; }
        spineMgr.draw(ctx, L.id, entry, { anim: L.anim, time: lt * (L.speed ?? 1), loop: L.loop !== false, skin: L.skin });
        const b = entry.bounds; return { x: b.x1, y: -b.y2, w: b.x2 - b.x1, h: b.y2 - b.y1 };
      }
      case 'text': {
        ctx.font = `${L.italic ? 'italic ' : ''}${L.weight || 700} ${L.size}px ${fontStack(L.font)}`;
        ctx.textAlign = L.align || 'center'; ctx.textBaseline = 'middle';
        let txt = L.text || '';
        if (L.cps > 0) txt = [...txt].slice(0, Math.floor(lt * L.cps)).join('');
        const lines = txt.split('\n'), lh = L.size * 1.2;
        const full = (L.text || '').split('\n');
        const wMax = Math.max(1, ...full.map(s => ctx.measureText(s).width));
        lines.forEach((s, i) => {
          const y = (i - (full.length - 1) / 2) * lh;
          if (L.strokeW > 0) { ctx.lineJoin = 'round'; ctx.strokeStyle = L.stroke; ctx.lineWidth = L.strokeW * 2; ctx.strokeText(s, 0, y); }
          ctx.fillStyle = L.color; ctx.fillText(s, 0, y);
        });
        const x0 = L.align === 'left' ? 0 : L.align === 'right' ? -wMax : -wMax / 2;
        return { x: x0, y: -full.length * lh / 2, w: wMax, h: full.length * lh };
      }
      case 'vfx': {
        const P = VFX_PRESETS[L.preset]; if (!P) return null;
        const p = L.params || {};
        const tex = p.texture ? assets.imageNow(assets.find(p.texture)) : null;
        const t = P.loop ? lt : lt;
        if (P.screen) { ctx.save(); ctx.setTransform(this.base); }
        drawVfx(ctx, L.preset, t, p, L.seed || 1, tex);
        if (P.screen) { ctx.restore(); return { x: 0, y: 0, w: 0, h: 0 }; }
        return { x: -100, y: -100, w: 200, h: 200 };
      }
      case 'color': {
        ctx.fillStyle = L.color || '#fff'; ctx.fillRect(-W / 2, -H / 2, W, H); return { x: -W / 2, y: -H / 2, w: W, h: H };
      }
      case 'video': {
        if (!a) return null;
        const v = this._video(L, a);
        if (v.readyState >= 1) {
          const dur = v.duration || 1; const want = L.loop ? lt % dur : Math.min(lt, dur - 0.01);
          if (this.playing && !extra.exporting) { if (v.paused) v.play().catch(() => {}); if (Math.abs(v.currentTime - want) > 0.25) v.currentTime = want; }
          else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - want) > 0.03) v.currentTime = want; }
          v.muted = !!L.muted || !this.playing;
        }
        if (v.readyState < 2) return null;
        const w = v.videoWidth, h = v.videoHeight, x = -L.ax * w, y = -L.ay * h;
        ctx.drawImage(v, x, y, w, h); return { x, y, w, h };
      }
    }
    return null;
  }

  _err(msg) { this.errors = this.errors || new Set(); this.errors.add(msg); }

  _applyLayerTransform(p, flip) {
    const ctx = this.ctx;
    ctx.translate(p.x, p.y);
    if (p.rot) ctx.rotate(p.rot * Math.PI / 180);
    ctx.scale(p.scale * p.sx * (flip ? -1 : 1), p.scale * p.sy);
    ctx.globalAlpha = clamp(p.opacity, 0, 1);
    const f = [];
    if (p.brightness !== 1) f.push(`brightness(${Math.max(0, p.brightness)})`);
    if (p.blur > 0) f.push(`blur(${p.blur}px)`);
    ctx.filter = f.length ? f.join(' ') : 'none';
  }

  _cameraTransform(c, t) {
    const ctx = this.ctx;
    const sx = c.shake ? noise1(t * 28, 1) * c.shake : 0, sy = c.shake ? noise1(t * 28, 7) * c.shake : 0;
    ctx.setTransform(this.base);
    ctx.translate(W / 2, H / 2);
    if (c.rot) ctx.rotate(c.rot * Math.PI / 180);
    ctx.scale(c.zoom, c.zoom);
    ctx.translate(-W / 2 - c.x + sx, -H / 2 - c.y + sy);
  }

  begin(bg = '#000') {
    const ctx = this.ctx;
    this.hits = []; this.errors = null;
    this.base = new DOMMatrix([this.canvas.width / W, 0, 0, this.canvas.height / H, 0, 0]);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = bg; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.base);
  }

  // ───────── 스프라이트 연출 (타임라인) ─────────
  renderCut(project, t, opts = {}) {
    const cut = project.cut, ctx = this.ctx;
    this.begin(cut.bg || '#000');
    const cam = camAt(cut.camera, t);
    let selDraw = null;
    for (const L of cut.layers) {
      if (!L.visible || t < L.start || t >= L.end) continue;
      const lt = t - L.start;
      const p = layerPropsAt(L, t);
      if (L.screen) ctx.setTransform(this.base); else this._cameraTransform(cam, t);
      ctx.save();
      ctx.globalCompositeOperation = L.blend || 'source-over';
      this._applyLayerTransform(p, L.flip);
      const bb = this.drawContent(L, lt, opts);
      if (bb) { this._pushHit(L.id, 'layer', bb.x, bb.y, bb.w, bb.h); if (opts.selected === L.id) selDraw = { m: ctx.getTransform(), bb }; }
      ctx.restore();
    }
    ctx.setTransform(this.base); ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
    if (opts.selected === '__camera' || opts.showCamera) this._drawCamFrame(cam);
    if (selDraw && !opts.clean) this._drawSel(selDraw);
    if (this.errors && !opts.clean) this._drawErrors();
  }

  _drawCamFrame(c) {
    const ctx = this.ctx;
    ctx.save(); ctx.setTransform(this.base);
    ctx.strokeStyle = 'rgba(80,200,255,.8)'; ctx.setLineDash([12, 8]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W / 2 - 30, H / 2); ctx.lineTo(W / 2 + 30, H / 2); ctx.moveTo(W / 2, H / 2 - 30); ctx.lineTo(W / 2, H / 2 + 30); ctx.stroke();
    ctx.restore(); void c;
  }

  _drawSel({ m, bb }) {
    const ctx = this.ctx;
    ctx.save();
    const pts = [[bb.x, bb.y], [bb.x + bb.w, bb.y], [bb.x + bb.w, bb.y + bb.h], [bb.x, bb.y + bb.h]].map(([x, y]) => m.transformPoint(new DOMPoint(x, y)));
    const o = m.transformPoint(new DOMPoint(0, 0));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.strokeStyle = '#4fc3ff'; ctx.lineWidth = 2; ctx.setLineDash([10, 6]);
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.stroke();
    ctx.setLineDash([]); ctx.fillStyle = '#4fc3ff'; ctx.beginPath(); ctx.arc(o.x, o.y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  _drawErrors() {
    const ctx = this.ctx; ctx.save(); ctx.setTransform(this.base);
    ctx.font = '22px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    [...this.errors].slice(0, 4).forEach((e, i) => { ctx.fillStyle = 'rgba(120,0,0,.75)'; ctx.fillRect(16, 16 + i * 34, ctx.measureText(e).width + 20, 30); ctx.fillStyle = '#fff'; ctx.fillText('⚠ ' + e, 26, 20 + i * 34); });
    ctx.restore();
  }

  // ───────── 스토리 (비주얼 노벨) ─────────
  // idx 번째 대사, 대사 시작 후 tau 초
  renderStory(project, idx, tau, opts = {}) {
    const S = project.story, set = S.settings, ctx = this.ctx;
    const lines = S.lines; const line = lines[idx]; if (!line) { this.begin('#000'); return { done: true }; }
    this.begin('#000');
    const prev = lines[idx - 1];
    // 배경 (상속)
    let bg = '';
    for (let i = idx; i >= 0; i--) { if (lines[i].bg) { bg = lines[i].bg; break; } }
    const shake = line.fx.shake ? line.fx.shake * Math.max(0, 1 - tau / 0.6) : 0;
    const shx = shake ? noise1(tau * 30, 3) * shake : 0, shy = shake ? noise1(tau * 30, 9) * shake : 0;
    ctx.setTransform(this.base); ctx.translate(shx, shy);
    if (bg && bg !== '#none' && !bg.startsWith('?')) {
      const a = assets.find(bg);
      const isSkel = a && a.type === 'spine';
      const img = isSkel ? null : assets.imageNow(a);
      if (img) {
        const s = Math.max(W / img.width, H / img.height) * 1.02;
        ctx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
      }
    }
    // 캐릭터
    const speaking = (line.speaker || '').trim();
    const anySpeakerOnStage = line.chars.some(c => c.name && c.name === speaking);
    for (const c of line.chars) {
      const a = c.asset ? assets.find(c.asset) : null;
      const was = prev && prev.chars.find(pc => pc.asset === c.asset && pc.name === c.name);
      let alpha = 1, dx = 0, dy = 0;
      if (!was && c.enter !== 'none' && !opts.noEnter) {
        const k = EASINGS.easeOut(clamp(tau / 0.35, 0, 1)); alpha = k;
        if (c.enter === 'slideL') dx = -120 * (1 - k); else if (c.enter === 'slideR') dx = 120 * (1 - k); else if (c.enter === 'up') dy = 80 * (1 - k);
      } else if (was && (Math.abs(was.x - c.x) > 0.001) && !opts.noEnter) {
        dx = (was.x - c.x) * W * (1 - EASINGS.easeInOut(clamp(tau / 0.4, 0, 1)));
      }
      if (c.anim === 'jump') dy -= Math.max(0, Math.sin(clamp(tau / 0.35, 0, 1) * Math.PI)) * 50;
      if (c.anim === 'shake') dx += tau < 0.5 ? noise1(tau * 40, 5) * 18 * (1 - tau / 0.5) : 0;
      if (c.anim === 'nod') dy += Math.sin(clamp(tau / 0.4, 0, 1) * Math.PI) * 18;
      if (c.anim === 'fadeOut') alpha *= 1 - clamp(tau / 0.4, 0, 1);
      let bright = 1;
      if (c.bright === 'dark') bright = 0.45; else if (c.bright === 'silhouette') bright = 0; else if (c.bright === 'auto' && anySpeakerOnStage && c.name !== speaking) bright = 0.5;
      ctx.save();
      ctx.globalAlpha = alpha; ctx.filter = bright !== 1 ? `brightness(${bright})` : 'none';
      let bb = null;
      const S = a && a.type === 'image' ? sheetNow(a) : null;
      if (a && a.type === 'image') {
        // 게임 스토리 스탠딩: 몸만 잘라 상반신이 크게 보이도록, 머리 높이를 맞춰 배치 + 표정 합성
        ctx.translate(c.x * W + dx, (c.y || 0) + dy);
        const img = assets.imageNow(a);
        if (img && S) {
          const faceH = S.faces[0] ? S.faces[0].h : S.body.h / 7.5;
          const headY = S.anchor ? S.anchor.y : 0;
          const sc = ((set.headSize || 300) / faceH) * (c.scale || 1);
          ctx.translate(0, (set.headTop ?? 70) - headY * sc);
          ctx.scale(sc * (c.flip ? -1 : 1), sc);
          let fi = c.face;
          if (fi == null || fi === '') { const fm = set.faceMap && set.faceMap[c.name]; fi = fm && c.feeling != null && fm[c.feeling] != null ? fm[c.feeling] : -1; }
          const r = drawStanding(ctx, a, +fi);
          if (r) bb = { x: r.x, y: r.y, w: r.w, h: r.h };
        } else if (a._err) this._err(a._err);
      } else ctx.translate(c.x * W + dx, H + (c.y || 0) + dy);
      if (a && a.type === 'spine') {
        const entry = spineMgr.now(a, c.atlas ? assets.find(c.atlas) : null);
        if (entry && entry.error) this._err(entry.error.message);
        else if (entry) {
          const s = (set.charHeight / Math.max(1, entry.bounds.y2 - entry.bounds.y1)) * (c.scale || 1);
          ctx.scale(s * (c.flip ? -1 : 1), s);
          spineMgr.draw(ctx, c.id, entry, { anim: c.spineAnim, time: tau, loop: true });
          const b = entry.bounds; bb = { x: b.x1, y: -b.y2, w: b.x2 - b.x1, h: b.y2 - b.y1 };
        }
      } else if (!a || a.type !== 'image') {
        if (!a) {
          // 이미지 없는 캐릭터: 자리표시
          ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(-160, -set.charHeight * 0.8, 320, set.charHeight * 0.8);
          ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = '36px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(c.name || '?', 0, -set.charHeight * 0.4);
          bb = { x: -160, y: -set.charHeight * 0.8, w: 320, h: set.charHeight * 0.8 };
        }
      }
      if (bb) this._pushHit(c.id, 'char', bb.x, bb.y, bb.w, bb.h);
      if (bb && opts.selected === c.id && !opts.clean) { ctx.filter = 'none'; ctx.globalAlpha = 1; this._drawSel({ m: ctx.getTransform(), bb }); }
      ctx.restore();
    }
    // VFX
    for (const v of line.fx.vfx || []) {
      const lt = tau - (v.delay || 0); if (lt < 0) continue;
      const P = VFX_PRESETS[v.preset]; if (!P) continue;
      if (!P.loop && lt > (v.dur || P.duration)) continue;
      ctx.save();
      if (!P.screen) ctx.translate(v.x ?? W / 2, v.y ?? H / 2);
      const p = v.params || {};
      drawVfx(ctx, v.preset, lt, p, v.seed || hashStr(line.id + v.preset), p.texture ? assets.imageNow(assets.find(p.texture)) : null);
      ctx.restore();
    }
    ctx.setTransform(this.base);
    // 대화창
    const info = this._drawDialogue(project, line, tau, opts);
    // 장소 표시
    if (line.place && line.place !== (prev && prev.place)) {
      const k = clamp(tau / 0.4, 0, 1), out = clamp((tau - 3) / 0.5, 0, 1);
      const a = EASINGS.easeOut(k) * (1 - out);
      if (a > 0) {
        ctx.save(); ctx.globalAlpha = a;
        ctx.font = `600 34px ${fontStack(set.font)}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        const w = ctx.measureText(line.place).width + 90;
        const x = -40 + 40 * EASINGS.easeOut(k);
        const g = ctx.createLinearGradient(x, 0, x + w + 120, 0); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(x, 70, w + 120, 64);
        ctx.fillStyle = set.nameColor; ctx.fillRect(x + 40, 84, 6, 36);
        ctx.fillStyle = '#eee'; ctx.fillText(line.place, x + 62, 103);
        ctx.restore();
      }
    }
    // 플래시 / 페이드
    if (line.fx.flash) { const a = 1 - clamp(tau / 0.45, 0, 1); if (a > 0) { ctx.globalAlpha = a; ctx.fillStyle = line.fx.flash; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; } }
    if (line.fx.fadeIn) { const a = 1 - clamp(tau / 0.8, 0, 1); if (a > 0) { ctx.globalAlpha = a; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; } }
    if (this.errors && !opts.clean) this._drawErrors();
    return info;
  }

  _drawDialogue(project, line, tau, opts) {
    const set = project.story.settings, ctx = this.ctx;
    const text = line.text || '';
    const chars = [...text];
    const shown = Math.min(chars.length, Math.floor(tau * (set.cps || 45)));
    const done = shown >= chars.length;
    if (!text && !line.speaker) return { done: true, total: 0 };
    const top = 770;
    const g = ctx.createLinearGradient(0, top - 60, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.25, `rgba(8,6,6,${set.boxOpacity})`); g.addColorStop(1, `rgba(0,0,0,${Math.min(1, set.boxOpacity + 0.1)})`);
    ctx.fillStyle = g; ctx.fillRect(0, top - 60, W, H - top + 60);
    ctx.fillStyle = set.nameColor; ctx.globalAlpha = 0.7; ctx.fillRect(110, top + 8, W - 220, 2); ctx.globalAlpha = 1;
    const fs = set.fontSize || 40;
    if (line.speaker) {
      ctx.font = `800 46px ${fontStack(set.font)}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = set.nameColor; ctx.fillText(line.speaker, 140, top - 10);
      if (line.title) {
        const w = ctx.measureText(line.speaker).width;
        ctx.font = `500 28px ${fontStack(set.font)}`; ctx.fillStyle = '#a9a39a'; ctx.fillText(line.title, 140 + w + 22, top - 12);
      }
    }
    ctx.font = `${line.speaker ? 500 : 400} ${fs}px ${fontStack(set.font)}`;
    ctx.textBaseline = 'top'; ctx.textAlign = line.speaker ? 'left' : 'center';
    const maxW = W - 300;
    const allLines = wrapText(ctx, text, maxW);
    let left = shown; const lh = fs * 1.5;
    ctx.fillStyle = line.speaker ? '#f2efe9' : '#d8d2c6';
    allLines.forEach((s, i) => {
      const arr = [...s]; const part = arr.slice(0, Math.max(0, left)).join(''); left -= arr.length + 1;
      ctx.fillText(part, line.speaker ? 140 : W / 2, top + 40 + i * lh);
    });
    if (done && !opts.clean) {
      const blink = (Math.sin(tau * 6) + 1) / 2;
      ctx.globalAlpha = 0.4 + 0.6 * blink; ctx.fillStyle = set.nameColor;
      ctx.beginPath(); ctx.moveTo(W - 150, H - 70); ctx.lineTo(W - 126, H - 70); ctx.lineTo(W - 138, H - 54); ctx.fill(); ctx.globalAlpha = 1;
    }
    return { done, total: chars.length, textTime: chars.length / (set.cps || 45) };
  }
}
