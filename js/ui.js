// 인스펙터 공용 UI 위젯
import { h, $ } from './util.js';
import { assets, TYPE_LABEL } from './assets.js';

export const ICON = { image: '🖼', audio: '🔊', video: '🎞', font: '🔤', spine: '🦴', atlas: '🗺', story: '📜', particle: '✨', text: '📄', other: '📦' };

export function sec(title, ...children) {
  let right = null;
  if (children[0] && children[0].__right) right = children.shift();
  return h('div', { class: 'sec' }, h('h4', {}, title, right ? h('span', { class: 'r' }, ...right.items) : null), ...children);
}
export const right = (...items) => ({ __right: true, items });

export function row(label, ...ctl) { return h('div', { class: 'row' }, h('label', {}, label), h('div', { class: 'ctl' }, ...ctl)); }

export function num(value, onInput, { step = 1, min, max } = {}) {
  const i = h('input', { type: 'number', step, value: +(+value).toFixed(4) });
  if (min != null) i.min = min; if (max != null) i.max = max;
  i.addEventListener('input', () => { const v = parseFloat(i.value); if (!isNaN(v)) onInput(v, false); });
  i.addEventListener('change', () => { const v = parseFloat(i.value); if (!isNaN(v)) onInput(v, true); });
  // 라벨 드래그로 값 조절
  return i;
}
export function text(value, onInput, ph = '') {
  const i = h('input', { type: 'text', value: value ?? '', placeholder: ph });
  i.addEventListener('input', () => onInput(i.value, false));
  i.addEventListener('change', () => onInput(i.value, true));
  return i;
}
export function area(value, onInput, rows = 3, ph = '') {
  const i = h('textarea', { rows, placeholder: ph }); i.value = value ?? '';
  i.addEventListener('input', () => onInput(i.value, false));
  i.addEventListener('change', () => onInput(i.value, true));
  return i;
}
export function color(value, onInput) {
  const i = h('input', { type: 'color', value: value || '#ffffff' });
  i.addEventListener('input', () => onInput(i.value, false));
  i.addEventListener('change', () => onInput(i.value, true));
  return i;
}
export function check(value, onInput, label = '') {
  const i = h('input', { type: 'checkbox' }); i.checked = !!value;
  i.addEventListener('change', () => onInput(i.checked, true));
  return label ? h('label', { style: { display: 'flex', gap: '4px', alignItems: 'center' } }, i, label) : i;
}
export function select(value, options, onInput) {
  const s = h('select');
  for (const [v, l] of Array.isArray(options) ? options.map(o => (Array.isArray(o) ? o : [o, o])) : Object.entries(options)) {
    const o = h('option', { value: v }, l); if (String(v) === String(value)) o.selected = true; s.append(o);
  }
  s.addEventListener('change', () => onInput(s.value, true));
  return s;
}
export function btn(label, onClick, cls = '', title = '') { return h('button', { class: cls, title, onclick: onClick }, label); }

// 에셋 선택 필드: 드래그&드롭 / 선택창 / 비우기
export function assetField(ref, types, onPick, { allowNone = true } = {}) {
  const a = ref && !String(ref).startsWith('?') ? assets.find(ref) : null;
  const missing = ref && !a;
  const shown = a ? a.name : ref ? String(ref).replace(/^\?/, '') + (missing ? ' (없음)' : '') : '— 없음 —';
  const v = h('div', { class: 'v' + (missing ? ' miss' : ''), title: a ? a.path : (ref || '') }, a ? (ICON[a.type] || '') + ' ' + shown : shown);
  const wrap = h('div', { class: 'assetpick' }, v,
    btn('…', async () => { const r = await pickAsset(types); if (r) onPick(r.path, r); }, '', '목록에서 선택'),
    allowNone && ref ? btn('✕', () => onPick('', null), '', '비우기') : null);
  wrap.addEventListener('dragover', e => { e.preventDefault(); wrap.classList.add('drop'); });
  wrap.addEventListener('dragleave', () => wrap.classList.remove('drop'));
  wrap.addEventListener('drop', e => {
    e.preventDefault(); e.stopPropagation(); wrap.classList.remove('drop');
    const id = e.dataTransfer.getData('text/asset-id'); const x = assets.get(id);
    if (x) { if (types && !types.includes(x.type)) { import('./util.js').then(u => u.toast(`이 칸에는 ${types.map(t => TYPE_LABEL[t]).join('/')} 만 넣을 수 있습니다`, 'err')); return; } onPick(x.path, x); }
  });
  return wrap;
}

export function openModal(title, body) {
  $('#modalTitle').textContent = title;
  const b = $('#modalBody'); b.innerHTML = ''; b.append(body);
  $('#modal').hidden = false;
  return () => ($('#modal').hidden = true);
}
export function closeModal() { $('#modal').hidden = true; }

export function thumbFor(a, el) {
  if (a.type === 'image') {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { el.style.backgroundImage = `url("${assets.url(a)}")`; el.textContent = ''; io.disconnect(); } });
    io.observe(el);
  }
}

export function pickAsset(types, title = '에셋 선택') {
  return new Promise(resolve => {
    const q = h('input', { type: 'search', placeholder: '검색…', style: { width: '100%' } });
    const grid = h('div', { class: 'pick-grid' });
    const render = () => {
      grid.innerHTML = '';
      const list = assets.list.filter(a => !types || types.includes(a.type)).filter(a => a.path.toLowerCase().includes(q.value.toLowerCase().trim()));
      for (const a of list.slice(0, 240)) {
        const th = h('div', { class: 'th' }, ICON[a.type] || '');
        thumbFor(a, th);
        grid.append(h('div', { class: 'it', title: a.path, onclick: () => { closeModal(); resolve(a); } }, th, h('div', {}, a.name)));
      }
      if (!list.length) grid.append(h('div', { class: 'muted' }, '해당하는 에셋이 없습니다. 먼저 에셋 폴더/파일을 불러오세요.'));
      else if (list.length > 240) grid.append(h('div', { class: 'muted' }, `… 외 ${list.length - 240}개 (검색어로 좁혀주세요)`));
    };
    q.addEventListener('input', render);
    openModal(title + (types ? ` (${types.map(t => TYPE_LABEL[t]).join(', ')})` : ''), h('div', {}, q, grid));
    render(); q.focus();
    const off = () => { resolve(null); $('#modalClose').removeEventListener('click', off); };
    $('#modalClose').addEventListener('click', off);
  });
}
