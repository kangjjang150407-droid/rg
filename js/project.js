// 프로젝트 데이터 모델 + 실행취소 기록
import { uid, deepClone, sampleKeys } from './util.js';
import { VFX_PRESETS } from './vfx.js';

export const LAYER_PROPS = {
  x: { label: 'X', def: 960, step: 1 },
  y: { label: 'Y', def: 540, step: 1 },
  scale: { label: '크기', def: 1, step: 0.01 },
  sx: { label: '가로 배율', def: 1, step: 0.01 },
  sy: { label: '세로 배율', def: 1, step: 0.01 },
  rot: { label: '회전°', def: 0, step: 1 },
  opacity: { label: '불투명도', def: 1, step: 0.01, min: 0, max: 1 },
  brightness: { label: '밝기', def: 1, step: 0.05, min: 0 },
  blur: { label: '블러', def: 0, step: 0.5, min: 0 },
};
export const CAM_PROPS = {
  x: { label: '카메라 X', def: 0, step: 1 },
  y: { label: '카메라 Y', def: 0, step: 1 },
  zoom: { label: '줌', def: 1, step: 0.01, min: 0.05 },
  rot: { label: '회전°', def: 0, step: 0.5 },
  shake: { label: '흔들림', def: 0, step: 1, min: 0 },
};

export const LAYER_TYPES = {
  image: '이미지/스프라이트', spine: 'Spine 애니메이션', sheet: '스프라이트 시트', text: '텍스트', vfx: 'VFX', color: '단색 화면', video: '영상',
};

export function newLine(prev) {
  return {
    id: uid('l'), speaker: '', title: '', text: '', place: '',
    bg: '', bgm: '', sfx: '', voice: '',
    chars: prev ? deepClone(prev.chars).map(c => ({ ...c, anim: 'none' })) : [],
    fx: { shake: 0, flash: '', fadeIn: false, vfx: [] },
    wait: 0,
  };
}
export function newChar(asset, name = '') {
  return { id: uid('c'), asset: asset || '', atlas: '', anim: 'none', spineAnim: '', name, x: 0.5, y: 0, scale: 1, flip: false, enter: 'fade', bright: 'auto', face: null, feeling: '' };
}

export function newProject() {
  return {
    app: 'limbus-direction-maker', version: 1, name: '새 연출', mode: 'story',
    story: {
      settings: { cps: 45, autoWait: 1.4, nameColor: '#f0c674', font: '', fontSize: 40, boxOpacity: 0.82, charHeight: 980, headSize: 300, headTop: 70, faceMap: {} },
      lines: [newLine()],
    },
    cut: {
      duration: 8,
      layers: [],
      camera: { props: Object.fromEntries(Object.entries(CAM_PROPS).map(([k, v]) => [k, v.def])), keys: {} },
      audio: [],
      bg: '#000000',
    },
  };
}

export function newLayer(type, opts = {}) {
  const L = {
    id: uid('L'), type, name: opts.name || LAYER_TYPES[type], start: opts.start || 0, end: opts.end ?? (opts.start || 0) + 3,
    visible: true, locked: false, screen: false, blend: 'source-over',
    props: Object.fromEntries(Object.entries(LAYER_PROPS).map(([k, v]) => [k, v.def])),
    keys: {},
    flip: false, ax: 0.5, ay: 0.5,
    asset: opts.asset || '',
  };
  if (type === 'image') { L.ay = 1; L.props.y = 1040; }
  if (type === 'spine') { L.atlas = ''; L.anim = ''; L.loop = true; L.speed = 1; L.skin = ''; L.props.y = 1000; L.props.scale = 0.4; }
  if (type === 'sheet') { L.cols = 4; L.rows = 4; L.frames = 16; L.fps = 24; L.loop = true; }
  if (type === 'text') { L.text = '텍스트'; L.font = ''; L.size = 96; L.color = '#ffffff'; L.stroke = '#000000'; L.strokeW = 6; L.align = 'center'; L.cps = 0; L.weight = '900'; L.italic = false; L.screen = true; }
  if (type === 'vfx') { L.preset = opts.preset || 'burst'; L.params = {}; L.seed = Math.floor(Math.random() * 1e6); const P = VFX_PRESETS[L.preset]; L.end = L.start + (P ? P.duration : 1); if (P && P.screen) L.screen = true; if (!opts.name && P) L.name = P.label; }
  if (type === 'color') { L.color = '#ffffff'; L.screen = true; L.props.x = 960; L.props.y = 540; }
  if (type === 'video') { L.loop = false; L.muted = false; }
  return L;
}

