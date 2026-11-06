// 스토리 스탠딩 시트 분석기
// Drive 의 스탠딩 PNG(예: Images/Sprites/Sinners/Don Quixote/DonQuixote.png)는
// [전신 몸 1개 + 표정(얼굴) 타일 여러 개] 가 한 장에 들어 있다.
// 알파 채널로 덩어리를 나눠 몸/표정을 구분하고, 표정 타일이 몸의 머리 위치에 정확히 겹치는 좌표를
// 템플릿 매칭으로 찾아 게임 스토리처럼 "몸 + 선택한 표정"으로 합성한다.
import { assets } from './assets.js';

const LS = 'ldm.standing.v2';
const memo = new Map();
let store = {};
try { store = JSON.parse(localStorage.getItem(LS) || '{}'); } catch {}
const persist = () => { try { localStorage.setItem(LS, JSON.stringify(store)); } catch {} };

function components(alpha, w, h, thr = 24) {
  const lab = new Int32Array(w * h).fill(-1);
  const comps = [];
  const stack = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (lab[i] !== -1 || alpha[i] < thr) continue;
    const id = comps.length; let sp = 0; stack[sp++] = i; lab[i] = id;
    let x1 = w, y1 = h, x2 = 0, y2 = 0, n = 0;
    while (sp) {
      const k = stack[--sp]; const x = k % w, y = (k / w) | 0; n++;
      if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx; if (lab[q] === -1 && alpha[q] >= thr) { lab[q] = id; stack[sp++] = q; }
      }
    }
    comps.push({ x1, y1, x2, y2, n, w: x2 - x1 + 1, h: y2 - y1 + 1 });
  }
  return comps;
}

function pixels(img, scale) {
  const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
  return { w, h, d: g.getImageData(0, 0, w, h).data };
}

// 얼굴 타일(rect, 스케일 s의 픽셀)과 몸 영역의 차이 (작을수록 일치)
function sad(P, face, bx, by, step) {
  const { w, d } = P; let sum = 0, cnt = 0;
  for (let y = 0; y < face.h; y += step) for (let x = 0; x < face.w; x += step) {
    const fi = ((face.y + y) * w + face.x + x) * 4;
    const fa = d[fi + 3]; if (fa < 128) continue;
    const bi = ((by + y) * w + bx + x) * 4;
    sum += Math.abs(d[fi] - d[bi]) + Math.abs(d[fi + 1] - d[bi + 1]) + Math.abs(d[fi + 2] - d[bi + 2]) + Math.abs(fa - d[bi + 3]);
    cnt++;
  }
  return cnt ? sum / cnt : 1e9;
}

function matchFace(img, body, face) {
  // 거친 단계 → 세밀 단계 순으로 위치 탐색
  const levels = [1 / 8, 1 / 4, 1 / 2, 1];
  let best = null;
  for (const s of levels) {
    const P = pixels(img, s);
    const F = { x: Math.round(face.x * s), y: Math.round(face.y * s), w: Math.max(1, Math.round(face.w * s)), h: Math.max(1, Math.round(face.h * s)) };
    const B = { x: Math.round(body.x * s), y: Math.round(body.y * s), w: Math.round(body.w * s), h: Math.round(body.h * s) };
    let xs, ys;
    if (!best) { xs = [B.x - F.w / 2, B.x + B.w - F.w / 2]; ys = [B.y - F.h / 3, B.y + B.h * 0.5]; }
    else { const r = 3; xs = [best.x * s - r, best.x * s + r]; ys = [best.y * s - r, best.y * s + r]; }
    let bb = { v: 1e9 };
    const step = s < 0.5 ? 1 : 2;
    for (let y = Math.max(0, Math.floor(ys[0])); y <= Math.min(P.h - F.h, Math.ceil(ys[1])); y++) {
      for (let x = Math.max(0, Math.floor(xs[0])); x <= Math.min(P.w - F.w, Math.ceil(xs[1])); x++) {
        // 자기 자신(타일 원래 위치)과 겹치는 위치는 제외
        if (Math.abs(x - F.x) < F.w && Math.abs(y - F.y) < F.h) continue;
        const v = sad(P, F, x, y, step);
        if (v < bb.v) bb = { v, x, y };
      }
    }
    if (bb.v >= 1e9) return null;
    best = { x: bb.x / s, y: bb.y / s, v: bb.v };
  }
  return best;
}

