// 에셋 라이브러리: 제공된 Google Drive 공유 폴더의 파일을 직접 사용한다.
// - 파일 목록: data/drive/*.json (tools/build_manifest.py 로 생성한 경로 → 파일 ID 매니페스트)
// - 파일 내용: 필요할 때만 drive.usercontent.google.com 에서 받아 브라우저 Cache Storage 에 보관
// 게임 서버에는 어떤 요청도 보내지 않는다.

// Google 은 브라우저에서의 Drive 직접 다운로드(CORS)를 막으므로
//  1) server.py 로 실행하면 /drive/<ID> (서버가 Drive 에서 대신 받아 캐시)  ← 모든 파일 형식
//  2) 정적 호스팅이면 이미지는 lh3.googleusercontent.com, 그 외는 Google API 키가 있을 때 googleapis.com
const THUMB = (id, s = 160) => `https://lh3.googleusercontent.com/d/${id}=s${s}`;
const IMG_FULL = (id) => `https://lh3.googleusercontent.com/d/${id}=s0`;
const API = (id, key) => `https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=${encodeURIComponent(key)}`;
const CACHE = 'ldm-drive-v1';
const MAX_PARALLEL = 6;

export const TYPE_LABEL = {
  image: '이미지', audio: '오디오', video: '영상', font: '폰트',
  spine: 'Spine 스켈레톤', atlas: 'Spine 아틀라스', story: '스토리 데이터', particle: 'Unity 파티클', text: '텍스트', other: '기타',
};

export function extOf(name) { const m = /\.([^.]+)$/.exec(name); return m ? m[1].toLowerCase() : ''; }
export function baseKey(name) {
  let n = String(name).split('/').pop().toLowerCase();
  n = n.replace(/\s*#\d+/g, '');
  for (let i = 0; i < 3; i++) n = n.replace(/\.(atlas|prefab|txt|json|skel|bytes|png|jpg|jpeg|webp|wav|mp3|ogg|asset)$/, '');
  return n.trim();
}

function classify(path, name, ext) {
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) return 'image';
  if (['wav', 'mp3', 'ogg', 'm4a', 'aac', 'flac', 'opus'].includes(ext)) return 'audio';
  if (['mp4', 'webm', 'mov'].includes(ext)) return 'video';
  if (['ttf', 'otf', 'woff', 'woff2'].includes(ext)) return 'font';
  const low = name.toLowerCase();
  if (/\.atlas(\.prefab|\.txt)?$/.test(low)) return 'atlas';
  if (ext === 'prefab') return 'spine';
  if (/\.skel(\.bytes)?$/.test(low)) return 'spine';
  if (path.startsWith('Text/Text/') && ext === 'txt') return 'atlas';
  if (path.startsWith('Text/Json/') && ext === 'json') return 'story';
  if (/particle/i.test(name) && ['txt', 'asset', 'yaml', 'json'].includes(ext)) return 'particle';
  if (['txt', 'json', 'bytes', 'yaml', 'asset'].includes(ext)) return 'text';
  return 'other';
}

class AssetLibrary extends EventTarget {
  constructor() {
    super();
    this.items = new Map(); this.byPath = new Map(); this.byName = new Map();
    this.index = null; this.chunks = new Map(); // key → {loaded, promise, info, dirs}
    this._findCache = new Map(); this._img = new Map(); this._txt = new Map(); this._buf = new Map(); this._font = new Map(); this._blob = new Map();
    this.audioCtx = null; this.active = 0; this.queue = []; this.loadingCount = 0;
  }
  get list() { return [...this.items.values()]; }

  // ── 매니페스트 ──
  async init() {
    if (this.index) return this.index;
    if (!this._initP) {
      const ping = fetch('drive/ping').then(r => r.ok && r.json()).then(j => !!(j && j.ok)).catch(() => false);
      this._initP = Promise.all([fetch('data/drive/index.json').then(r => r.json()), ping]).then(([idx, proxy]) => {
        this.proxy = proxy;
        this.index = idx;
        for (const c of idx.chunks) this.chunks.set(c.key, { info: c, loaded: false, promise: null, dirs: [] });
        this.dispatchEvent(new Event('change'));
        return idx;
      });
    }
    return this._initP;
  }
  chunkKeyOf(path) { const parts = path.split('/'); parts.pop(); return parts.slice(0, 2).join('/'); }
  async ensureChunk(key) {
    await this.init();
    const c = this.chunks.get(key);
    if (!c) return false;
    if (!c.promise) {
      c.promise = fetch('data/drive/' + c.info.file).then(r => r.json()).then(j => {
        c.dirs = j.dirs.map(d => (d ? key + '/' + d : key));
        for (const [di, name, id] of j.files) {
          const path = c.dirs[di] + '/' + name;
          const ext = extOf(name);
          const a = { id, name, path, ext, type: classify(path, name, ext), key: baseKey(name), chunk: key, dir: c.dirs[di] };
          this.items.set(id, a); this.byPath.set(path, a);
          const arr = this.byName.get(a.key); if (arr) arr.push(a); else this.byName.set(a.key, [a]);
        }
        c.loaded = true; this._findCache.clear();
        this.dispatchEvent(new Event('change'));
        return true;
      });
    }
    return c.promise;
  }
  ensureChunks(keys) { return Promise.all(keys.map(k => this.ensureChunk(k))); }
  ensureFor(paths) { return this.ensureChunks([...new Set(paths.filter(p => p && p.includes('/')).map(p => this.chunkKeyOf(p)))]); }
  ensureAll() { return this.ensureChunks([...this.chunks.keys()]); }

