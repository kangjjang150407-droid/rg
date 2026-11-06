// 메인 컨트롤러
import { $, $$, h, toast, download, W, H } from './util.js';
import { assets } from './assets.js';
import { mixer } from './audio.js';
import { Stage } from './stage.js';
import { VFX_PRESETS } from './vfx.js';
import { newProject, History } from './project.js';
import { initLibrary } from './library.js';
import { createStory } from './story.js';
import { createCut } from './cut.js';
import { row, num, color, check, select, text, assetField, openModal } from './ui.js';
window.__assets = assets; // 디버깅용

const LS_KEY = 'ldm.project.v1';

const app = {
  project: null, exporting: false,
  stage: new Stage($('#stage')),
};
window.__app = app; // 디버깅용

function loadSaved() {
  try { const s = localStorage.getItem(LS_KEY); if (s) { const p = JSON.parse(s); if (p && p.app === 'limbus-direction-maker') return migrate(p); } } catch {}
  return newProject();
}
function migrate(p) {
  const base = newProject();
  p.story = Object.assign(base.story, p.story || {}); p.story.settings = Object.assign(newProject().story.settings, p.story.settings || {});
  p.cut = Object.assign(base.cut, p.cut || {});
  return p;
}
app.project = loadSaved();
const history = new History(() => app.project, (p) => { app.project = p; app.refresh(); save(); });

const modes = { story: createStory(app), cut: createCut(app) };
app.modes = modes;
const mode = () => modes[app.project.mode] || modes.story;

// ── 저장 ──
let saveTmr;
function save() { clearTimeout(saveTmr); saveTmr = setTimeout(() => { try { localStorage.setItem(LS_KEY, JSON.stringify(app.project)); } catch (e) { console.warn('자동 저장 실패', e); } }, 400); }

app.commit = () => { history.commit(); save(); app.refresh(); };
app.softChange = () => { save(); };

// ── UI 갱신 ──
app.refreshBottom = () => { const el = $('#bottom'); el.innerHTML = ''; mode().renderBottom(el); };
app.refreshInspector = () => {
  const el = $('#inspector'); const sc = el.scrollTop;
  const active = document.activeElement; if (active && el.contains(active) && active.matches('textarea, input[type=text]')) { /* 입력 중 재구성 방지 */ pendingInspector = true; return; }
  el.innerHTML = ''; mode().renderInspector(el); el.scrollTop = sc; pendingInspector = false;
};
let pendingInspector = false;
document.addEventListener('focusout', () => { if (pendingInspector) setTimeout(() => app.refreshInspector(), 0); });
app.refreshTransport = () => { const el = $('#transport'); el.innerHTML = ''; mode().renderTransport(el); };
app.refresh = () => { app.refreshTransport(); app.refreshBottom(); app.refreshInspector(); $('#btnUndo').disabled = !history.undoStack.length; $('#btnRedo').disabled = !history.redoStack.length; };
let soonI = 0, soonB = 0;
app.refreshInspectorSoon = () => { cancelAnimationFrame(soonI); soonI = requestAnimationFrame(() => app.refreshInspector()); };
app.refreshBottomSoon = () => { cancelAnimationFrame(soonB); soonB = requestAnimationFrame(() => app.refreshBottom()); };
app.useAsset = (a) => mode().useAsset(a);

// VFX 파라미터 편집 UI (스토리/연출 공용)
const PARAM_LABEL = {
  count: '개수', speed: '속도', life: '수명(초)', gravity: '중력', size: '크기', spread: '퍼짐 각도', direction: '방향°', color: '색', glow: '발광색', blend: '합성', texture: '텍스처', stagger: '시차',
  length: '꼬리 길이', width: '두께', radius: '반경', angle: '각도°', arc: '호 각도°', swipe: '휘두름 시간', flip: '반전', squash: '세로 비율', rate: '방출량/초', areaW: '영역 폭', areaH: '영역 높이',
  endColor: '끝 색', fadeIn: '페이드인', sizeEnd: '끝 크기 배율', sway: '흔들림', inner: '안쪽 반경', fps: 'FPS', opacity: '불투명도', peak: '최대 밝기', attack: '켜짐(초)', decay: '꺼짐(초)',
  strength: '강도', height: '높이', inTime: '등장 시간', slices: '조각 수', offset: '어긋남', rgb: 'RGB 분리', amount: '양',
};
app.vfxParamsUI = (preset, params, onAny) => {
  const P = VFX_PRESETS[preset]; if (!P) return null;
  const wrap = h('details', {}, h('summary', { class: 'small muted', style: { cursor: 'pointer', margin: '4px 0' } }, '세부 설정'));
  const changed = (k) => (v, done) => { params[k] = v; onAny && onAny(); if (done) app.commit(); else app.softChange(); };
  for (const [k, def] of Object.entries(P.defaults)) {
    const v = params[k] ?? def; const lab = PARAM_LABEL[k] || k;
    if (k === 'texture') wrap.append(row(lab, assetField(params.texture || '', ['image'], p => { params.texture = p; app.commit(); })));
    else if (k === 'blend') wrap.append(row(lab, select(v, { 'source-over': '보통', lighter: '더하기', screen: '스크린', multiply: '곱하기' }, changed(k))));
    else if (typeof def === 'boolean') wrap.append(row(lab, check(v, changed(k))));
    else if (typeof def === 'number') wrap.append(row(lab, num(v, changed(k), { step: Math.abs(def) >= 50 ? 10 : Math.abs(def) >= 5 ? 1 : 0.01 })));
    else if (/color|glow/i.test(k)) wrap.append(row(lab, color(v || '#ffffff', changed(k)), k === 'endColor' ? check(!!params[k], on => { params[k] = on ? '#ff4400' : ''; app.commit(); }, '사용') : null));
    else wrap.append(row(lab, text(v, changed(k))));
  }
  return wrap;
};