export function analyze(img) {
  const s = Math.min(1, 512 / Math.max(img.width, img.height));
  const P = pixels(img, s);
  const alpha = new Uint8Array(P.w * P.h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = P.d[i * 4 + 3];
  const comps = components(alpha, P.w, P.h).filter(c => c.n > 6 && c.w * c.h > 30);
  const toFull = c => ({ x: Math.max(0, Math.floor(c.x1 / s) - 2), y: Math.max(0, Math.floor(c.y1 / s) - 2), w: Math.ceil(c.w / s) + 4, h: Math.ceil(c.h / s) + 4 });
  if (!comps.length) return { body: { x: 0, y: 0, w: img.width, h: img.height }, faces: [], anchor: null };
  // 가장 큰(높은) 덩어리 = 몸
  const main = comps.reduce((a, b) => (b.h * Math.sqrt(b.n) > a.h * Math.sqrt(a.n) ? b : a));
  // 비슷한 크기로 여러 개 있는 덩어리 = 표정 타일
  const rest = comps.filter(c => c !== main && c.h < main.h * 0.6);
  const big = rest.filter(c => c.w * c.h > main.w * main.h * 0.004);
  const faces = [];
  if (big.length >= 2) {
    const hs = big.map(c => c.h).sort((a, b) => a - b), med = hs[hs.length >> 1];
    const ws = big.map(c => c.w).sort((a, b) => a - b), medw = ws[ws.length >> 1];
    for (const c of big) if (Math.abs(c.h - med) < med * 0.35 && Math.abs(c.w - medw) < medw * 0.45) faces.push(c);
  }
  // 몸 = 주 덩어리 + 표정이 아닌 큰 덩어리(무기 등)가 몸 근처에 있으면 합침
  const body = { x1: main.x1, y1: main.y1, x2: main.x2, y2: main.y2 };
  for (const c of rest) {
    if (faces.includes(c) || c.n < main.n * 0.01) continue;
    const near = c.x2 >= main.x1 - main.w * 0.6 && c.x1 <= main.x2 + main.w * 0.6 && c.y2 >= main.y1 && c.y1 <= main.y2;
    if (near) { body.x1 = Math.min(body.x1, c.x1); body.y1 = Math.min(body.y1, c.y1); body.x2 = Math.max(body.x2, c.x2); body.y2 = Math.max(body.y2, c.y2); }
  }
  // 표정 순서: 위→아래, 왼쪽→오른쪽 (행 단위)
  faces.sort((a, b) => (Math.abs(a.y1 - b.y1) < Math.min(a.h, b.h) * 0.5 ? a.x1 - b.x1 : a.y1 - b.y1));
  const B = toFull({ x1: body.x1, y1: body.y1, w: body.x2 - body.x1 + 1, h: body.y2 - body.y1 + 1 });
  const F = faces.map(toFull).map(f => ({ ...f, w: Math.min(f.w, img.width - f.x), h: Math.min(f.h, img.height - f.y) }));
  // 몸의 머리 위치 찾기: 여러 표정 중 가장 잘 맞는 것 기준
  let anchor = null, def = -1;
  const tries = F.slice(0, 4);
  for (let i = 0; i < tries.length; i++) {
    const m = matchFace(img, B, tries[i]);
    if (m && (!anchor || m.v < anchor.v)) { anchor = m; def = i; }
  }
  return {
    w: img.width, h: img.height, body: B, faces: F,
    anchor: anchor ? { x: Math.round(anchor.x - B.x), y: Math.round(anchor.y - B.y), score: Math.round(anchor.v) } : null,
    defaultFace: def,
  };
}

// 동기 접근: 분석 결과가 없으면 비동기로 시작하고 null 반환
export function sheetNow(a) {
  if (!a) return null;
  if (store[a.id]) return store[a.id];
  if (memo.has(a.id)) return memo.get(a.id).value || null;
  const p = assets.loadImage(a).then(img => new Promise(r => setTimeout(r, 0)).then(() => {
    const res = analyze(img);
    store[a.id] = res; persist(); p.value = res;
    assets.dispatchEvent(new Event('ready'));
    return res;
  }));
  p.catch(() => {});
  memo.set(a.id, p);
  return null;
}
export function sheet(a) { sheetNow(a); return store[a.id] ? Promise.resolve(store[a.id]) : memo.get(a.id); }
export function setAnchor(a, x, y) { const s = store[a.id]; if (!s) return; s.anchor = { ...(s.anchor || {}), x: Math.round(x), y: Math.round(y), manual: true }; persist(); }
export function reanalyze(a) { delete store[a.id]; memo.delete(a.id); persist(); return sheetNow(a); }

// 표정 타일 미리보기용 dataURL (작게)
const thumbs = new Map();
export function faceThumb(a, i, size = 64) {
  const k = a.id + ':' + i;
  if (thumbs.has(k)) return thumbs.get(k);
  const img = a._imgReady, S = store[a.id]; if (!img || !S) return '';
  const r = i < 0 ? (S.anchor ? { x: S.body.x + S.anchor.x, y: S.body.y + S.anchor.y, w: S.faces[0]?.w || S.body.w, h: S.faces[0]?.h || S.body.w } : S.body) : S.faces[i];
  if (!r) return '';
  const c = document.createElement('canvas'); const k2 = size / Math.max(r.w, r.h); c.width = Math.round(r.w * k2); c.height = Math.round(r.h * k2);
  c.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  const u = c.toDataURL(); thumbs.set(k, u); return u;
}

// ctx 원점 = 몸 크롭의 (가로 중앙, 위쪽). 1단위 = 원본 1px. 반환: 로컬 bbox
export function drawStanding(ctx, a, faceIdx) {
  const img = assets.imageNow(a); if (!img) return null;
  const S = sheetNow(a);
  if (!S) return null;
  const B = S.body;
  ctx.drawImage(img, B.x, B.y, B.w, B.h, -B.w / 2, 0, B.w, B.h);
  if (faceIdx != null && faceIdx >= 0 && S.faces[faceIdx] && S.anchor) {
    const f = S.faces[faceIdx];
    ctx.drawImage(img, f.x, f.y, f.w, f.h, -B.w / 2 + S.anchor.x, S.anchor.y, f.w, f.h);
  }
  return { x: -B.w / 2, y: 0, w: B.w, h: B.h, sheet: S };
}
