// 인스펙터 공용 UI 위젯
import { h, $ } from './util.js';
import { assets, TYPE_LABEL } from './assets.js';
import { driveBrowser } from './library.js';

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
  const missing = ref && !a && !String(ref).startsWith('?') && assets.chunks.get(assets.chunkKeyOf(String(ref)))?.loaded;
  const shown = a ? a.name : ref ? String(ref).replace(/^\?/, '').split('/').pop() + (missing || String(ref).startsWith('?') ? ' (Drive에 없음)' : '') : '— 없음 —';
  const v = h('div', { class: 'v' + (missing || String(ref || '').startsWith('?') ? ' miss' : ''), title: a ? a.path : (ref || '') }, a ? (ICON[a.type] || '') + ' ' + shown : shown);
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

const START = { image: 'Images', audio: 'Audio', video: 'Videos', spine: 'Text/Prefab', atlas: 'Text', story: 'Text/Json', font: 'Fonts', particle: 'Text', text: 'Text' };

export function pickAsset(types, title = '에셋 선택', start) {
  return new Promise(resolve => {
    let done = false;
    const b = driveBrowser({ start: start ?? (types ? START[types[0]] || '' : ''), types, draggable: false, compact: true, onPick: a => { if (a.type === 'audio') return; done = true; closeModal(); resolve(a); } });
    const body = h('div', {}, b.el);
    if (types && types.includes('audio')) body.prepend(h('div', { class: 'hint' }, '오디오: 아이콘 클릭 = 미리듣기, 이름 클릭 = 선택'));
    openModal(title + (types ? ` (${types.map(t => TYPE_LABEL[t]).join(', ')})` : ''), body);
    if (types && types.includes('audio')) {
      // 오디오는 이름 클릭 시 선택
      body.addEventListener('click', e => {
        const row = e.target.closest('.asset'); if (!row || e.target.closest('.th')) return;
        const a = assets.byPath.get(row.title); if (a && !done) { done = true; closeModal(); resolve(a); }
      });
    }
    const off = () => { if (!done) resolve(null); $('#modalClose').removeEventListener('click', off); };
    $('#modalClose').addEventListener('click', off);
  });
}