  // 폴더 탐색: path 아래 하위 폴더 / 파일
  async browse(path) {
    await this.init();
    const keys = [...this.chunks.keys()];
    if (!path) return { dirs: [...new Set(keys.map(k => k.split('/')[0]))].sort().map(n => ({ name: n, path: n })), files: [] };
    if (!path.includes('/')) {
      const subs = keys.filter(k => k.startsWith(path + '/')).map(k => ({ name: k.slice(path.length + 1), path: k, count: this.chunks.get(k).info.count }));
      let files = [];
      if (this.chunks.has(path)) { await this.ensureChunk(path); files = this.list.filter(a => a.dir === path); }
      return { dirs: subs, files };
    }
    const key = path.split('/').slice(0, 2).join('/');
    await this.ensureChunk(key);
    const c = this.chunks.get(key);
    if (!c) return { dirs: [], files: [] };
    const pre = path + '/';
    const dirs = new Set();
    for (const d of c.dirs) if (d.startsWith(pre)) dirs.add(d.slice(pre.length).split('/')[0]);
    const files = [];
    for (const a of this.items.values()) if (a.chunk === key && a.dir === path) files.push(a);
    files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return { dirs: [...dirs].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(n => ({ name: n, path: pre + n })), files };
  }

  get(id) { return this.items.get(id); }

  // 경로/이름으로 찾기 (로드된 목록 안에서, 동기)
  find(ref, type) {
    if (!ref) return null;
    if (typeof ref === 'object') ref = ref.path || ref.name;
    ref = String(ref);
    const p = this.byPath.get(ref); if (p) return p;
    if (ref.includes('/')) {
      const key = this.chunkKeyOf(ref);
      const c = this.chunks.get(key);
      if (!this.index || (c && !c.loaded)) { this.ensureChunk(key); return null; }
    }
    const ck = ref + '|' + type;
    if (this._findCache.has(ck)) return this._findCache.get(ck);
    const r = this._find(ref, type);
    this._findCache.set(ck, r);
    return r;
  }
  _find(ref, type, prefer) {
    const want = baseKey(ref);
    const name = ref.split('/').pop().toLowerCase();
    const ok = a => !type || (Array.isArray(type) ? type.includes(a.type) : a.type === type);
    const cands = (this.byName.get(want) || []).filter(ok);
    if (!cands.length) return null;
    const exact = cands.filter(a => a.name.toLowerCase() === name);
    const pool = exact.length ? exact : cands;
    if (prefer) { for (const p of prefer) { const pr = pool.find(a => a.path.startsWith(p)); if (pr) return pr; } }
    // 업데이트 추출본보다 정리된 폴더를 우선
    return pool.find(a => !a.path.startsWith('Other/')) || pool[0];
  }
  // 필요한 목록을 불러온 뒤 찾기
  async findAsync(ref, type, chunkKeys, prefer) {
    if (!ref) return null;
    await this.init();
    if (ref.includes('/')) { await this.ensureFor([ref]); const a = this.byPath.get(ref); if (a) return a; }
    if (chunkKeys) await this.ensureChunks(chunkKeys);
    return this._find(ref, type, prefer);
  }

  search(q, { type, under } = {}) {
    const terms = (q || '').toLowerCase().split(/\s+/).filter(Boolean);
    const out = [];
    for (const a of this.items.values()) {
      if (under && !a.path.startsWith(under + '/')) continue;
      if (type && type !== 'all' && a.type !== type) continue;
      const p = a.path.toLowerCase();
      if (terms.every(x => p.includes(x))) { out.push(a); if (out.length >= 3000) break; }
    }
    return out;
  }

  thumb(a, s) { return a ? (this.proxy ? 'thumb/' + a.id : THUMB(a.id, s)) : ''; }

