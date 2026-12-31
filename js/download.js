// 완성 영상(MP4) 내려받기: video/parts.json에 적힌 조각을 받아 하나로 합친 뒤 저장한다. 영상이 없으면 버튼을 숨긴 채 둔다
(async () => {
  const b = document.getElementById('dl'), note = document.getElementById('note'), say = s => { note.textContent = s; note.hidden = !s; }, mb = n => Math.round(n / 1048576) + 'MB';
  let info, file = null, busy = false;
  try { const r = await fetch('video/parts.json'); if (!r.ok) return; info = await r.json(); } catch { return; }
  // claude.ai 안에서는 전용 저장 기능을, 직접 연 페이지에서는 일반 다운로드 링크를 쓴다
  const api = window.claude ? await window.claude.use('downloads').catch(() => null) : { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };
  if (!api) return; const label = `영상 다운로드 (${mb(info.size)})`; b.textContent = label; b.hidden = false;
  const load = async () => {
    const out = []; let got = 0;
    for (const p of info.parts) { const r = await fetch('video/' + p); if (!r.ok) throw new Error('HTTP ' + r.status); const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); got += value.length; b.textContent = `받는 중 ${Math.min(99, Math.floor(got / info.size * 100))}%`; } }
    if (got !== info.size) throw new Error('크기 불일치 ' + got); return new Blob(out, { type: 'video/mp4' });
  };
  const ERR = { declined: '저장을 취소했습니다. 버튼을 누르면 다시 저장할 수 있습니다.', rate_limited: '저장 창이 이미 열려 있거나 요청이 많습니다. 잠시 뒤 다시 눌러 주세요.', host_unavailable: '이 앱에서는 파일을 저장할 수 없습니다. 인터넷 브라우저나 컴퓨터에서 이 페이지를 열어 주세요.' };
  b.onclick = async () => {
    if (busy) return; busy = true; b.disabled = true; say('');
    try { if (!file) file = await load(); b.textContent = '저장 확인 중'; await api.save({ filename: info.name, data: file }); say('영상을 저장했습니다.'); }
    catch (e) { console.warn(e); say(!file ? '영상을 받지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.' : ERR[e?.code] || '영상을 저장하지 못했습니다. 다시 눌러 주세요.'); }
    busy = false; b.disabled = false; b.textContent = label;
  };
})();
