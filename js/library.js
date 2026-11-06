// 왼쪽 에셋 패널: 제공된 Google Drive 폴더 탐색기
import { h, $, toast } from './util.js';
import { assets, TYPE_LABEL } from './assets.js';
import { mixer } from './audio.js';
import { ICON } from './ui.js';

export const SHORTCUTS = [
  ['🧍 스탠딩', 'Images/Sprites/Sinners'],
  ['🖼 스토리 배경', 'Images/Story Art'],
  ['⚔ 전투 배경', 'Images/Battle Backgrounds'],
  ['🎵 BGM', 'Audio/Soundtracks'],
  ['🔔 효과음', 'Audio/Sound Effects'],
  ['🗣 보이스', 'Audio/Story'],
  ['✨ VFX', 'Images/Battle VFX'],
  ['🦴 Spine', 'Text/Prefab'],
  ['📜 스토리', 'Text/Json'],
];

const PAGE = 150;

// 재사용 가능한 Drive 탐색기. onPick(asset) / types 필터
export function driveBrowser({ start = '', types = null, onPick, onDbl, draggable = true, compact = false } = {}) {
  let path = start, limit = PAGE, q = '', searchAll = false;
  const crumbs = h('div', { class: 'crumbs' });
  const search = h('input', { type: 'search', placeholder: '이 폴더 안에서 검색 (예: gregor, bgm)' });
  const chips = h('div', { class: 'chips' }, ...SHORTCUTS.map(([l, p]) => h('button', { onclick: () => go(p) }, l)));
  const list = h('div', { class: 'blist' });
  const root = h('div', { class: 'browser' + (compact ? ' compact' : '') }, chips, crumbs, search, list);

  const fileRow = (a) => {
    const isImg = a.type === 'image';
    const th = h('div', { class: 'th' }, isImg ? h('img', { loading: 'lazy', src: assets.thumb(a, 96), alt: '', onerror: e => { e.target.replaceWith('🖼'); } }) : (ICON[a.type] || '📦'));
    const el = h('div', { class: 'asset', draggable: draggable ? 'true' : null, title: a.path },
      th, h('div', { class: 'nm' }, h('div', {}, a.name), searchAll || q ? h('div', { class: 'p' }, '‎' + a.dir) : null),
      h('span', { class: 'tag' }, TYPE_LABEL[a.type] || a.type));
    if (draggable) el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/asset-id', a.id); e.dataTransfer.effectAllowed = 'copy'; });
    el.addEventListener('click', () => {
      root.querySelectorAll('.asset.sel').forEach(x => x.classList.remove('sel')); el.classList.add('sel');
      if (a.type === 'audio' && !onPick) mixer.previewAsset(a);
      if (onPick) onPick(a);
    });
    if (onDbl) el.addEventListener('dblclick', () => onDbl(a));
    if (a.type === 'audio' && onPick) th.addEventListener('click', e => { e.stopPropagation(); mixer.previewAsset(a); });
    return el;
  };

  async function render() {
    crumbs.innerHTML = '';
    const segs = path ? path.split('/') : [];
    crumbs.append(h('a', { onclick: () => go('') }, '📁 Drive'));
    segs.forEach((s, i) => { crumbs.append(' / ', h('a', { onclick: () => go(segs.slice(0, i + 1).join('/')) }, s)); });
    list.innerHTML = '';
    list.append(h('div', { class: 'muted small', style: { padding: '8px' } }, '목록 불러오는 중…'));
    let dirs = [], files = [];
    if (q) {
      if (searchAll) await assets.ensureAll(); else if (path) await assets.browse(path);
      files = assets.search(q, { under: searchAll ? '' : path || '' });
    } else ({ dirs, files } = await assets.browse(path));
    if (types) files = files.filter(a => types.includes(a.type));
    list.innerHTML = '';
    if (path && !q) list.append(h('div', { class: 'dir up', onclick: () => go(segs.slice(0, -1).join('/')) }, '⬑ 상위 폴더'));
    for (const d of dirs) list.append(h('div', { class: 'dir', onclick: () => go(d.path), title: d.path }, '📁 ', d.name, d.count ? h('span', { class: 'muted small' }, `  ${d.count.toLocaleString()}`) : null));
    for (const a of files.slice(0, limit)) list.append(fileRow(a));
    if (files.length > limit) list.append(h('button', { class: 'lib-more', onclick: () => { limit += PAGE; render(); } }, `더 보기 (${(files.length - limit).toLocaleString()}개 남음)`));
    if (q && !searchAll) list.append(h('button', { class: 'lib-more', onclick: () => { searchAll = true; toast('Drive 전체 목록을 불러와 검색합니다'); render(); } }, '🔎 Drive 전체에서 검색'));
    if (!dirs.length && !files.length) list.append(h('div', { class: 'muted', style: { padding: '10px' } }, q ? '검색 결과가 없습니다.' : '비어 있음'));
  }
  function go(p) { path = p; limit = PAGE; q = ''; search.value = ''; searchAll = false; render(); }
  let tmr; search.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => { q = search.value.trim(); limit = PAGE; render(); }, 250); });
  render();
  return { el: root, go, render };
}

export function initLibrary(app) {
  const b = driveBrowser({ onDbl: a => app.useAsset(a) });
  $('#libBody').append(b.el);
  const st = $('#dlState');
  assets.addEventListener('loading', () => { st.textContent = assets.loadingCount ? `⬇ Drive에서 받는 중 ${assets.loadingCount + assets.queue.length}` : ''; });
  return b;
}