  // ── 파일 내용 (Drive 에서 다운로드, 캐시) ──
  _schedule(fn) {
    return new Promise((res, rej) => {
      const run = () => {
        this.active++; this.loadingCount++; this.dispatchEvent(new Event('loading'));
        fn().then(res, rej).finally(() => { this.active--; this.loadingCount--; this.dispatchEvent(new Event('loading')); const n = this.queue.shift(); if (n) n(); });
      };
      if (this.active < MAX_PARALLEL) run(); else this.queue.push(run);
    });
  }
  blob(a) {
    if (!a) return Promise.reject(new Error('에셋 없음'));
    if (!this._blob.has(a.id)) {
      const p = this._schedule(async () => {
        await this.init();
        const key = localStorage.getItem('ldm.apiKey') || '';
        const url = this.proxy ? 'drive/' + a.id : a.type === 'image' ? IMG_FULL(a.id) : key ? API(a.id, key) : null;
        if (!url) throw new Error(`"${a.name}" 은(는) server.py 로 실행해야 Drive 에서 받을 수 있습니다 (이미지 외 파일)`);
        let cache = null;
        if (!this.proxy) { try { cache = await caches.open(CACHE); const hit = await cache.match(url); if (hit) return await hit.blob(); } catch {} }
        const r = await fetch(url, { credentials: 'omit' });
        if (!r.ok) throw new Error(`Drive 다운로드 실패 (${r.status}): ${a.name}`);
        if ((r.headers.get('content-type') || '').includes('text/html')) throw new Error('Drive 가 파일 대신 안내 페이지를 반환했습니다: ' + a.name);
        if (cache && !this.proxy) { try { await cache.put(url, r.clone()); } catch {} }
        return await r.blob();
      });
      p.catch(() => this._blob.delete(a.id));
      this._blob.set(a.id, p);
    }
    return this._blob.get(a.id);
  }
  async url(a) { if (!a) return null; if (!a.url) a.url = URL.createObjectURL(await this.blob(a)); return a.url; }

  loadImage(a) {
    if (!a) return Promise.reject(new Error('no asset'));
    if (!this._img.has(a.id)) {
      const p = this.url(a).then(u => new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => { a._imgReady = img; this.dispatchEvent(new Event('ready')); res(img); };
        img.onerror = () => rej(new Error('이미지 로드 실패: ' + a.name));
        img.src = u;
      }));
      p.catch(e => { a._err = e.message; this._img.delete(a.id); });
      this._img.set(a.id, p);
    }
    return this._img.get(a.id);
  }
  imageNow(a) {
    if (!a) return null;
    if (!a._imgReady && !this._img.has(a.id) && !a._err) this.loadImage(a).catch(() => {});
    return a._imgReady || null;
  }
  text(a) {
    if (!this._txt.has(a.id)) {
      const p = this.blob(a).then(b => b.text()).then(t => t.replace(/^﻿/, ''));
      p.catch(() => this._txt.delete(a.id));
      this._txt.set(a.id, p);
    }
    return this._txt.get(a.id);
  }
  async json(a) { return JSON.parse(await this.text(a)); }
  ctx() {
    if (!this.audioCtx) this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    return this.audioCtx;
  }
  audioBuffer(a) {
    if (!this._buf.has(a.id)) {
      const p = this.blob(a).then(b => b.arrayBuffer()).then(b => this.ctx().decodeAudioData(b)).then(buf => { a._buf = buf; a.duration = buf.duration; this.dispatchEvent(new Event('ready')); return buf; });
      p.catch(() => this._buf.delete(a.id));
      this._buf.set(a.id, p);
    }
    return this._buf.get(a.id);
  }
  async loadFont(a) {
    if (this._font.has(a.id)) return this._font.get(a.id);
    const family = 'asset-' + a.key.replace(/[^a-z0-9_-]/gi, '_');
    const p = this.blob(a).then(b => b.arrayBuffer()).then(async b => {
      const ff = new FontFace(family, b); await ff.load(); document.fonts.add(ff); a.family = family; this.dispatchEvent(new Event('fonts')); return family;
    });
    this._font.set(a.id, p);
    return p;
  }
  fonts() { return this.list.filter(a => a.type === 'font' && a.family); }

  // 스켈레톤에 맞는 아틀라스 찾기 (Text/Prefab 의 X.atlas.prefab 또는 Text/Text 의 X.txt)
  async findAtlasFor(skel) {
    await this.ensureChunks(['Text/Prefab', 'Text/Text']);
    const atl = (this.byName.get(skel.key) || []).filter(a => a.type === 'atlas');
    return atl.find(a => a.dir === skel.dir) || atl[0] || null;
  }
}

export const assets = new AssetLibrary();