export function layerPropsAt(L, t) {
  const o = {};
  for (const k of Object.keys(LAYER_PROPS)) o[k] = sampleKeys(L.keys[k], t - L.start, L.props[k] ?? LAYER_PROPS[k].def);
  return o;
}
export function camAt(cam, t) {
  const o = {};
  for (const k of Object.keys(CAM_PROPS)) o[k] = sampleKeys(cam.keys[k], t, cam.props[k] ?? CAM_PROPS[k].def);
  return o;
}

// 키프레임 설정 (시간은 레이어 로컬)
export function setKey(obj, prop, t, v, e = 'easeInOut') {
  t = Math.round(t * 1000) / 1000;
  const arr = obj.keys[prop] || (obj.keys[prop] = []);
  const ex = arr.find(k => Math.abs(k.t - t) < 0.0005);
  if (ex) { ex.v = v; } else { arr.push({ t, v, e }); arr.sort((a, b) => a.t - b.t); }
}
export function removeKey(obj, prop, t) {
  const arr = obj.keys[prop]; if (!arr) return;
  const i = arr.findIndex(k => Math.abs(k.t - t) < 0.0005);
  if (i >= 0) arr.splice(i, 1);
  if (!arr.length) delete obj.keys[prop];
}

// 실행취소/다시실행
export class History {
  constructor(get, set, limit = 120) { this.get = get; this.set = set; this.limit = limit; this.undoStack = []; this.redoStack = []; this.last = JSON.stringify(get()); }
  commit() {
    const s = JSON.stringify(this.get());
    if (s === this.last) return false;
    this.undoStack.push(this.last); if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = []; this.last = s; return true;
  }
  undo() { if (!this.undoStack.length) return false; this.redoStack.push(this.last); this.last = this.undoStack.pop(); this.set(JSON.parse(this.last)); return true; }
  redo() { if (!this.redoStack.length) return false; this.undoStack.push(this.last); this.last = this.redoStack.pop(); this.set(JSON.parse(this.last)); return true; }
  reset() { this.undoStack = []; this.redoStack = []; this.last = JSON.stringify(this.get()); }
}

// 스토리 캐릭터 이름 → Drive 스탠딩 시트 (기본값, 사용자가 바꾸면 기억)
export const CAST = {
  '단테': 'Images/Sprites/Sinners/Dante/Dante.png',
  '이상': 'Images/Sprites/Sinners/Yi Sang/YiSang.png',
  '파우스트': 'Images/Sprites/Sinners/Faust/Faust.png',
  '돈키호테': 'Images/Sprites/Sinners/Don Quixote/DonQuixote.png',
  '료슈': 'Images/Sprites/Sinners/Ryoshu/Ryoshu.png',
  '뫼르소': 'Images/Sprites/Sinners/Meursault/Meursault.png',
  '홍루': 'Images/Sprites/Sinners/Hong Lu/HongLu.png',
  '히스클리프': 'Images/Sprites/Sinners/Heathcliff/Heathcliff.png',
  '이스마엘': 'Images/Sprites/Sinners/Ishmael/Ishmael.png',
  '로쟈': 'Images/Sprites/Sinners/Rodion/Rodion.png',
  '싱클레어': 'Images/Sprites/Sinners/Sinclair/Sinclair.png',
  '오티스': 'Images/Sprites/Sinners/Outis/Outis.png',
  '그레고르': 'Images/Sprites/Sinners/Gregor/Gregor.png',
  '베르길리우스': 'Images/Sprites/Other/Vergilius/Vergilius.png',
  '카론': 'Images/Sprites/Other/Charon/Charon.png',
  '유리': 'Images/Sprites/Main Story/Canto I/Other/yuri.png',
};
const LS_CAST = 'ldm.cast.v1';
export function castMemory() { try { return JSON.parse(localStorage.getItem(LS_CAST) || '{}'); } catch { return {}; } }
export function rememberCast(name, path) { const m = castMemory(); if (path) m[name] = path; else delete m[name]; try { localStorage.setItem(LS_CAST, JSON.stringify(m)); } catch {} }
export function castFor(name) { return castMemory()[name] || CAST[name] || ''; }

