// 왼쪽 에셋 라이브러리 패널
import { h, $, $$, toast } from './util.js';
import { assets, TYPE_LABEL } from './assets.js';
import { mixer } from './audio.js';
import { ICON, thumbFor } from './ui.js';

const PAGE = 200;

export function initLibrary(app) {
  let type = 'all', limit = PAGE;
  const list = $('#libList'), search = $('#libSearch');

  const render = () => {
    const items = assets.search(search.value, type);
    $('#libCount').textContent = assets.items.size ? `${items.length} / ${assets.items.size}` : '';
    $('#libEmpty').style.display = assets.items.size ? 'none' : '';
    list.innerHTML = '';
    for (const a of items.slice(0, limit)) {
      const th = h('div', { class: 'th' }, ICON[a.type] || '📦');
      thumbFor(a, th);
      const el = h('div', { class: 'asset', draggable: 'true', title: a.path + '\n더블클릭: 현재 모드에 추가' + (a.type === 'audio' ? ' · 클릭: 미리듣기' : '') },
        th, h('div', { class: 'nm' }, h('div', {}, a.name), h('div', { class: 'p' }, '‎' + a.path.replace(/[^/]+$/, ''))),
        h('span', { class: 'tag' }, TYPE_LABEL[a.type] || a.type));
      el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/asset-id', a.id); e.dataTransfer.effectAllowed = 'copy'; });
      el.addEventListener('click', () => {
        $$('.asset.sel', list).forEach(x => x.classList.remove('sel')); el.classList.add('sel');
        if (a.type === 'audio') mixer.previewAsset(a);
      });
      el.addEventListener('dblclick', () => app.useAsset(a));
      list.append(el);
    }
    if (items.length > limit) {
      list.append(h('button', { class: 'lib-more', style: { width: '100%' }, onclick: () => { limit += PAGE; render(); } }, `더 보기 (${items.length - limit}개 남음)`));
    }
  };

  let tmr; search.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => { limit = PAGE; render(); }, 150); });
  $$('#libTypes button').forEach(b => b.addEventListener('click', () => {
    $$('#libTypes button').forEach(x => x.classList.remove('on')); b.classList.add('on'); type = b.dataset.t; limit = PAGE; render();
  }));
  assets.addEventListener('change', render);

  const importFiles = async (files) => {
    if (!files.length) return;
    toast(`${files.length}개 파일을 불러오는 중…`);
    const added = await assets.addFiles(files);
    const by = {};
    added.forEach(a => (by[a.type] = (by[a.type] || 0) + 1));
    toast(`불러옴: ${Object.entries(by).map(([t, n]) => `${TYPE_LABEL[t] || t} ${n}`).join(', ') || '새 파일 없음'}`, 'ok', 4000);
    app.refresh();
  };
  $('#btnImportDir').onclick = () => $('#inDir').click();
  $('#btnImportFiles').onclick = () => $('#inFiles').click();
  $('#inDir').onchange = e => { importFiles(e.target.files); e.target.value = ''; };
  $('#inFiles').onchange = e => { importFiles(e.target.files); e.target.value = ''; };

  // 폴더/파일 드래그 앤 드롭 (OS 에서)
  const lib = $('#library');
  const collect = async (items) => {
    const out = [];
    const walk = async (entry, path) => {
      if (entry.isFile) { await new Promise(r => entry.file(f => { f._path = path + f.name; out.push(f); r(); }, r)); }
      else if (entry.isDirectory) {
        const rd = entry.createReader();
        let batch; do { batch = await new Promise(r => rd.readEntries(r, () => r([]))); for (const e of batch) await walk(e, path + entry.name + '/'); } while (batch.length);
      }
    };
    for (const it of items) { const en = it.webkitGetAsEntry && it.webkitGetAsEntry(); if (en) await walk(en, ''); else if (it.getAsFile) { const f = it.getAsFile(); if (f) out.push(f); } }
    return out;
  };
  const osDrop = async (e) => {
    if (!e.dataTransfer || !e.dataTransfer.types.includes('Files')) return false;
    e.preventDefault();
    const files = await collect([...e.dataTransfer.items]);
    importFiles(files);
    return true;
  };
  lib.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); lib.classList.add('drop'); } });
  lib.addEventListener('dragleave', () => lib.classList.remove('drop'));
  lib.addEventListener('drop', e => { lib.classList.remove('drop'); osDrop(e); });
  window.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
  window.addEventListener('drop', e => { if (e.dataTransfer.types.includes('Files') && !e.defaultPrevented) osDrop(e); });

  render();
  return { render };
}
