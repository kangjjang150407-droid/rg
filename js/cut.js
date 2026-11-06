// 🎬 스프라이트 연출 메이커 (타임라인)
import { h, toast, clamp, W, H, deepClone, uid, fmtTime, EASING_NAMES, sampleKeys } from './util.js';
import { assets } from './assets.js';
import { mixer } from './audio.js';
import { spineMgr } from './spine.js';
import { VFX_PRESETS, parseUnityParticle } from './vfx.js';
import { LAYER_PROPS, CAM_PROPS, LAYER_TYPES, newLayer, layerPropsAt, camAt, setKey, removeKey } from './project.js';
import { sec, right, row, num, text, area, color, check, select, btn, assetField, pickAsset } from './ui.js';
import { sheetNow, faceThumb } from './standing.js';

const HEAD = 210;
const BLENDS = { 'source-over': '보통', lighter: '더하기 (발광)', screen: '스크린', multiply: '곱하기', overlay: '오버레이', difference: '차이' };
const FPS = 30;

export function createCut(app) {
  const st = { t: 0, playing: false, sel: null, pps: 110, loop: false, snap: true, drag: null, startWall: 0, startT: 0 };
  const C = () => app.project.cut;
  const selLayer = () => (st.sel && st.sel.kind === 'layer' ? C().layers.find(l => l.id === st.sel.id) : null);
  const selClip = () => (st.sel && st.sel.kind === 'audio' ? C().audio.find(a => a.id === st.sel.id) : null);
  const snap = (t) => (st.snap ? Math.round(t * FPS) / FPS : t);

  function setTime(t, { inspector = true } = {}) {
    st.t = clamp(t, 0, C().duration);
    updatePlayhead();
    if (inspector) app.refreshInspectorSoon();
  }

  // ── 재생 ──
  function play() {
    if (st.playing) return;
    mixer.resume();
    if (st.t >= C().duration - 0.01) st.t = 0;
    st.playing = true; app.stage.playing = true;
    st.startT = st.t; st.startWall = performance.now();
    mixer.scheduleClips(C().audio, st.t);
    app.refreshTransport();
  }
  function stop() {
    st.playing = false; app.stage.playing = false; mixer.stopAll();
    app.refreshTransport(); app.refreshInspector();
  }
  function tick() {
    if (!st.playing) return;
    let t = st.startT + (performance.now() - st.startWall) / 1000;
    if (t >= C().duration) {
      if (app.exporting) { st.t = C().duration; app.finishExport(); return; }
      if (st.loop) { mixer.stopAll(); st.startT = 0; st.startWall = performance.now(); t = 0; mixer.scheduleClips(C().audio, 0); }
      else { st.t = C().duration; stop(); return; }
    }
    st.t = t; updatePlayhead();
  }
  function draw(stage, opts = {}) {
    stage.renderCut(app.project, st.t, { selected: st.playing ? null : (st.sel?.kind === 'camera' ? '__camera' : st.sel?.id), clean: opts.clean || st.playing, exporting: app.exporting });
  }

  // ── 변경 도우미 ──
  function ensureDuration(end) { if (end > C().duration) C().duration = Math.ceil(end * 2) / 2; }
  function addLayer(L, { select: s = true } = {}) {
    if (L.end <= L.start) L.end = L.start + 3;
    ensureDuration(L.end);
    const i = selLayer() ? C().layers.indexOf(selLayer()) + 1 : C().layers.length;
    C().layers.splice(i, 0, L);
    if (s) st.sel = { kind: 'layer', id: L.id };
    return L;
  }
  // 펄스: 현재 값 → peak → 현재 값
  function pulse(obj, prop, t, peak, dur, e = 'easeOut', base = 0) {
    const before = sampleKeys(obj.keys[prop], t, obj.props[prop] ?? base);
    setKey(obj, prop, Math.max(0, t - 0.001), before, 'step');
    setKey(obj, prop, t, peak, 'step');
    setKey(obj, prop, t + dur, before, e);
  }
  const center = () => { const L = selLayer(); if (L && !L.screen) { const p = layerPropsAt(L, st.t); return { x: p.x, y: p.y - 150 }; } return { x: W / 2, y: H / 2 }; };

  const QUICK = {
    hit: ['💥 타격 콤보', () => {
      const p = center(), t = st.t;
      for (const [preset, params] of [['burst', {}], ['sparks', {}], ['shockwave', {}]]) { const L = newLayer('vfx', { preset, start: t }); L.props.x = p.x; L.props.y = p.y; Object.assign(L.params, params); addLayer(L, { select: false }); }
      const F = newLayer('vfx', { preset: 'flash', start: t }); F.end = t + 0.25; F.params = { peak: 0.7, decay: 0.2 }; addLayer(F, { select: false });
      pulse(C().camera, 'shake', t, 32, 0.35); pulse(C().camera, 'zoom', t, camAt(C().camera, t).zoom * 1.08, 0.3);
    }],
    slash: ['⚔ 참격', () => { const p = center(); const L = newLayer('vfx', { preset: 'slash', start: st.t }); L.props.x = p.x; L.props.y = p.y; addLayer(L); }],
    flash: ['⚪ 화면 플래시', () => addLayer(newLayer('vfx', { preset: 'flash', start: st.t }))],
    fadein: ['🌑 페이드 인 (검정→)', () => { const L = newLayer('color', { start: st.t, name: '페이드 인' }); L.color = '#000000'; L.end = st.t + 0.8; setKey(L, 'opacity', 0, 1); setKey(L, 'opacity', 0.8, 0, 'easeInOut'); addLayer(L); }],
    fadeout: ['🌑 페이드 아웃 (→검정)', () => { const L = newLayer('color', { start: st.t, name: '페이드 아웃' }); L.color = '#000000'; L.end = Math.max(st.t + 0.8, C().duration); setKey(L, 'opacity', 0, 0); setKey(L, 'opacity', 0.8, 1, 'easeInOut'); addLayer(L); }],
    whiteout: ['⚪ 화이트 아웃', () => { const L = newLayer('color', { start: st.t, name: '화이트 아웃' }); L.color = '#ffffff'; L.end = st.t + 1.2; setKey(L, 'opacity', 0, 0); setKey(L, 'opacity', 0.25, 1, 'easeIn'); setKey(L, 'opacity', 1.2, 0, 'easeOut'); addLayer(L); }],
    shake: ['📳 카메라 흔들림', () => pulse(C().camera, 'shake', st.t, 40, 0.5)],
    zoom: ['🔍 줌 펀치', () => pulse(C().camera, 'zoom', st.t, camAt(C().camera, st.t).zoom * 1.15, 0.35)],
    zoomslow: ['🔎 천천히 줌 인', () => { const c = C().camera, z = camAt(c, st.t).zoom; setKey(c, 'zoom', st.t, z, 'easeInOut'); setKey(c, 'zoom', st.t + 2, z * 1.2, 'easeInOut'); }],
    speed: ['💨 집중선', () => addLayer(newLayer('vfx', { preset: 'speedlines', start: st.t }))],
    letterbox: ['🎞 레터박스', () => { const L = newLayer('vfx', { preset: 'letterbox', start: st.t }); L.end = C().duration; addLayer(L); }],
    glitch: ['📺 글리치', () => addLayer(newLayer('vfx', { preset: 'glitch', start: st.t }))],
    cutin: ['🅰 컷인 텍스트', () => {
      const L = newLayer('text', { start: st.t, name: '컷인 텍스트' }); L.text = '스킬 이름'; L.size = 140; L.italic = true; L.end = st.t + 1.6;
      L.props.x = W / 2; L.props.y = H / 2;
      setKey(L, 'scale', 0, 2.2); setKey(L, 'scale', 0.18, 1, 'expoOut'); setKey(L, 'opacity', 0, 0); setKey(L, 'opacity', 0.12, 1, 'linear');
      setKey(L, 'opacity', 1.3, 1); setKey(L, 'opacity', 1.6, 0, 'easeIn'); addLayer(L);
      const B = newLayer('color', { start: st.t, name: '컷인 띠' }); B.color = '#000000'; B.end = L.end; B.props.sy = 0.28; setKey(B, 'opacity', 0, 0); setKey(B, 'opacity', 0.12, 0.7); setKey(B, 'opacity', 1.3, 0.7); setKey(B, 'opacity', 1.6, 0);
      C().layers.splice(C().layers.indexOf(L), 0, B);
    }],
  };
  const ACT = {
    dashL: ['➡ 왼쪽에서 대시 등장', (L, lt, p) => { setKey(L, 'x', lt, p.x - 700, 'linear'); setKey(L, 'x', lt + 0.22, p.x, 'expoOut'); setKey(L, 'opacity', lt, 0); setKey(L, 'opacity', lt + 0.08, 1, 'linear'); }],
    dashR: ['⬅ 오른쪽에서 대시 등장', (L, lt, p) => { setKey(L, 'x', lt, p.x + 700, 'linear'); setKey(L, 'x', lt + 0.22, p.x, 'expoOut'); setKey(L, 'opacity', lt, 0); setKey(L, 'opacity', lt + 0.08, 1, 'linear'); }],
    lunge: ['⚡ 돌진 (앞으로 400)', (L, lt, p) => { const d = L.flip ? -400 : 400; setKey(L, 'x', lt, p.x, 'linear'); setKey(L, 'x', lt + 0.15, p.x + d, 'expoOut'); }],
    hurt: ['💢 피격 (밀림+흔들)', (L, lt, p) => { const d = L.flip ? 60 : -60; setKey(L, 'x', lt, p.x, 'step'); setKey(L, 'x', lt + 0.05, p.x + d, 'expoOut'); setKey(L, 'x', lt + 0.1, p.x + d * 0.4, 'linear'); setKey(L, 'x', lt + 0.15, p.x + d * 0.8, 'linear'); setKey(L, 'x', lt + 0.4, p.x, 'easeOut'); setKey(L, 'brightness', lt, 1, 'step'); setKey(L, 'brightness', lt + 0.01, 3, 'step'); setKey(L, 'brightness', lt + 0.12, 1, 'linear'); }],
    jump: ['⤴ 점프', (L, lt, p) => { setKey(L, 'y', lt, p.y); setKey(L, 'y', lt + 0.2, p.y - 180, 'easeOut'); setKey(L, 'y', lt + 0.4, p.y, 'easeIn'); }],
    fadein: ['◐ 페이드 인', (L, lt) => { setKey(L, 'opacity', lt, 0); setKey(L, 'opacity', lt + 0.4, 1, 'easeOut'); }],
    fadeout: ['◑ 페이드 아웃', (L, lt) => { setKey(L, 'opacity', lt, 1); setKey(L, 'opacity', lt + 0.4, 0, 'easeIn'); }],
    pop: ['⬆ 팝 (확대 등장)', (L, lt, p) => { setKey(L, 'scale', lt, p.scale * 0.6); setKey(L, 'scale', lt + 0.25, p.scale, 'backOut'); }],
    silhouette: ['⬛ 실루엣 → 원래색', (L, lt) => { setKey(L, 'brightness', lt, 0); setKey(L, 'brightness', lt + 0.5, 1, 'easeInOut'); }],
    afterimg: ['👥 잔상 복제', (L) => { for (let k = 1; k <= 3; k++) { const c = deepClone(L); c.id = uid('L'); c.name = L.name + ' 잔상' + k; c.start = L.start + k * 0.04; c.end = L.end + k * 0.04; c.props.opacity = 0.5 / k; delete c.keys.opacity; c.props.brightness = 2; c.blend = 'lighter'; C().layers.splice(C().layers.indexOf(L), 0, c); } }],
  };

  // ── 에셋 사용 ──
  function useAsset(a, p) {
    const t = st.t;
    const at = (L) => { if (p) { L.props.x = Math.round(p.x); L.props.y = Math.round(p.y); } return L; };
    if (a.type === 'image') {
      const L = at(newLayer('image', { asset: a.path, start: t, end: Math.max(t + 3, C().duration), name: a.name }));
      const isBg = /background|story art|(^|[/_ ])bg|chapter/i.test(a.path);
      if (!isBg && /^Images\/Sprites\/(Sinners|Other)\/[^/]+\/[^/]+$/.test(a.path)) { L.stand = true; L.face = -1; }
      if (isBg) { L.ay = 0.5; L.props.x = W / 2; L.props.y = H / 2; C().layers.unshift(L); st.sel = { kind: 'layer', id: L.id }; }
      else addLayer(L);
      // 크기 자동 맞춤 (배경: 화면 채우기, 스프라이트: 높이 900px 이하)
      assets.loadImage(a).then(img => {
        const s = isBg ? Math.max(W / img.width, H / img.height) : L.stand ? 0.55 : img.height > 950 ? 900 / img.height : 1;
        if (s !== 1) { L.props.scale = +s.toFixed(3); app.commit(); }
      }).catch(() => {});
    } else if (a.type === 'spine') {
      const L = addLayer(at(newLayer('spine', { asset: a.path, start: t, end: Math.max(t + 3, C().duration), name: a.name })));
      spineMgr.load(a).then(e => { const bh = e.bounds.y2 - e.bounds.y1; if (bh > 0) { L.props.scale = +(Math.min(1, 850 / bh)).toFixed(3); app.commit(); } }).catch(e => toast(e.message, 'err', 6000));
    }
    else if (a.type === 'atlas') {
      const sk = (assets.byName.get(a.key) || []).find(x => x.type === 'spine');
      if (sk) return useAsset(sk, p);
      toast('아틀라스와 짝이 되는 스켈레톤(.prefab/.json/.skel) 파일을 찾을 수 없습니다', 'err'); return;
    } else if (a.type === 'audio') {
      const c = { id: uid('au'), asset: a.path, name: a.name, start: t, offset: 0, duration: 0, volume: 1, loop: false };
      C().audio.push(c); st.sel = { kind: 'audio', id: c.id };
      assets.audioBuffer(a).then(b => { ensureDuration(t + b.duration); app.commit(); }).catch(() => toast('오디오 디코딩 실패: ' + a.name, 'err'));
    } else if (a.type === 'video') { addLayer(at(newLayer('video', { asset: a.path, start: t, end: t + 5, name: a.name }))); }
    else if (a.type === 'particle' || a.type === 'text') { applyParticleText(a, null, p); return; }
    else if (a.type === 'font') {
      assets.loadFont(a).then(f => { const L = selLayer(); if (L && L.type === 'text') { L.font = f; app.commit(); toast('폰트 적용'); } else toast('텍스트 레이어를 선택한 뒤 폰트를 적용하세요'); });
      return;
    } else if (a.type === 'story') { toast('스토리 JSON 은 스토리 메이커 모드에서 사용합니다'); return; }
    else { toast('지원하지 않는 형식', 'err'); return; }
    app.commit();
  }

  async function applyParticleText(a, L, p) {
    const r = parseUnityParticle(await assets.text(a));
    if (!r.found) { toast('파티클 값을 찾지 못했습니다 (Unity ParticleSystem 텍스트가 아닌 것 같습니다)', 'err'); return; }
    if (!L) { L = newLayer('vfx', { preset: 'emitter', start: st.t, name: a.name }); if (p) { L.props.x = p.x; L.props.y = p.y; } addLayer(L); }
    L.preset = 'emitter'; L.params = { ...L.params, ...r.params }; L.end = Math.max(L.end, L.start + r.duration);
    toast(`Unity 파티클 값 ${r.found}개 적용 (근사치)`, 'ok'); app.commit();
  }

  // ── 타임라인 ──
  let els = {};
  function updatePlayhead() {
    if (els.ph) els.ph.style.left = (HEAD + st.t * st.pps) + 'px';
    if (els.time) els.time.textContent = `${fmtTime(st.t)} / ${fmtTime(C().duration)}  (${Math.round(st.t * FPS)}f)`;
    if (st.playing && els.tl) {
      const x = HEAD + st.t * st.pps, sl = els.tl.scrollLeft, w = els.tl.clientWidth;
      if (x > sl + w - 40 || x < sl + HEAD) els.tl.scrollLeft = x - HEAD - 40;
    }
  }

  function keyTimes(obj, offset = 0) {
    const s = new Set(); for (const arr of Object.values(obj.keys || {})) for (const k of arr) s.add(Math.round((k.t + offset) * 1000) / 1000);
    return [...s].sort((a, b) => a - b);
  }

  function pointerDrag(e, onMove, onUp) {
    e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX;
    const mm = ev => onMove((ev.clientX - x0) / st.pps, ev);
    const mu = ev => { window.removeEventListener('pointermove', mm); window.removeEventListener('pointerup', mu); onUp && onUp(ev); };
    window.addEventListener('pointermove', mm); window.addEventListener('pointerup', mu);
  }

  function renderBottom(el) {
    const cut = C(), width = cut.duration * st.pps + 120;
    const tl = h('div', { class: 'tl' });
    const inner = h('div', { class: 'tl-inner', style: { width: (HEAD + width) + 'px' } });
    tl.append(inner);
    // 눈금자
    const ruler = h('div', { class: 'tl-track', style: { width: width + 'px' } });
    const step = st.pps > 200 ? 0.5 : st.pps > 60 ? 1 : st.pps > 25 ? 2 : 5;
    for (let s = 0; s <= cut.duration + 0.001; s += step) ruler.append(h('div', { class: 'tick', style: { left: s * st.pps + 'px' } }, fmtTime(s).replace(/\.\d+$/, '') + (step < 1 && s % 1 ? '.5' : '')));
    for (let s = 0; s <= cut.duration; s += step / 4) if (Math.abs(s / step - Math.round(s / step)) > 0.01) ruler.append(h('div', { class: 'tick minor', style: { left: s * st.pps + 'px' } }));
    const scrub = (e) => {
      const r = ruler.getBoundingClientRect();
      const go = ev => setTime(snap((ev.clientX - r.left) / st.pps), { inspector: false });
      go(e); if (st.playing) stop();
      pointerDrag(e, (_, ev) => go(ev), () => app.refreshInspector());
    };
    ruler.addEventListener('pointerdown', scrub);
    inner.append(h('div', { class: 'tl-r ruler' }, h('div', { class: 'tl-h' }, h('span', { class: 'muted small' }, '레이어 (위 = 앞)')), ruler));

    const mkRow = (cls, head, track, isSel, onSel) => {
      const r = h('div', { class: 'tl-r' + (isSel ? ' sel' : '') }, h('div', { class: 'tl-h ' + cls, onclick: onSel }, ...head), track);
      return r;
    };
    const trackEl = () => {
      const tr = h('div', { class: 'tl-track', style: { width: width + 'px' } });
      tr.append(h('div', { class: 'tl-end', style: { left: cut.duration * st.pps + 'px', width: '120px' } }));
      tr.addEventListener('pointerdown', e => { if (e.target === tr) { const r = tr.getBoundingClientRect(); setTime(snap((e.clientX - r.left) / st.pps)); } });
      tr.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/asset-id')) e.preventDefault(); });
      tr.addEventListener('drop', e => {
        const a = assets.get(e.dataTransfer.getData('text/asset-id')); if (!a) return; e.preventDefault();
        const r = tr.getBoundingClientRect(); st.t = snap(Math.max(0, (e.clientX - r.left) / st.pps)); useAsset(a);
      });
      return tr;
    };
    const diamonds = (tr, times, offset, onClick, onDrag) => {
      for (const kt of times) {
        const d = h('div', { class: 'kd' + (Math.abs(kt + offset - st.t) < 0.0006 ? ' cur' : ''), style: { left: (kt + offset) * st.pps + 'px' }, title: `키프레임 ${fmtTime(kt + offset)} (드래그: 이동, Alt+클릭: 삭제)` });
        d.addEventListener('pointerdown', e => {
          if (e.altKey) { e.stopPropagation(); onDrag(kt, null); app.commit(); return; }
          onClick(kt + offset);
          let moved = 0;
          pointerDrag(e, (dt) => { const nt = snap(Math.max(0, kt + dt)); moved = nt; d.style.left = (nt + offset) * st.pps + 'px'; }, () => { if (moved && Math.abs(moved - kt) > 0.0005) { onDrag(kt, moved); app.commit(); } });
        });
        tr.append(d);
      }
    };
    const moveKeysAt = (obj, kt, nt) => {
      for (const [p, arr] of Object.entries(obj.keys)) {
        const k = arr.find(k => Math.abs(k.t - kt) < 0.0006); if (!k) continue;
        if (nt == null) { arr.splice(arr.indexOf(k), 1); if (!arr.length) delete obj.keys[p]; continue; }
        const other = arr.find(o => o !== k && Math.abs(o.t - nt) < 0.0006); if (other) arr.splice(arr.indexOf(other), 1);
        k.t = Math.round(nt * 1000) / 1000; arr.sort((a, b) => a.t - b.t);
      }
    };

    // 카메라
    const camTr = trackEl();
    diamonds(camTr, keyTimes(cut.camera), 0, t => { st.sel = { kind: 'camera' }; setTime(t); app.refreshBottom(); }, (kt, nt) => moveKeysAt(cut.camera, kt, nt));
    inner.append(mkRow('cam', [h('span', { class: 'nm' }, '🎥 카메라')], camTr, st.sel?.kind === 'camera', () => { st.sel = { kind: 'camera' }; app.refresh(); }));

    // 레이어 (위가 앞)
    for (const L of [...cut.layers].reverse()) {
      const tr = trackEl();
      const isSel = st.sel?.kind === 'layer' && st.sel.id === L.id;
      const clip = h('div', { class: `clip t-${L.type}${isSel ? ' sel' : ''}${L.visible ? '' : ' hidden'}`, style: { left: L.start * st.pps + 'px', width: Math.max(6, (L.end - L.start) * st.pps) + 'px' } },
        h('div', { class: 'hdl l' }), L.name, h('div', { class: 'hdl r' }));
      clip.addEventListener('pointerdown', e => {
        st.sel = { kind: 'layer', id: L.id };
        const s0 = L.start, e0 = L.end, mode = e.target.classList.contains('l') ? 'l' : e.target.classList.contains('r') ? 'r' : 'm';
        let changed = false;
        pointerDrag(e, dt => {
          changed = true;
          if (mode === 'm') { const ns = snap(Math.max(0, s0 + dt)); L.start = ns; L.end = ns + (e0 - s0); }
          else if (mode === 'l') { L.start = snap(clamp(s0 + dt, 0, e0 - 1 / FPS)); }
          else L.end = snap(Math.max(L.start + 1 / FPS, e0 + dt));
          clip.style.left = L.start * st.pps + 'px'; clip.style.width = Math.max(6, (L.end - L.start) * st.pps) + 'px';
        }, () => { if (changed) { ensureDuration(L.end); app.commit(); } else app.refresh(); });
      });
      tr.append(clip);
      diamonds(tr, keyTimes(L), L.start, t => { st.sel = { kind: 'layer', id: L.id }; setTime(t); app.refreshBottom(); }, (kt, nt) => moveKeysAt(L, kt, nt));
      inner.append(mkRow('', [
        h('button', { title: '보이기/숨기기', onclick: e => { e.stopPropagation(); L.visible = !L.visible; app.commit(); } }, L.visible ? '👁' : '—'),
        h('span', { class: 'nm', title: L.name }, typeIcon(L.type) + ' ' + L.name),
        h('button', { title: '앞으로', onclick: e => { e.stopPropagation(); reorder(L, 1); } }, '▲'),
        h('button', { title: '뒤로', onclick: e => { e.stopPropagation(); reorder(L, -1); } }, '▼'),
      ], tr, isSel, () => { st.sel = { kind: 'layer', id: L.id }; app.refresh(); }));
    }
    // 오디오
    for (const c of cut.audio) {
      const tr = trackEl();
      const a = assets.find(c.asset);
      const dur = c.duration || (a && a._buf ? a._buf.duration - (c.offset || 0) : 2);
      const isSel = st.sel?.kind === 'audio' && st.sel.id === c.id;
      const clip = h('div', { class: 'clip t-audio' + (isSel ? ' sel' : ''), style: { left: c.start * st.pps + 'px', width: Math.max(6, dur * st.pps) + 'px' } }, h('div', { class: 'hdl r' }), (c.mute ? '🔇 ' : '') + (c.name || c.asset));
      if (a && a._buf) clip.prepend(waveform(a._buf, c.offset || 0, dur, Math.max(6, dur * st.pps)));
      else if (a) assets.audioBuffer(a).then(() => app.refreshBottomSoon()).catch(() => {});
      clip.addEventListener('pointerdown', e => {
        st.sel = { kind: 'audio', id: c.id };
        const s0 = c.start, d0 = dur, mode = e.target.classList.contains('r') ? 'r' : 'm'; let changed = false;
        pointerDrag(e, dt => {
          changed = true;
          if (mode === 'm') c.start = snap(Math.max(0, s0 + dt)); else c.duration = Math.max(0.05, snap(d0 + dt));
          clip.style.left = c.start * st.pps + 'px'; clip.style.width = Math.max(6, (mode === 'r' ? c.duration : d0) * st.pps) + 'px';
        }, () => { if (changed) app.commit(); else app.refresh(); });
      });
      tr.append(clip);
      inner.append(mkRow('aud', [h('span', { class: 'nm' }, '🔊 ' + (c.name || '오디오'))], tr, isSel, () => { st.sel = { kind: 'audio', id: c.id }; app.refresh(); }));
    }
    if (!cut.layers.length && !cut.audio.length) inner.append(h('div', { class: 'hint', style: { padding: '14px 20px', position: 'sticky', left: 0 } }, '왼쪽 에셋을 화면이나 타임라인으로 끌어다 놓거나, 위 [+ 레이어] / [빠른 효과] 를 사용하세요. 오디오는 놓은 시간에 배치됩니다.'));
    const ph = h('div', { class: 'playhead' });
    inner.append(ph);

    const tools = h('div', { class: 'tl-tools' },
      select('', [['', '+ 레이어…'], ...Object.entries(LAYER_TYPES).map(([k, v]) => [k, v])], async v => {
        if (!v) return;
        if (['image', 'spine', 'sheet', 'video'].includes(v)) {
          const a = await pickAsset(v === 'spine' ? ['spine'] : v === 'video' ? ['video'] : ['image']); if (!a) return app.refreshBottom();
          const L = newLayer(v, { asset: a.path, start: st.t, end: Math.max(st.t + 3, C().duration), name: a.name }); addLayer(L);
        } else addLayer(newLayer(v, { start: st.t }));
        app.commit();
      }),
      select('', [['', '⚡ 빠른 효과…'], ...Object.entries(QUICK).map(([k, v]) => [k, v[0]])], v => { if (!v) return; QUICK[v][1](); app.commit(); toast(QUICK[v][0] + ' 추가 @ ' + fmtTime(st.t)); }),
      h('span', { class: 'sep' }),
      h('label', { class: 'small muted' }, '확대', h('input', { type: 'range', min: 20, max: 500, value: st.pps, style: { width: '90px' }, oninput: e => { st.pps = +e.target.value; app.refreshBottomSoon(); } })),
      check(st.snap, v => (st.snap = v), '프레임 스냅'),
      h('span', { class: 'muted small', style: { marginLeft: 'auto' } }, '◆ Alt+클릭: 키 삭제 · 클립 끝 드래그: 길이'));
    el.append(h('div', { class: 'tl-wrap' }, tools, tl));
    const prev = els.tl ? els.tl.scrollLeft : 0, prevT = els.tl ? els.tl.scrollTop : 0;
    els = { tl, ph, time: els.time };
    tl.scrollLeft = prev; tl.scrollTop = prevT;
    updatePlayhead();
  }
  function typeIcon(t) { return { image: '🖼', spine: '🦴', sheet: '🎞', text: '🅰', vfx: '✨', color: '⬛', video: '📼' }[t] || ''; }
  function reorder(L, d) { const arr = C().layers, i = arr.indexOf(L), j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; app.commit(); }

  const waveCache = new WeakMap();
  function waveform(buf, off, dur, w) {
    const c = h('canvas', { class: 'wave', width: Math.min(4000, Math.ceil(w)), height: 24 });
    const ctx = c.getContext('2d'); const data = buf.getChannelData(0); const sr = buf.sampleRate;
    let peaks = waveCache.get(buf); if (!peaks) { peaks = new Float32Array(Math.ceil(data.length / 512)); for (let i = 0; i < peaks.length; i++) { let m = 0; for (let j = i * 512; j < Math.min(data.length, (i + 1) * 512); j++) m = Math.max(m, Math.abs(data[j])); peaks[i] = m; } waveCache.set(buf, peaks); }
    ctx.fillStyle = '#9be29b';
    for (let x = 0; x < c.width; x++) { const t = off + dur * x / c.width; const p = peaks[Math.floor(t * sr / 512)] || 0; ctx.fillRect(x, 12 - p * 11, 1, p * 22 + 1); }
    return c;
  }

  function renderTransport(el) {
    els.time = h('span', { class: 'time' });
    el.append(
      btn('⏮', () => setTime(0), '', '처음 (Home)'),
      btn('◀|', () => setTime(snap(st.t - 1 / FPS)), '', '이전 프레임 (←)'),
      st.playing ? btn('■ 정지', stop, 'on') : btn('▶ 재생', play, 'accent', 'Space'),
      btn('|▶', () => setTime(snap(st.t + 1 / FPS)), '', '다음 프레임 (→)'),
      btn('⏭', () => setTime(C().duration), '', '끝 (End)'),
      els.time,
      check(st.loop, v => (st.loop = v), '반복'),
      h('span', { class: 'muted small' }, '길이'), num(C().duration, (v, d) => { C().duration = Math.max(0.5, v); if (d) app.commit(); }, { step: 0.5, min: 0.5 }),
      h('span', { class: 'muted small' }, '화면을 드래그해 선택한 레이어 이동 · Alt+휠: 크기'));
    updatePlayhead();
  }

  // ── 인스펙터 ──
  function kfRow(obj, prop, def, localT, onSet) {
    const keys = obj.keys[prop];
    const val = sampleKeys(keys, localT, obj.props[prop] ?? def.def);
    const has = keys && keys.length; const on = has && keys.some(k => Math.abs(k.t - localT) < 0.0006);
    const input = num(val, (v, done) => { onSet(prop, v); if (done) app.commit(); else app.softChange(); }, { step: def.step, min: def.min, max: def.max });
    const kb = h('button', { class: 'kbtn' + (on ? ' on' : has ? ' has' : ''), title: on ? '이 시간의 키프레임 삭제' : '현재 시간에 키프레임 추가 (K)' }, '◆');
    kb.onclick = () => { if (on) removeKey(obj, prop, localT); else setKey(obj, prop, localT, val); app.commit(); };
    const prevK = has ? [...keys].reverse().find(k => k.t < localT - 0.0006) : null, nextK = has ? keys.find(k => k.t > localT + 0.0006) : null;
    return h('div', { class: 'row kf' }, h('label', { title: has ? `키 ${keys.length}개` : '' }, def.label),
      h('div', { class: 'ctl' }, input,
        has ? h('button', { class: 'kbtn', title: '이전 키', disabled: !prevK, onclick: () => setTime((obj === C().camera ? 0 : obj.start) + prevK.t) }, '‹') : null,
        has ? h('button', { class: 'kbtn', title: '다음 키', disabled: !nextK, onclick: () => setTime((obj === C().camera ? 0 : obj.start) + nextK.t) }, '›') : null), kb);
  }
  function easingSec(obj, localT) {
    const at = Object.entries(obj.keys).map(([p, arr]) => [p, arr.find(k => Math.abs(k.t - localT) < 0.0006)]).filter(x => x[1]);
    if (!at.length) return null;
    const e = at[0][1].e || 'linear';
    return sec('이 시간의 키프레임', row('이징', select(e, EASING_NAMES, v => { at.forEach(([, k]) => (k.e = v)); app.commit(); })),
      h('div', { class: 'hint' }, `속성: ${at.map(([p]) => (LAYER_PROPS[p] || CAM_PROPS[p] || { label: p }).label).join(', ')} — 이징은 이전 키 → 이 키 구간에 적용됩니다.`),
      btn('이 시간의 키 모두 삭제', () => { at.forEach(([p]) => removeKey(obj, p, localT)); app.commit(); }, 'danger'));
  }

  function setLayerProp(L, prop, v) {
    if (L.keys[prop] && L.keys[prop].length) setKey(L, prop, st.t - L.start, v); else L.props[prop] = v;
  }

  function renderInspector(el) {
    const cut = C();
    const ch = (fn) => (v, done) => { fn(v); if (done) app.commit(); else app.softChange(); };
    if (st.sel?.kind === 'camera') {
      el.append(sec('🎥 카메라', h('div', { class: 'hint' }, '줌·이동·회전·흔들림을 키프레임으로 애니메이션합니다. "화면 고정" 레이어는 카메라의 영향을 받지 않습니다.'),
        ...Object.entries(CAM_PROPS).map(([k, d]) => kfRow(cut.camera, k, d, st.t, (p, v) => { if (cut.camera.keys[p]?.length) setKey(cut.camera, p, st.t, v); else cut.camera.props[p] = v; }))));
      const es = easingSec(cut.camera, st.t); if (es) el.append(es);
      el.append(sec('빠른 카메라', h('div', { class: 'btns' }, ...['shake', 'zoom', 'zoomslow'].map(k => btn(QUICK[k][0], () => { QUICK[k][1](); app.commit(); })))));
      return;
    }
    const clip = selClip();
    if (clip) {
      el.append(sec('🔊 오디오 클립', right(btn('삭제', () => { cut.audio.splice(cut.audio.indexOf(clip), 1); st.sel = null; app.commit(); }, 'danger')),
        row('이름', text(clip.name, ch(v => (clip.name = v)))),
        row('파일', assetField(clip.asset, ['audio'], p => { clip.asset = p; app.commit(); }, { allowNone: false })),
        row('시작(초)', num(clip.start, ch(v => (clip.start = Math.max(0, v))), { step: 0.01, min: 0 })),
        row('파일 오프셋', num(clip.offset || 0, ch(v => (clip.offset = Math.max(0, v))), { step: 0.01, min: 0 })),
        row('길이(0=전체)', num(clip.duration || 0, ch(v => (clip.duration = Math.max(0, v))), { step: 0.05, min: 0 })),
        row('볼륨', h('input', { type: 'range', min: 0, max: 1.5, step: 0.01, value: clip.volume ?? 1, oninput: e => (clip.volume = +e.target.value), onchange: () => app.commit() })),
        row('', check(clip.loop, v => { clip.loop = v; app.commit(); }, '반복'), check(clip.mute, v => { clip.mute = v; app.commit(); }, '음소거')),
        btn('▶ 여기서 재생', () => { setTime(clip.start); play(); })));
      return;
    }
    const L = selLayer();
    if (!L) {
      el.append(sec('연출 설정',
        row('이름', text(app.project.name, ch(v => (app.project.name = v)))),
        row('길이(초)', num(cut.duration, ch(v => (cut.duration = Math.max(0.5, v))), { step: 0.5, min: 0.5 })),
        row('배경색', color(cut.bg || '#000000', ch(v => (cut.bg = v)))),
        h('div', { class: 'hint' }, '레이어를 클릭하거나 화면에서 선택하세요. 왼쪽 에셋을 더블클릭하면 현재 시간에 추가됩니다.')));
      el.append(sec('빠른 효과 (현재 시간)', h('div', { class: 'btns' }, ...Object.entries(QUICK).map(([k, [lab, fn]]) => btn(lab, () => { fn(); app.commit(); })))));
      return;
    }
    const lt = st.t - L.start;
    el.append(sec(`${typeIcon(L.type)} ${LAYER_TYPES[L.type]}`, right(
      btn('복제', () => dupLayer(L), '', 'Ctrl+D'), btn('삭제', () => delLayer(L), 'danger', 'Delete')),
      row('이름', text(L.name, ch(v => (L.name = v)))),
      row('구간(초)', num(L.start, ch(v => (L.start = Math.max(0, v))), { step: 1 / FPS, min: 0 }), h('span', { class: 'muted' }, '~'), num(L.end, ch(v => { L.end = Math.max(L.start + 0.01, v); ensureDuration(L.end); }), { step: 1 / FPS })),
      row('', check(L.visible, v => { L.visible = v; app.commit(); }, '보이기'), check(L.screen, v => { L.screen = v; app.commit(); }, '화면 고정'), check(L.flip, v => { L.flip = v; app.commit(); }, '좌우반전')),
      row('합성', select(L.blend, BLENDS, v => { L.blend = v; app.commit(); })),
      ['image', 'sheet', 'video'].includes(L.type) ? row('기준점', num(L.ax, ch(v => (L.ax = v)), { step: 0.05 }), num(L.ay, ch(v => (L.ay = v)), { step: 0.05 })) : null));

    // 종류별
    const ts = sec('내용');
    if (['image', 'sheet', 'spine', 'video'].includes(L.type)) ts.append(row('파일', assetField(L.asset, L.type === 'spine' ? ['spine'] : L.type === 'video' ? ['video'] : ['image'], p => { L.asset = p; app.commit(); }, { allowNone: false })));
    if (L.type === 'image') {
      ts.append(row('', check(L.stand, v => { L.stand = v; if (v && L.face == null) L.face = -1; app.commit(); }, '스탠딩 시트 (몸만 잘라 + 표정 합성)')));
      const a = assets.find(L.asset); const S = L.stand && a ? sheetNow(a) : null;
      if (S && a._imgReady && S.faces.length) {
        const grid = h('div', { class: 'faces' });
        grid.append(h('div', { class: 'f' + ((L.face ?? -1) === -1 ? ' on' : ''), style: { backgroundImage: `url(${faceThumb(a, -1)})` }, onclick: () => { L.face = -1; app.commit(); } }, '기본'));
        S.faces.forEach((f, i) => grid.append(h('div', { class: 'f' + (L.face === i ? ' on' : ''), style: { backgroundImage: `url(${faceThumb(a, i)})` }, onclick: () => { L.face = i; app.commit(); } }, String(i + 1))));
        ts.append(h('div', { class: 'small muted' }, '표정'), grid);
      }
    }
    if (L.type === 'sheet') ts.append(
      row('열 × 행', num(L.cols, ch(v => (L.cols = Math.max(1, v | 0))), { min: 1 }), num(L.rows, ch(v => (L.rows = Math.max(1, v | 0))), { min: 1 })),
      row('프레임 수', num(L.frames, ch(v => (L.frames = Math.max(1, v | 0))), { min: 1 })),
      row('FPS', num(L.fps, ch(v => (L.fps = Math.max(1, v))), { min: 1 })), row('', check(L.loop, v => { L.loop = v; app.commit(); }, '반복')));
    if (L.type === 'spine') {
      const a = assets.find(L.asset); const entry = a ? spineMgr.now(a, L.atlas ? assets.find(L.atlas) : null) : null;
      ts.append(row('아틀라스', assetField(L.atlas, ['atlas'], p => { L.atlas = p; app.commit(); })), h('div', { class: 'hint' }, '비우면 같은 이름의 아틀라스(.txt/.atlas)와 PNG 를 자동으로 찾습니다.'));
      if (entry && entry.error) ts.append(h('div', { class: 'hint', style: { color: '#ff9b8f' } }, entry.error.message));
      if (entry && entry.animations) {
        ts.append(row('애니메이션', select(L.anim, [['', '(첫 번째)'], ...entry.animations.map(x => [x.name, `${x.name} (${x.duration.toFixed(2)}s)`])], v => {
          L.anim = v; const an = entry.animations.find(x => x.name === v); if (an && !L.loop) { L.end = L.start + an.duration / (L.speed || 1); ensureDuration(L.end); } app.commit();
        })));
        if (entry.skins.length > 1) ts.append(row('스킨', select(L.skin, [['', '(기본)'], ...entry.skins.map(s => [s, s])], v => { L.skin = v; app.commit(); })));
      }
      ts.append(row('속도', num(L.speed ?? 1, ch(v => (L.speed = v)), { step: 0.05 })), row('', check(L.loop !== false, v => { L.loop = v; app.commit(); }, '반복')));
    }
    if (L.type === 'video') ts.append(row('', check(L.loop, v => { L.loop = v; app.commit(); }, '반복'), check(L.muted, v => { L.muted = v; app.commit(); }, '소리 끄기')), h('div', { class: 'hint' }, '영상 소리는 재생 중에만 나오며 영상 내보내기에는 포함되지 않습니다. 소리가 필요하면 오디오 트랙을 사용하세요.'));
    if (L.type === 'text') {
      const fonts = assets.fonts();
      ts.append(h('div', { style: { margin: '4px 0' } }, area(L.text, ch(v => (L.text = v)), 2)),
        row('폰트', select(L.font, [['', '기본'], ...fonts.map(f => [f.family, f.name])], v => { L.font = v; app.commit(); })),
        row('크기 · 굵기', num(L.size, ch(v => (L.size = v)), { min: 4 }), select(L.weight, [['400', '보통'], ['700', '굵게'], ['900', '아주 굵게']], v => { L.weight = v; app.commit(); })),
        row('색 · 외곽선', color(L.color, ch(v => (L.color = v))), color(L.stroke, ch(v => (L.stroke = v))), num(L.strokeW, ch(v => (L.strokeW = v)), { min: 0 })),
        row('정렬', select(L.align, { left: '왼쪽', center: '가운데', right: '오른쪽' }, v => { L.align = v; app.commit(); }), check(L.italic, v => { L.italic = v; app.commit(); }, '기울임')),
        row('타자 효과', num(L.cps || 0, ch(v => (L.cps = Math.max(0, v))), { min: 0 }), h('span', { class: 'muted small' }, '자/초 (0=끔)')));
    }
    if (L.type === 'color') ts.append(row('색', color(L.color, ch(v => (L.color = v)))));
    if (L.type === 'vfx') {
      ts.append(row('프리셋', select(L.preset, Object.fromEntries(Object.entries(VFX_PRESETS).map(([k, v]) => [k, v.label])), v => { L.preset = v; L.params = {}; L.screen = !!VFX_PRESETS[v].screen; app.commit(); })),
        row('시드', num(L.seed || 1, ch(v => (L.seed = v | 0))), btn('🎲', () => { L.seed = Math.floor(Math.random() * 1e6); app.commit(); }, '', '무작위 패턴')),
        app.vfxParamsUI(L.preset, L.params),
        row('Unity 파티클', assetField('', ['particle', 'text'], (p, a) => a && applyParticleText(a, L), { allowNone: false })),
        h('div', { class: 'hint' }, 'Unity ParticleSystem 텍스트(YAML/JSON 덤프)를 놓으면 수명·속도·크기·방출량·중력·색을 읽어 이미터에 적용합니다.'));
    }
    if (ts.children.length > 1) el.append(ts);

    el.append(sec(`변형 · 키프레임  (로컬 ${lt.toFixed(2)}s)`, ...Object.entries(LAYER_PROPS).map(([k, d]) => kfRow(L, k, d, lt, (p, v) => setLayerProp(L, p, v)))));
    const es = easingSec(L, lt); if (es) el.append(es);
    el.append(sec('빠른 동작 (현재 시간부터)', h('div', { class: 'btns' }, ...Object.entries(ACT).map(([k, [lab, fn]]) => btn(lab, () => {
      if (st.t < L.start || st.t > L.end) { toast('재생 위치가 레이어 구간 안에 있어야 합니다', 'err'); return; }
      fn(L, lt, layerPropsAt(L, st.t)); app.commit();
    }))), h('div', { class: 'hint' }, '대시 등장/돌진/피격 + 빠른 효과의 타격 콤보를 조합하면 전투 하이라이트 같은 연출을 빠르게 만들 수 있습니다.')));
  }

  function dupLayer(L) { const c = deepClone(L); c.id = uid('L'); c.name = L.name + ' 복사'; C().layers.splice(C().layers.indexOf(L) + 1, 0, c); st.sel = { kind: 'layer', id: c.id }; app.commit(); }
  function delLayer(L) { C().layers.splice(C().layers.indexOf(L), 1); st.sel = null; app.commit(); }

  // ── 스테이지 마우스 ──
  function down(p) {
    if (st.playing) stop();
    const hit = app.stage.hitTest(p.x, p.y);
    let L = hit ? C().layers.find(l => l.id === hit.id) : null;
    if (L && L.locked) L = null;
    if (!L) { const cur = selLayer(); if (cur && cur.type === 'vfx') L = cur; }
    if (!L) { st.sel = null; app.refresh(); return; }
    if (st.sel?.id !== L.id) { st.sel = { kind: 'layer', id: L.id }; app.refresh(); }
    const pp = layerPropsAt(L, st.t), z = L.screen ? 1 : camAt(C().camera, st.t).zoom;
    st.drag = { L, x0: p.x, y0: p.y, px: pp.x, py: pp.y, z };
  }
  function move(p) {
    const d = st.drag; if (!d) return;
    if (st.t < d.L.start || st.t >= d.L.end) return;
    setLayerProp(d.L, 'x', Math.round(d.px + (p.x - d.x0) / d.z));
    setLayerProp(d.L, 'y', Math.round(d.py + (p.y - d.y0) / d.z));
    d.moved = true;
  }
  function up() { if (st.drag && st.drag.moved) app.commit(); st.drag = null; }
  function wheel(e) {
    const L = selLayer(); if (!L || !e.altKey) return false;
    e.preventDefault(); const p = layerPropsAt(L, st.t);
    setLayerProp(L, 'scale', Math.max(0.01, +(p.scale * (e.deltaY < 0 ? 1.05 : 1 / 1.05)).toFixed(4)));
    app.softChange(); clearTimeout(st._wt); st._wt = setTimeout(() => app.commit(), 400);
    return true;
  }

  function keydown(e) {
    if (e.code === 'Space') { e.preventDefault(); st.playing ? stop() : play(); return true; }
    if (e.key === 'ArrowLeft') { setTime(snap(st.t - (e.shiftKey ? 1 : 1 / FPS))); return true; }
    if (e.key === 'ArrowRight') { setTime(snap(st.t + (e.shiftKey ? 1 : 1 / FPS))); return true; }
    if (e.key === 'Home') { setTime(0); return true; }
    if (e.key === 'End') { setTime(C().duration); return true; }
    const L = selLayer();
    if ((e.key === 'Delete' || e.key === 'Backspace')) {
      if (L) { delLayer(L); return true; }
      const c = selClip(); if (c) { C().audio.splice(C().audio.indexOf(c), 1); st.sel = null; app.commit(); return true; }
    }
    if (e.key === 'd' && (e.ctrlKey || e.metaKey) && L) { e.preventDefault(); dupLayer(L); return true; }
    if ((e.key === 'k' || e.key === 'K') && L) { const p = layerPropsAt(L, st.t), lt = st.t - L.start; for (const k of ['x', 'y', 'scale', 'rot', 'opacity']) setKey(L, k, lt, p[k]); app.commit(); toast('위치/크기/회전/불투명도 키 추가'); return true; }
    if (e.key === 'Escape' && st.playing) { stop(); return true; }
    return false;
  }

  return {
    st, draw, tick, down, move, up, wheel, useAsset, renderBottom, renderTransport, renderInspector, keydown, play, stop,
    reset() { st.t = 0; st.sel = null; },
    startExport() { st.t = 0; st.sel = null; st.loop = false; play(); },
    get playing() { return st.playing; },
  };
}