// ── 모드 전환 ──
function setMode(m) {
  if (mode().playing) mode().stop();
  app.project.mode = m; save();
  $$('.mode').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
  app.refresh();
}
$$('.mode').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));

// ── 스테이지 입력 ──
const cv = $('#stage');
function stagePoint(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
cv.addEventListener('pointerdown', e => { if (app.exporting) return; cv.setPointerCapture(e.pointerId); mixer.resume(); mode().down(stagePoint(e), e); });
cv.addEventListener('pointermove', e => { if (e.buttons) mode().move(stagePoint(e), e); });
cv.addEventListener('pointerup', e => mode().up(stagePoint(e), e));
cv.addEventListener('wheel', e => { if (mode().wheel) mode().wheel(e); }, { passive: false });
const vp = $('#viewport');
vp.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/asset-id')) { e.preventDefault(); vp.classList.add('drop'); } });
vp.addEventListener('dragleave', () => vp.classList.remove('drop'));
vp.addEventListener('drop', e => {
  vp.classList.remove('drop');
  const a = assets.get(e.dataTransfer.getData('text/asset-id')); if (!a) return;
  e.preventDefault(); e.stopPropagation(); mode().useAsset(a, stagePoint(e), e.shiftKey);
});

// ── 키보드 ──
window.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = ['input', 'textarea', 'select'].includes(tag) && !(tag === 'input' && ['checkbox', 'range', 'color'].includes(e.target.type));
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(); return; }
  if (typing) return;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? history.redo() : history.undo(); return; }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); history.redo(); return; }
  if (e.key === 'Escape' && app.exporting) { cancelExport(); return; }
  if (e.key === 'Escape' && !$('#modal').hidden) { $('#modal').hidden = true; return; }
  if (app.exporting) return;
  mode().keydown(e);
});