const split = (v) => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
const nameOf = (v) => String(v).split(':')[0].trim();

// 게임 스토리 JSON(dataList) → 라인 변환
// textJson: KR_xxx.json (model/teller/title/content/place), metaJson: xxx.json (characterlist/bg/bgm/soundeffect/voice/feeling/effect/cg)
// resolve(name, kind) → Drive 경로 (kind: bg | bgm | sfx | voice | cg | char)
export function importGameStory(textJson, metaJson, resolve) {
  const lines = [];
  const meta = new Map(((metaJson && metaJson.dataList) || []).map(d => [d.id, d]));
  let prev = null;
  for (const d of textJson.dataList || []) {
    const m = meta.get(d.id) || {};
    const L = newLine(prev);
    L.chars.forEach(c => (c.anim = 'none'));
    L.speaker = d.teller || d.model || '';
    L.title = d.title || '';
    L.text = (d.content || '').replace(/<[^>]+>/g, '');
    L.place = d.place || '';
    if (m.bg) { const b = nameOf(m.bg); L.bg = /^black/i.test(b) ? '#none' : resolve(b, 'bg') || ('?' + b); }
    if (m.cg) {
      for (const part of split(m.cg)) {
        const [nm, mode = ''] = part.split(':').map(x => x.trim());
        if (/^black$/i.test(nm)) { if (/fadein/i.test(mode)) L.fx.fadeIn = true; if (/fadeout/i.test(mode) && !/fadein/i.test(mode)) L.bg = '#none'; continue; }
        if (/^off$/i.test(mode)) continue;
        const r = resolve(nm, 'cg'); if (r) { L.bg = r; if (/fade/i.test(mode)) L.fx.fadeIn = true; }
      }
    }
    if (m.bgm) { const [b, vol] = String(m.bgm).split(':'); L.bgm = vol === '0' ? '#stop' : resolve(b.trim(), 'bgm') || ('?' + b.trim()); }
    if (m.soundeffect) {
      const list = split(m.soundeffect).map(x => resolve(nameOf(x), 'sfx')).filter(Boolean);
      L.sfx = list[0] || ''; L.sfxMore = list.slice(1);
    }
    if (m.voice) L.voice = resolve(nameOf(m.voice), 'voice') || '';
    if (m.characterlist) {
      for (const part of split(m.characterlist)) {
        const seg = part.split(':').map(x => x.trim());
        const name = seg[0], slot = parseInt(seg[1], 10);
        if (!name) continue;
        if (name === 'ALL') { if (slot < 0) L.chars = []; continue; }
        if (slot < 0) { L.chars = L.chars.filter(c => c.name !== name); continue; }
        const x = isNaN(slot) ? 0.5 : Math.min(0.92, Math.max(0.08, slot / 10));
        const ex = L.chars.find(c => c.name === name);
        if (ex) ex.x = x; else { const c = newChar(resolve(name, 'char') || '', name); c.x = x; c.enter = /fade/i.test(seg.slice(2).join(':')) ? 'fade' : 'fade'; L.chars.push(c); }
      }
    }
    const setFeeling = (name, f) => { const c = L.chars.find(c => c.name === name); if (c) { c.feeling = f; c.face = null; } };
    if (m.feeling) setFeeling(d.model || L.speaker, m.feeling);
    for (const e of split(m.effect)) {
      let mm;
      if ((mm = /^Feeling:(.+?)=(.+)$/i.exec(e))) setFeeling(mm[1].trim(), mm[2].trim());
      else if (/Shake/i.test(e)) { const st = /strength=(\d+)/i.exec(e) || /\[(\d+)\]/.exec(e); L.fx.shake = Math.min(60, (st ? +st[1] : 10) * 2); }
      else if (/flash/i.test(e)) L.fx.flash = '#ffffff';
    }
    if (/^(surprise|shock|shork)/i.test(m.feeling || '')) L.chars.forEach(c => { if (c.name === (d.model || L.speaker)) c.anim = 'jump'; });
    lines.push(L); prev = L;
  }
  return lines;
}
