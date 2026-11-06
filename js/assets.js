// 에셋 라이브러리: 로컬 파일만 사용 (네트워크 요청 없음 → 게임 서버에 어떤 부하도 주지 않음)
import { uid } from './util.js';

const EXT = {
  image: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'],
  audio: ['wav', 'mp3', 'ogg', 'm4a', 'aac', 'flac', 'opus'],
  video: ['mp4', 'webm', 'mov'],
  font: ['ttf', 'otf', 'woff', 'woff2'],
  text: ['txt', 'atlas', 'json', 'prefab', 'skel', 'bytes', 'yaml', 'yml', 'asset', 'anim', 'mat', 'controller'],
};

export const TYPE_LABEL = {
  image: '이미지', audio: '오디오', video: '영상', font: '폰트',
  spine: 'Spine 스켈레톤', atlas: 'Spine 아틀라스', story: '스토리 데이터', particle: 'Unity 파티클', text: '텍스트', other: '기타',
};

export function extOf(name) { const m = /\.([^.]+)$/.exec(name); return m ? m[1].toLowerCase() : ''; }
export function baseKey(name) {
  // "01_yisang.atlas.prefab" → "01_yisang", "BGM_Title #540197.bytes" → "bgm_title"
  let n = name.split('/').pop().toLowerCase();
  n = n.replace(/\s*#\d+/g, '');
  for (let i = 0; i < 3; i++) n = n.replace(/\.(atlas|prefab|txt|json|skel|bytes|png|jpg|jpeg|webp|wav|mp3|ogg|asset)$/, '');
  return n.trim();
}

class AssetLibrary extends EventTarget {
  constructor() {
    super();
    this.items = new Map(); // id → asset
    this.byPath = new Map();
    this._findCache = new Map(); this._img = new Map(); this._txt = new Map(); this._buf = new Map(); this._font = new Map();
    this.audioCtx = null;
  }
  get list() { return [...this.items.values()]; }

  async addFiles(fileList) {
    const files = [...fileList];
    const added = [];
    for (const f of files) {
      const path = (f.webkitRelativePath || f._path || f.name).replace(/^\/+/, '');
      if (this.byPath.has(path)) continue;
      const ext = extOf(f.name);
      let type = 'other';
      for (const [t, list] of Object.entries(EXT)) if (list.includes(ext)) type = t;
      if (type === 'other' && !ext && f.size < 4e6) type = 'text';
      const a = { id: uid('a'), name: f.name, path, ext, type, size: f.size, file: f, url: null, key: baseKey(f.name) };
      this.items.set(a.id, a); this.byPath.set(path, a); added.push(a);
    }
    this._findCache.clear();
    // 텍스트 파일 분류 (Spine 아틀라스 / 스켈레톤 / 스토리 / 파티클)
    const texts = added.filter(a => a.type === 'text');
    for (let i = 0; i < texts.length; i += 50) {
      await Promise.all(texts.slice(i, i + 50).map(a => this._classify(a)));
    }
    this._findCache.clear();
    for (const a of added) if (a.type === 'font') this.loadFont(a).catch(() => {});
    this.dispatchEvent(new Event('change'));
    return added;
  }

  async _classify(a) {
    if (a.size > 8e6) return;
    let head;
    try {
      const blob = a.file.slice(0, 4096);
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = 0; for (let i = 0; i < Math.min(buf.length, 512); i++) if (buf[i] === 0) bin++;
      if (bin > 4) { // 바이너리
        if (/\.skel/i.test(a.name)) a.type = 'spine';
        return;
      }
      head = new TextDecoder().decode(buf);
    } catch { return; }
    const t = head.replace(/^﻿/, '');
    if (/"skeleton"\s*:/.test(t) && /"spine"\s*:|"bones"\s*:/.test(t)) a.type = 'spine';
    else if (/^\s*[^\n{]+\.(png|jpg|webp)\s*\r?\n\s*size\s*:/i.test(t) || (/\n\s*size\s*:\s*\d+/.test(t) && /\n\s*(bounds|xy)\s*:/.test(t))) a.type = 'atlas';
    else if (/"dataList"\s*:/.test(t)) a.type = 'story';
    else if (/ParticleSystem|startLifetime|InitialModule|EmissionModule/.test(t)) a.type = 'particle';
  }

  url(a) { if (!a) return null; if (!a.url) a.url = URL.createObjectURL(a.file); return a.url; }
  get(id) { return this.items.get(id); }

  // 경로/이름으로 찾기 (프로젝트 재연결용)
  find(ref, type) {
    if (!ref) return null;
    if (typeof ref === 'object') ref = ref.path || ref.name;
    if (this.byPath.has(ref)) return this.byPath.get(ref);
    const ck = ref + '|' + type;
    if (this._findCache.has(ck)) return this._findCache.get(ck);
    const r = this._find(ref, type);
    this._findCache.set(ck, r);
    return r;
  }
  _find(ref, type) {
    const want = baseKey(ref);
    const name = ref.split('/').pop().toLowerCase();
    let best = null;
    for (const a of this.items.values()) {
      if (type && (Array.isArray(type) ? !type.includes(a.type) : a.type !== type)) continue;
      if (a.name.toLowerCase() === name) return a;
      if (!best && a.key === want) best = a;
    }
    return best;
  }

  search(q, type) {
    q = (q || '').toLowerCase().trim();
    const terms = q.split(/\s+/).filter(Boolean);
    const out = [];
    for (const a of this.items.values()) {
      if (type && type !== 'all') {
        if (type === 'spine' ? !['spine', 'atlas', 'particle'].includes(a.type) : type === 'text' ? !['text', 'story', 'other'].includes(a.type) : a.type !== type) continue;
      }
      const p = a.path.toLowerCase();
      if (terms.every(x => p.includes(x))) out.push(a);
    }
    return out;
  }

  loadImage(a) {
    if (!a) return Promise.reject(new Error('no asset'));
    if (!this._img.has(a.id)) {
      this._img.set(a.id, new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => { a._imgReady = img; this.dispatchEvent(new Event('ready')); res(img); };
        img.onerror = () => rej(new Error('이미지 로드 실패: ' + a.name));
        img.src = this.url(a);
      }));
    }
    return this._img.get(a.id);
  }
  // 동기 접근 (렌더 루프용). 아직 로드 안 됐으면 로드 시작하고 null
  imageNow(a) {
    if (!a) return null;
    const p = this._img.get(a.id);
    if (!p) { this.loadImage(a).catch(() => {}); return null; }
    return a._imgReady || null;
  }
  text(a) {
    if (!this._txt.has(a.id)) this._txt.set(a.id, a.file.text());
    return this._txt.get(a.id);
  }
  ctx() {
    if (!this.audioCtx) this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    return this.audioCtx;
  }
  audioBuffer(a) {
    if (!this._buf.has(a.id)) {
      this._buf.set(a.id, a.file.arrayBuffer().then(b => this.ctx().decodeAudioData(b)).then(buf => { a._buf = buf; a.duration = buf.duration; this.dispatchEvent(new Event('ready')); return buf; }));
    }
    return this._buf.get(a.id);
  }
  async loadFont(a) {
    if (this._font.has(a.id)) return this._font.get(a.id);
    const family = 'asset-' + a.key.replace(/[^a-z0-9_-]/gi, '_');
    const p = a.file.arrayBuffer().then(async b => {
      const ff = new FontFace(family, b); await ff.load(); document.fonts.add(ff); a.family = family; this.dispatchEvent(new Event('fonts')); return family;
    });
    this._font.set(a.id, p);
    return p;
  }
  fonts() { return this.list.filter(a => a.type === 'font' && a.family); }

  // 스켈레톤에 맞는 아틀라스 찾기
  findAtlasFor(skel) {
    const k = skel.key;
    const atlases = this.list.filter(a => a.type === 'atlas');
    return atlases.find(a => a.key === k)
      || atlases.find(a => a.key === k.replace(/\.atlas$/, ''))
      || atlases.find(a => a.path.replace(/[^/]+$/, '') === skel.path.replace(/[^/]+$/, '') && (a.key.includes(k) || k.includes(a.key)))
      || null;
  }
}

export const assets = new AssetLibrary();