// ── 파일 메뉴 ──
function saveFile() {
  history.commit(); save();
  download((app.project.name || 'project').replace(/[\\/:*?"<>|]/g, '_') + '.ldm.json', JSON.stringify(app.project, null, 1));
  toast('프로젝트 저장됨 (Drive 파일 경로로 저장되어 다시 열면 자동 연결됩니다)', 'ok', 5000);
}
$('#btnSave').onclick = saveFile;
$('#btnNew').onclick = () => {
  if (!confirm('새 프로젝트를 만들까요? 저장하지 않은 내용은 사라집니다. (불러온 에셋은 유지됩니다)')) return;
  const m = app.project.mode; app.project = newProject(); app.project.mode = m; modes.story.reset(); modes.cut.reset(); history.commit(); save(); app.refresh();
};
$('#btnOpen').onclick = () => $('#inProject').click();
$('#inProject').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const p = JSON.parse(await f.text());
    if (p.app !== 'limbus-direction-maker') throw new Error('이 앱의 프로젝트 파일이 아닙니다');
    app.project = migrate(p); modes.story.reset(); modes.cut.reset(); history.commit(); save();
    setMode(app.project.mode || 'story');
    reportMissing();
  } catch (err) { toast('열기 실패: ' + err.message, 'err'); }
};
function projectRefs() {
  const refs = new Set();
  const s = JSON.stringify(app.project);
  for (const m of s.matchAll(/"(?:asset|atlas|bg|bgm|sfx|voice|texture)":"([^"#?][^"]*)"/g)) refs.add(m[1]);
  for (const m of s.matchAll(/"sfxMore":\[([^\]]*)\]/g)) for (const x of m[1].matchAll(/"([^"]+)"/g)) refs.add(x[1]);
  return [...refs];
}
async function reportMissing() {
  const refs = projectRefs();
  await assets.ensureFor(refs);
  const miss = refs.filter(r => !assets.byPath.get(r));
  if (miss.length) toast(`Drive 에서 찾을 수 없는 파일 ${miss.length}개`, 'err', 5000);
  app.refresh();
}
$('#btnApiKey').onclick = () => {
  const cur = localStorage.getItem('ldm.apiKey') || '';
  const v = prompt('server.py 없이(GitHub Pages 등) 오디오/스토리/Spine 을 쓰려면 Google Drive API 키가 필요합니다.\n(Google Cloud Console → API 및 서비스 → 사용자 인증 정보 → API 키, Drive API 사용 설정)\n\nserver.py 로 실행 중이면 필요 없습니다.', cur);
  if (v == null) return; if (v.trim()) localStorage.setItem('ldm.apiKey', v.trim()); else localStorage.removeItem('ldm.apiKey');
  toast('저장했습니다. 새로고침 후 적용됩니다.');
};
$('#btnUndo').onclick = () => history.undo();
$('#btnRedo').onclick = () => history.redo();
$('#btnHelp').onclick = () => openModal('도움말', $('#helpTpl').content.cloneNode(true));
$('#btnExportPng').onclick = () => {
  mode().draw(app.stage, { clean: true });
  cv.toBlob(b => download((app.project.name || 'frame') + '.png', b), 'image/png');
};

// ── 영상 내보내기 (MediaRecorder, 실시간) ──
let rec = null, chunks = [];
$('#btnExportVideo').onclick = () => {
  if (app.exporting) return;
  if (!window.MediaRecorder || !cv.captureStream) { toast('이 브라우저는 영상 녹화를 지원하지 않습니다 (Chrome/Edge 권장)', 'err'); return; }
  mixer.resume(); mixer.stopAll();
  const stream = cv.captureStream(60);
  for (const tr of mixer.recordStream().getAudioTracks()) stream.addTrack(tr);
  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(m => MediaRecorder.isTypeSupported(m)) || '';
  chunks = [];
  rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 16e6 });
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    stream.getVideoTracks().forEach(t => t.stop());
    if (rec._cancel) { toast('내보내기 취소됨'); return; }
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    download((app.project.name || 'direction') + '.' + ext, new Blob(chunks, { type: mime || 'video/webm' }));
    toast('영상 저장 완료', 'ok');
  };
  app.exporting = true; $('#recBadge').hidden = false;
  rec.start(200);
  mode().startExport();
  toast(app.project.mode === 'story' ? '스토리를 자동 진행하며 녹화합니다 (Esc: 취소)' : '타임라인을 처음부터 녹화합니다 (Esc: 취소)', 'info', 4000);
  app.refresh();
};
app.finishExport = () => {
  if (!app.exporting) return;
  app.exporting = false; $('#recBadge').hidden = true;
  setTimeout(() => { if (rec && rec.state !== 'inactive') rec.stop(); mode().stop(); }, 300);
};
function cancelExport() { if (rec) rec._cancel = true; app.finishExport(); }

// ── 렌더 루프 ──
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  try { mode().tick(dt); mode().draw(app.stage, { clean: app.exporting }); } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}
assets.addEventListener('ready', () => {
  // 비동기 로드 완료(이미지/Spine/오디오 길이) → 의존 UI 갱신
  clearTimeout(app._readyT); app._readyT = setTimeout(() => { if (!app.exporting) { app.refreshInspector(); if (app.project.mode === 'cut') app.refreshBottom(); } }, 250);
});
assets.addEventListener('fonts', () => app.refreshInspectorSoon());
assets.addEventListener('change', () => { clearTimeout(app._chgT); app._chgT = setTimeout(() => { if (!app.exporting) app.refreshInspector(); }, 300); });

const firstRun = !localStorage.getItem(LS_KEY);
initLibrary(app);
setMode(app.project.mode || 'story');
history.reset();
requestAnimationFrame(frame);
assets.init().then(async () => {
  if (!assets.proxy) toast(localStorage.getItem('ldm.apiKey') ? 'server.py 없이 실행 중: Drive API 키로 파일을 받습니다' : '⚠ server.py 없이 실행 중: Drive 의 이미지만 쓸 수 있습니다. 오디오·스토리 데이터·Spine 은 "python3 server.py" 로 실행하세요.', 'err', 9000);
  await reportMissing();
  // 처음 실행: Drive 의 1장 첫 스토리를 예시로 불러오기
  if (firstRun && app.project.story.lines.length <= 1 && !app.project.story.lines[0].text) await modes.story.importChapter('1D101A', 'KR');
}).catch(e => toast('Drive 목록을 불러오지 못했습니다: ' + e.message, 'err', 8000));

if (!window.spine) toast('Spine 런타임 로드 실패 — Spine 애니메이션을 사용할 수 없습니다', 'err');
if (!localStorage.getItem('ldm.seenHelp')) { localStorage.setItem('ldm.seenHelp', '1'); setTimeout(() => $('#btnHelp').click(), 300); }
