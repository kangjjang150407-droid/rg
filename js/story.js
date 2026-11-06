// 📖 스토리 메이커 모드
import { h, toast, clamp, W, H, deepClone, uid } from './util.js';
import { assets } from './assets.js';
import { mixer } from './audio.js';
import { spineMgr } from './spine.js';
import { VFX_PRESETS } from './vfx.js';
import { newLine, newChar, importGameStory, CAST, castFor, rememberCast } from './project.js';
import { sheetNow, faceThumb, reanalyze } from './standing.js';
import { sec, right, row, num, text, area, color, check, select, btn, assetField, pickAsset, openModal, closeModal } from './ui.js';

const ENTER = { fade: '페이드', slideL: '왼쪽에서', slideR: '오른쪽에서', up: '아래에서', none: '없음' };
const ANIM = { none: '없음', jump: '깜짝 (점프)', shake: '떨림', nod: '끄덕', fadeOut: '퇴장 (페이드아웃)' };
const BRIGHT = { auto: '자동 (화자 강조)', normal: '항상 밝게', dark: '어둡게', silhouette: '실루엣' };

export function createStory(app) {
  const st = { idx: 0, tau: 0, playing: false, auto: false, selChar: null, drag: null, voiceDur: 0 };
  const S = () => app.project.story;
  const lines = () => S().lines;
  const cur = () => lines()[st.idx];

  function selectLine(i, { replay = true } = {}) {
    st.idx = clamp(i, 0, lines().length - 1);
    if (replay) st.tau = 0;
    if (st.selChar && !cur().chars.find(c => c.id === st.selChar)) st.selChar = null;
    app.refresh();
  }

  const PREFER = {
    bg: ['Images/Story Art/', 'Images/UI/Chapter Backgrounds/', 'Images/Battle Backgrounds/'], cg: ['Images/Story Art/'],
    bgm: ['Audio/Soundtracks/'], sfx: ['Audio/Sound Effects/'], voice: ['Audio/Story/'], char: ['Images/Sprites/'],
  };
  function resolveRef(name, kind) {
    if (kind === 'char') return castFor(name);
    const type = ['bg', 'cg'].includes(kind) ? 'image' : 'audio';
    const a = assets._find(name, type, PREFER[kind]);
    return a ? a.path : '';
  }


  // 오디오: 대사 진입 시
  async function enterAudio(i, jump) {
    const L = lines()[i]; if (!L) return;
    let bgm = L.bgm;
    if (jump && !bgm) for (let k = i; k >= 0; k--) if (lines()[k].bgm) { bgm = lines()[k].bgm; break; }
    if (bgm === '#stop') mixer.setBgm(null);
    else if (bgm && !bgm.startsWith('?')) mixer.setBgm(assets.find(bgm, 'audio'));
    if (L.sfx && !L.sfx.startsWith('?')) mixer.sfx(assets.find(L.sfx, 'audio'));
    for (const x of L.sfxMore || []) mixer.sfx(assets.find(x, 'audio'));
    st.voiceDur = 0;
    if (L.voice && !L.voice.startsWith('?')) {
      const a = assets.find(L.voice, 'audio');
      if (a) { mixer.voiceLine(a); assets.audioBuffer(a).then(b => (st.voiceDur = b.duration)).catch(() => {}); }
    } else mixer.voiceLine(null);
  }

  function play(fromStart = false) {
    mixer.resume();
    if (fromStart) st.idx = 0;
    st.playing = true; st.tau = 0; st.selChar = null;
    enterAudio(st.idx, true);
    app.refresh();
  }
  function stop() { st.playing = false; mixer.stopAll(); app.refresh(); }
  function advance() {
    const info = st.lastInfo || {};
    if (!info.done) { st.tau = Math.max(st.tau, (info.textTime || 0) + 0.01); return; }
    if (st.idx >= lines().length - 1) { if (st.playing && !app.exporting) stop(); else if (app.exporting) app.finishExport(); return; }
    st.idx++; st.tau = 0;
    if (st.playing) enterAudio(st.idx);
    app.refreshBottom(); app.refreshInspector();
  }

  function tick(dt) {
    st.tau += dt;
    if (st.playing && (st.auto || app.exporting)) {
      const info = st.lastInfo || {};
      const L = cur();
      const need = Math.max((info.textTime || 0) + S().settings.autoWait, st.voiceDur + 0.4) + (L.wait || 0);
      if (info.done && st.tau >= need) {
        if (st.idx >= lines().length - 1) { if (app.exporting) app.finishExport(); else stop(); }
        else advance();
      }
    }
  }

  function draw(stage, opts = {}) {
    st.lastInfo = stage.renderStory(app.project, st.idx, st.tau, { selected: st.playing ? null : st.selChar, clean: opts.clean || st.playing });
  }

  // ── 스테이지 마우스 ──
  function down(p, e) {
    if (st.playing) { advance(); return; }
    const hit = app.stage.hitTest(p.x, p.y);
    if (hit && hit.kind === 'char') {
      st.selChar = hit.id; const c = cur().chars.find(c => c.id === hit.id);
      st.drag = { c, x0: p.x, y0: p.y, cx: c.x, cy: c.y || 0 };
      st.tau = 99; // 이동 중에는 완성 상태로 표시
      app.refreshInspector();
    } else { st.selChar = null; app.refreshInspector(); }
    void e;
  }
  function move(p) {
    if (!st.drag) return;
    const d = st.drag;
    d.c.x = clamp(d.cx + (p.x - d.x0) / W, -0.2, 1.2);
    d.c.y = Math.round(d.cy + (p.y - d.y0));
    d.moved = true;
  }
  function up() { if (st.drag && st.drag.moved) app.commit(); st.drag = null; }

  // 에셋 드롭/더블클릭
  function useAsset(a, p, shift) {
    const L = cur();
    if (a.type === 'image' || a.type === 'spine') {
      if (shift || (a.type === 'image' && /background|bg|배경|chapter|story art/i.test(a.path) && !p)) { L.bg = a.path; toast('배경으로 지정'); }
      else {
        const c = newChar(a.path, castName(a));
        if (p) c.x = clamp(p.x / W, 0, 1); else c.x = [0.5, 0.25, 0.75, 0.12, 0.88][L.chars.length % 5];
        L.chars.push(c); st.selChar = c.id; toast('스탠딩 캐릭터 추가 (Shift+드롭: 배경)');
      }
    } else if (a.type === 'audio') {
      if (/bgm|music|theme|ost/i.test(a.path)) { L.bgm = a.path; toast('BGM 지정'); }
      else if (/voice|vo_|_vo|\d{3}[a-z]-\d/i.test(a.path)) { L.voice = a.path; toast('보이스 지정'); }
      else { L.sfx = a.path; toast('효과음 지정'); }
    } else if (a.type === 'story') { const m = /(?:^|_)([0-9A-Z]+[A-Z])\.json$/i.exec(a.name.replace(/^(KR|EN|JP)_/i, '')); importChapter(a.name.replace(/^(KR|EN|JP)_/i, '').replace(/\.json$/i, ''), (/^(KR|EN|JP)_/i.exec(a.name) || [, 'KR'])[1].toUpperCase()); void m; return; }
    else if (a.type === 'font') { assets.loadFont(a).then(f => { S().settings.font = f; app.commit(); }); toast('대화창 폰트 지정'); }
    else { toast('스토리 모드에서 사용할 수 없는 형식입니다', 'err'); return; }
    st.tau = 0; app.commit();
  }
  function castName(a) { const hit = Object.entries(CAST).find(([, p]) => p === a.path); return hit ? hit[0] : guessName(a); }
  function guessName(a) { return a.name.replace(/\.[^.]+$/, '').replace(/[_\-\s]*(\d+|portrait|standing|announcer)$/i, '').slice(0, 20); }

  async function importChapter(id, lang = 'KR') {
    try {
      toast(`${id} 불러오는 중… (Drive)`);
      await assets.ensureChunks(['Text/Json']);
      const tA = assets.byPath.get(`Text/Json/${lang}/${lang}_${id}.json`) || assets.byPath.get(`Text/Json/KR/KR_${id}.json`);
      const mA = assets.byPath.get(`Text/Json/${id}.json`);
      if (!tA) { toast(`대사 파일(${lang}_${id}.json)이 Drive 에 없습니다`, 'err'); return; }
      const [textJ, metaJ] = await Promise.all([assets.json(tA), mA ? assets.json(mA) : null]);
      await assets.ensureChunks(['Images/Story Art', 'Images/UI', 'Images/Battle Backgrounds', 'Audio/Soundtracks', 'Audio/Sound Effects', 'Audio/Story', 'Images/Sprites']);
      const newLines = importGameStory(textJ, metaJ, resolveRef);
      if (!newLines.length) { toast('대사가 없습니다', 'err'); return; }
      const empty = lines().length <= 1 && !lines()[0].text;
      const replace = empty || confirm(`현재 스토리(${lines().length}줄)를 ${id} 로 바꿀까요?\n[확인] 바꾸기 · [취소] 현재 대사 뒤에 이어 붙이기`);
      if (replace) S().lines = newLines; else S().lines.splice(st.idx + 1, 0, ...newLines);
      if (replace) app.project.name = id;
      st.idx = replace ? 0 : st.idx + 1; st.tau = 0;
      app.commit();
      const unknown = [...new Set(newLines.flatMap(l => l.chars.filter(c => !c.asset).map(c => c.name)))];
      toast(`${id} (${lang}) ${newLines.length}줄 불러옴` + (unknown.length ? ` · 스탠딩 미지정: ${unknown.slice(0, 6).join(', ')}${unknown.length > 6 ? ' …' : ''} → 아래 "캐릭터 매핑"에서 지정` : ''), 'ok', 7000);
    } catch (e) { console.error(e); toast('스토리 불러오기 실패: ' + e.message, 'err'); }
  }

  async function chapterPicker() {
    await assets.ensureChunks(['Text/Json']);
    let lang = 'KR';
    const q = h('input', { type: 'search', placeholder: '스토리 ID 검색 (예: 1D101A, S603)', style: { flex: 1 } });
    const langSel = select(lang, { KR: '한국어', EN: 'English', JP: '日本語' }, v => { lang = v; render(); });
    const list = h('div', { class: 'storylist', style: { maxHeight: '60vh', overflow: 'auto', marginTop: '8px' } });
    const render = () => {
      const ids = assets.list.filter(a => a.dir === `Text/Json/${lang}` && a.ext === 'json').map(a => a.name.replace(/^[A-Z]{2}_/, '').replace(/\.json$/i, ''));
      const f = ids.filter(id => id.toLowerCase().includes(q.value.trim().toLowerCase()));
      f.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      list.innerHTML = '';
      for (const id of f.slice(0, 400)) {
        const hasMeta = !!assets.byPath.get(`Text/Json/${id}.json`);
        const it = h('div', { class: 'it', onclick: () => { closeModal(); importChapter(id, lang); } }, h('b', { style: { minWidth: '110px' } }, id), h('span', { class: 'muted small' }, hasMeta ? '대사 + 연출 데이터' : '대사만'), h('span', { class: 'muted small prev' }));
        list.append(it);
      }
      if (f.length > 400) list.append(h('div', { class: 'muted' }, `… ${f.length - 400}개 더 (검색으로 좁혀주세요)`));
      // 첫 줄 미리보기 (보이는 것만 조금씩)
      const items = [...list.querySelectorAll('.it')].slice(0, 30);
      items.forEach(async (it) => {
        const id = it.firstChild.textContent; const a = assets.byPath.get(`Text/Json/${lang}/${lang}_${id}.json`); if (!a) return;
        try { const j = await assets.json(a); const d = (j.dataList || []).find(x => x.content); if (d) it.querySelector('.prev').textContent = (d.model ? d.model + ': ' : '') + d.content.slice(0, 50); } catch {}
      });
    };
    let tm; q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(render, 200); });
    openModal('📜 게임 스토리 불러오기 (Drive: Text/Json)', h('div', {}, h('div', { class: 'btns', style: { alignItems: 'center' } }, q, langSel), h('div', { class: 'hint' }, 'ID 형식 예: 1D101A = 1장 스토리. 선택하면 대사·캐릭터 배치·표정·배경·BGM·효과음·보이스를 Drive 에서 찾아 연결합니다.'), list));
    render(); q.focus();
  }

  // 스탠딩 선택 (수감자 등 바로가기 + Drive 탐색)
  function castPicker() {
    return new Promise(resolve => {
      const grid = h('div', { class: 'cast-grid' });
      (async () => {
        await assets.ensureChunks(['Images/Sprites']);
        for (const [name, path] of Object.entries(CAST)) {
          const a = assets.byPath.get(path); if (!a) continue;
          grid.append(h('div', { class: 'it', onclick: () => { closeModal(); resolve({ a, name }); } }, h('img', { src: assets.thumb(a, 220), loading: 'lazy' }), h('div', {}, name)));
        }
      })();
      openModal('스탠딩 캐릭터 선택', h('div', {}, grid, h('div', { style: { marginTop: '10px' } }, btn('📁 Drive 에서 다른 이미지 찾기…', async () => {
        const a = await pickAsset(['image', 'spine'], '스탠딩 이미지 선택', 'Images/Sprites'); if (a) resolve({ a, name: castName(a) }); else resolve(null);
      }))));
    });
  }

  // ── 하단: 대사 목록 ──
  function renderBottom(el) {
    const tools = h('div', { class: 'lines-tools' },
      btn('+ 대사', () => { const L = newLine(cur()); lines().splice(st.idx + 1, 0, L); selectLine(st.idx + 1); app.commit(); }),
      btn('복제', () => dup()),
      btn('삭제', () => del(), 'danger'),
      btn('▲', () => moveLine(-1), '', '위로'), btn('▼', () => moveLine(1), '', '아래로'),
      h('span', { class: 'sep' }),
      btn('📜 게임 스토리 불러오기', chapterPicker, 'accent'),
      h('span', { class: 'muted small', style: { marginLeft: 'auto' } }, `${lines().length}줄`));
    const list = h('div', { class: 'lines' });
    lines().forEach((L, i) => {
      const ic = [];
      if (L.bg) ic.push('🖼'); if (L.bgm) ic.push(L.bgm === '#stop' ? '🔇' : '🎵'); if (L.sfx) ic.push('🔔'); if (L.voice) ic.push('🗣'); if (L.fx.vfx?.length || L.fx.shake || L.fx.flash) ic.push('✨');
      const r = h('div', { class: 'line' + (i === st.idx ? ' sel' : ''), draggable: 'true', onclick: () => { if (st.playing) { st.idx = i; st.tau = 0; enterAudio(i, true); app.refresh(); } else selectLine(i); } },
        h('span', { class: 'n' }, String(i + 1).padStart(3, '0')),
        h('span', { class: 'sp' }, L.speaker || (L.place ? '📍' + L.place : '(나레이션)')),
        h('span', { class: 'tx' }, L.text || h('span', { class: 'muted' }, '(빈 대사)')),
        h('span', { class: 'ic' }, ...ic, L.chars.length ? `👤${L.chars.length}` : ''));
      r.addEventListener('dragstart', e => e.dataTransfer.setData('text/line', String(i)));
      r.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/line')) { e.preventDefault(); r.classList.add('dragover'); } });
      r.addEventListener('dragleave', () => r.classList.remove('dragover'));
      r.addEventListener('drop', e => {
        r.classList.remove('dragover'); const from = +e.dataTransfer.getData('text/line'); if (isNaN(from) || from === i) return;
        const [m] = lines().splice(from, 1); lines().splice(from < i ? i - 1 : i, 0, m); st.idx = lines().indexOf(m); app.commit();
      });
      list.append(r);
    });
    el.append(h('div', { class: 'lines-wrap' }, tools, list));
    requestAnimationFrame(() => { const s = list.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' }); });
  }
  function dup() { const c = deepClone(cur()); c.id = uid('l'); c.chars.forEach(x => (x.id = uid('c'))); lines().splice(st.idx + 1, 0, c); selectLine(st.idx + 1); app.commit(); }
  function del() { if (lines().length <= 1) { lines()[0] = newLine(); } else lines().splice(st.idx, 1); selectLine(Math.min(st.idx, lines().length - 1)); app.commit(); }
  function moveLine(d) { const j = st.idx + d; if (j < 0 || j >= lines().length) return; const L = lines(); [L[st.idx], L[j]] = [L[j], L[st.idx]]; st.idx = j; app.commit(); }

  // ── 전송 바 ──
  function renderTransport(el) {
    el.append(
      btn('⏮', () => { st.idx = 0; st.tau = 0; if (st.playing) enterAudio(0, true); app.refresh(); }, '', '처음으로'),
      btn('◀', () => { selectLine(st.idx - 1); if (st.playing) enterAudio(st.idx, true); }, '', '이전 대사'),
      st.playing ? btn('■ 정지', stop, 'on') : btn('▶ 재생', () => play(false), 'accent', '선택한 대사부터 재생 (Space)'),
      btn('▶ 처음부터', () => play(true)),
      btn('▶', () => { st.playing ? advance() : selectLine(st.idx + 1); }, '', '다음 대사'),
      btn('↺ 이 줄 다시보기', () => { st.tau = 0; enterAudio(st.idx, true); }),
      h('span', { class: 'time' }, `대사 ${st.idx + 1} / ${lines().length}`),
      check(st.auto, v => { st.auto = v; }, '자동 진행'),
      h('span', { class: 'muted small' }, st.playing ? '화면 클릭 / Space: 다음' : '캐릭터를 끌어 위치 조정'));
  }

  // 표정 선택 그리드 (스탠딩 시트의 표정 타일)
  function faceGrid(c) {
    const a = c.asset ? assets.find(c.asset) : null;
    if (!a || a.type !== 'image') return null;
    const S = sheetNow(a);
    const wrap = h('div', {});
    if (!S || !a._imgReady) { wrap.append(h('div', { class: 'hint' }, '스탠딩 분석 중… (Drive 에서 받는 중)')); return wrap; }
    const set = S && S.faces.length ? app.project.story.settings : null;
    const cur = c.face != null && c.face !== '' ? +c.face : (set && set.faceMap?.[c.name]?.[c.feeling] != null ? +set.faceMap[c.name][c.feeling] : -1);
    if (!S.faces.length) { wrap.append(h('div', { class: 'hint' }, '이 이미지에는 표정 타일이 없습니다 (몸만 표시).')); return wrap; }
    const grid = h('div', { class: 'faces' });
    const pick = (i) => {
      c.face = i;
      if (c.feeling) { // 같은 감정 이름은 같은 표정으로 기억
        set.faceMap = set.faceMap || {}; (set.faceMap[c.name] = set.faceMap[c.name] || {})[c.feeling] = i;
        for (const x of lines()) for (const o of x.chars) if (o.name === c.name && o.feeling === c.feeling) o.face = null;
        c.face = null;
      }
      st.tau = 99; app.commit();
    };
    grid.append(h('div', { class: 'f' + (cur === -1 ? ' on' : ''), title: '원본 얼굴', style: { backgroundImage: `url(${faceThumb(a, -1)})` }, onclick: () => pick(-1) }, '기본'));
    S.faces.forEach((f, i) => grid.append(h('div', { class: 'f' + (cur === i ? ' on' : ''), title: '표정 ' + (i + 1), style: { backgroundImage: `url(${faceThumb(a, i)})` }, onclick: () => pick(i) }, String(i + 1))));
    wrap.append(h('div', { class: 'small muted' }, `표정${c.feeling ? ` — 게임 감정값: "${c.feeling}" (선택하면 같은 감정에 모두 적용)` : ''}`), grid,
      S.anchor ? null : h('div', { class: 'hint' }, '얼굴 위치를 찾지 못했습니다.'),
      h('div', { class: 'btns' }, btn('↻ 다시 분석', () => { reanalyze(a); app.refreshInspector(); })));
    return wrap;
  }

  // ── 인스펙터 ──
  function renderInspector(el) {
    const L = cur(); if (!L) return;
    const set = S().settings;
    const ch = (fn, commit = true) => (v, done) => { fn(v); if (done && commit) app.commit(); else app.softChange(); };
    const names = [...new Set(lines().flatMap(x => [x.speaker, ...x.chars.map(c => c.name)]).filter(Boolean))];
    const dl = h('datalist', { id: 'spkList' }, ...names.map(n => h('option', { value: n })));
    const spk = text(L.speaker, ch(v => (L.speaker = v)), '비우면 나레이션'); spk.setAttribute('list', 'spkList');

    el.append(sec(`대사 #${st.idx + 1}`,
      dl,
      row('화자', spk),
      row('직함', text(L.title, ch(v => (L.title = v)), '예: 8급 해결사')),
      h('div', { style: { margin: '6px 0' } }, area(L.text, ch(v => { L.text = v; st.tau = 99; }), 4, '대사 내용')),
      row('장소 표시', text(L.place, ch(v => (L.place = v)), '처음 바뀔 때 좌상단 표시')),
      row('추가 대기(초)', num(L.wait || 0, ch(v => (L.wait = v)), { step: 0.1, min: 0 }))));

    el.append(sec('배경 · 사운드',
      row('배경', assetField(L.bg === '#none' ? '' : L.bg, ['image'], (p) => { L.bg = p; app.commit(); })),
      row('', check(L.bg === '#none', v => { L.bg = v ? '#none' : ''; app.commit(); }, '검은 화면'), h('span', { class: 'hint' }, '비우면 이전 배경 유지')),
      row('BGM', assetField(L.bgm === '#stop' ? '' : L.bgm, ['audio'], p => { L.bgm = p; app.commit(); })),
      row('', check(L.bgm === '#stop', v => { L.bgm = v ? '#stop' : ''; app.commit(); }, 'BGM 정지'), h('span', { class: 'hint' }, '비우면 계속 재생')),
      row('효과음', assetField(L.sfx, ['audio'], p => { L.sfx = p; app.commit(); })),
      row('보이스', assetField(L.voice, ['audio'], p => { L.voice = p; app.commit(); }))));

    // 캐릭터
    const charSec = sec('스탠딩 캐릭터', right(btn('+ 추가', async () => {
      const r = await castPicker(); if (!r) return; const a = r.a;
      const c = newChar(a.path, r.name); c.x = [0.5, 0.25, 0.75, 0.12, 0.88][L.chars.length % 5]; L.chars.push(c); st.selChar = c.id; app.commit();
    })));
    if (!L.chars.length) charSec.append(h('div', { class: 'hint' }, '이미지를 화면으로 끌어다 놓거나 + 추가를 누르세요. 다음 대사를 추가하면 캐릭터 배치가 복사됩니다.'));
    L.chars.forEach((c, i) => {
      const isSel = c.id === st.selChar;
      const a = c.asset ? assets.find(c.asset) : null;
      const head = h('div', { class: 'btns', style: { alignItems: 'center', marginTop: i ? '10px' : 0 } },
        btn(isSel ? '▼' : '▶', () => { st.selChar = isSel ? null : c.id; app.refreshInspector(); }),
        h('b', { style: { flex: 1, color: isSel ? 'var(--sel)' : '' } }, c.name || a?.name || '(이름 없음)'),
        btn('◀', () => { if (i > 0) { [L.chars[i - 1], L.chars[i]] = [L.chars[i], L.chars[i - 1]]; app.commit(); } }, '', '뒤로 (레이어)'),
        btn('▶', () => { if (i < L.chars.length - 1) { [L.chars[i + 1], L.chars[i]] = [L.chars[i], L.chars[i + 1]]; app.commit(); } }, '', '앞으로 (레이어)'),
        btn('✕', () => { L.chars.splice(i, 1); app.commit(); }, 'danger', '이 대사에서 제거'));
      charSec.append(head);
      if (!isSel) return;
      charSec.append(
        row('이름', text(c.name, ch(v => (c.name = v)), '화자 이름과 같으면 강조')),
        row('이미지', assetField(c.asset, ['image', 'spine'], p => { c.asset = p; c.face = null; app.commit(); })),
        faceGrid(c),
        row('위치 X', h('input', { type: 'range', min: -0.1, max: 1.1, step: 0.005, value: c.x, oninput: e => { c.x = +e.target.value; st.tau = 99; }, onchange: () => app.commit() })),
        row('Y 오프셋', num(c.y || 0, ch(v => (c.y = v)), { step: 5 })),
        row('크기', num(c.scale || 1, ch(v => (c.scale = v)), { step: 0.05, min: 0.05 })),
        row('', check(c.flip, v => { c.flip = v; app.commit(); }, '좌우 반전')),
        row('등장', select(c.enter, ENTER, v => { c.enter = v; st.tau = 0; app.commit(); })),
        row('동작', select(c.anim, ANIM, v => { c.anim = v; st.tau = 0; app.commit(); })),
        row('밝기', select(c.bright || 'auto', BRIGHT, v => { c.bright = v; app.commit(); })),
      );
      if (a && a.type === 'spine') {
        const entry = spineMgr.now(a, c.atlas ? assets.find(c.atlas) : null);
        charSec.append(row('아틀라스', assetField(c.atlas, ['atlas'], p => { c.atlas = p; app.commit(); })));
        if (entry && entry.animations) charSec.append(row('애니메이션', select(c.spineAnim, [['', '(첫 번째)'], ...entry.animations.map(x => [x.name, `${x.name} (${x.duration.toFixed(2)}s)`])], v => { c.spineAnim = v; app.commit(); })));
        else if (entry && entry.error) charSec.append(h('div', { class: 'hint', style: { color: '#ff9b8f' } }, entry.error.message));
      }
      charSec.append(btn('다음 대사들에도 적용', () => {
        for (let k = st.idx + 1; k < lines().length; k++) { const o = lines()[k].chars.find(x => x.name === c.name && x.asset === c.asset); if (o) Object.assign(o, { x: c.x, y: c.y, scale: c.scale, flip: c.flip, bright: c.bright }); }
        toast('같은 캐릭터의 이후 대사에 위치/크기를 적용했습니다'); app.commit();
      }));
    });
    el.append(charSec);

    // 연출 효과
    const fx = L.fx;
    const fxSec = sec('연출 효과',
      row('화면 흔들림', num(fx.shake || 0, ch(v => { fx.shake = v; st.tau = 0; }), { step: 2, min: 0 })),
      row('플래시', check(!!fx.flash, v => { fx.flash = v ? '#ffffff' : ''; st.tau = 0; app.commit(); }), fx.flash ? color(fx.flash, ch(v => (fx.flash = v))) : null),
      row('', check(fx.fadeIn, v => { fx.fadeIn = v; st.tau = 0; app.commit(); }, '검은 화면에서 페이드 인')));
    fxSec.append(h('div', { class: 'btns', style: { margin: '6px 0' } },
      h('b', { class: 'small muted', style: { alignSelf: 'center' } }, 'VFX'),
      select('', [['', '+ VFX 추가…'], ...Object.entries(VFX_PRESETS).map(([k, v]) => [k, v.label])], v => {
        if (!v) return; fx.vfx = fx.vfx || []; fx.vfx.push({ id: uid('v'), preset: v, x: W / 2, y: H / 2, delay: 0, params: {}, seed: Math.floor(Math.random() * 1e6) }); st.tau = 0; app.commit();
      })));
    (fx.vfx || []).forEach((v, i) => {
      const P = VFX_PRESETS[v.preset];
      fxSec.append(h('div', { style: { borderLeft: '2px solid #a04a4a', paddingLeft: '6px', margin: '6px 0' } },
        h('div', { class: 'btns', style: { alignItems: 'center' } }, h('b', { style: { flex: 1 } }, P ? P.label : v.preset),
          btn('▶', () => { st.tau = 0; }, '', '미리보기'), btn('✕', () => { fx.vfx.splice(i, 1); app.commit(); }, 'danger')),
        P && !P.screen ? row('위치', num(v.x, ch(x => (v.x = x))), num(v.y, ch(y => (v.y = y)))) : null,
        row('지연(초)', num(v.delay || 0, ch(x => (v.delay = x)), { step: 0.05, min: 0 })),
        P && P.loop ? row('지속(초)', num(v.dur || P.duration, ch(x => (v.dur = x)), { step: 0.1, min: 0.1 })) : null,
        app.vfxParamsUI(v.preset, v.params, () => { st.tau = 0; })));
    });
    el.append(fxSec);

    // 전역 설정
    const fonts = assets.fonts();
    const cast = h('div', { class: 'cast' });
    const castNames = [...new Set(lines().flatMap(x => x.chars.map(c => c.name)).filter(Boolean))];
    for (const n of castNames) {
      const curAsset = (lines().flatMap(x => x.chars).find(c => c.name === n && c.asset) || {}).asset || '';
      cast.append(h('span', { class: 'small' }, n), assetField(curAsset, ['image', 'spine'], p => {
        let k = 0; for (const x of lines()) for (const c of x.chars) if (c.name === n) { c.asset = p; c.face = null; k++; }
        rememberCast(n, p);
        toast(`"${n}" ${k}곳에 스탠딩 지정 (다음에도 기억합니다)`); app.commit();
      }));
    }
    el.append(sec('스토리 전체 설정',
      row('글자 속도', num(set.cps, ch(v => (set.cps = v)), { step: 1, min: 1 }), h('span', { class: 'muted small' }, '자/초')),
      row('자동 대기', num(set.autoWait, ch(v => (set.autoWait = v)), { step: 0.1, min: 0 }), h('span', { class: 'muted small' }, '초')),
      row('이름 색', color(set.nameColor, ch(v => (set.nameColor = v)))),
      row('폰트', select(set.font, [['', '기본'], ...fonts.map(f => [f.family, f.name])], v => { set.font = v; app.commit(); })),
      row('글자 크기', num(set.fontSize, ch(v => (set.fontSize = v)), { step: 1, min: 12 })),
      row('대화창 농도', num(set.boxOpacity, ch(v => (set.boxOpacity = v)), { step: 0.05, min: 0, max: 1 })),
      row('얼굴 크기', num(set.headSize ?? 300, ch(v => (set.headSize = v)), { step: 10, min: 50 }), h('span', { class: 'muted small' }, 'px (스탠딩 확대)')),
      row('머리 높이', num(set.headTop ?? 70, ch(v => (set.headTop = v)), { step: 5 }), h('span', { class: 'muted small' }, 'px (화면 위에서)')),
      row('Spine 높이', num(set.charHeight, ch(v => (set.charHeight = v)), { step: 10, min: 100 })),
      castNames.length ? h('div', {}, h('div', { class: 'hint', style: { margin: '8px 0 4px' } }, '캐릭터 매핑 — 이름별로 스탠딩 이미지를 한 번에 지정 (게임 스토리 불러온 뒤 사용)'), cast) : null));
  }

  function keydown(e) {
    if (e.code === 'Space') { e.preventDefault(); st.playing ? advance() : play(false); return true; }
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { selectLine(st.idx + 1); return true; }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { selectLine(st.idx - 1); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && st.selChar) { const L = cur(); L.chars = L.chars.filter(c => c.id !== st.selChar); st.selChar = null; app.commit(); return true; }
    if (e.key === 'd' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); dup(); return true; }
    if (e.key === 'Escape' && st.playing) { stop(); return true; }
    return false;
  }

  return {
    st, draw, tick, down, move, up, useAsset, renderBottom, renderTransport, renderInspector, keydown, play, stop, importChapter,
    reset() { st.idx = 0; st.tau = 0; st.selChar = null; },
    startExport() { st.idx = 0; st.tau = 0; st.playing = true; st.selChar = null; enterAudio(0, true); },
    get playing() { return st.playing; },
  };
}
