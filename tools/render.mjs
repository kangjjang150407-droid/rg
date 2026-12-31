// 프레임 단위 렌더러: node tools/render.mjs <three 폴더> <출력> [--shots t1,t2,..] [--w 1280 --h 720 --fps 60 --from 0 --to 끝]
import { createRequire } from 'module'; import { readFileSync, writeFileSync } from 'fs'; import { spawn } from 'child_process'; import http from 'http'; import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright'), [, , three, out, ...r] = process.argv, o = (k, d) => r.includes('--' + k) ? r[r.indexOf('--' + k) + 1] : d, W = +o('w', 1280), H = +o('h', 720), fps = +o('fps', 60);
const T = { '.js': 'text/javascript', '.html': 'text/html' }, srv = http.createServer((q, s) => { try { const p = path.join('.', path.normalize(q.url.split('?')[0])); s.setHeader('content-type', T[path.extname(p)] || 'text/plain'); s.end(readFileSync(p)); } catch { s.statusCode = 404; s.end(); } }).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await b.newPage({ viewport: { width: W, height: H } });
pg.on('console', m => /error|warn/.test(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && console.log(m.type(), m.text().slice(0, 900))); pg.on('pageerror', e => console.log('오류', e.message));
await pg.route('**/cdn.jsdelivr.net/**', q => q.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(path.join(three, 'build', path.basename(new URL(q.request().url()).pathname))) }));
await pg.goto(`http://localhost:${srv.address().port}/index.html?cap&w=${W}&h=${H}`); await pg.waitForFunction('window.READY', null, { timeout: 120000 });
const grab = (t, q = .93) => pg.evaluate(([t, q]) => { FILM.draw(t); return document.getElementById('cv').toDataURL('image/jpeg', q).slice(23); }, [t, q]).then(s => Buffer.from(s, 'base64'));
if (o('events')) writeFileSync(o('events'), await pg.evaluate('JSON.stringify({end:FILM.END,ev:FILM.EV,clips:FILM.clips})'));
if (o('shots')) { let i = 0; for (const t of o('shots').split(',').map(Number)) { await grab(Math.max(0, t - 1 / 60)); const s = Date.now(); writeFileSync(`${out}/s${String(i++).padStart(2, '0')}.jpg`, await grab(t)); if (i < 3) console.log(t, Date.now() - s, 'ms'); } }
else if (out !== '-') {
  const end = +o('to', await pg.evaluate('FILM.END')), from = +o('from', 0), n0 = Math.round(from * fps), n1 = Math.round(end * fps), ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', fps, '-i', '-', '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  if (n0) await grab((n0 - 1) / fps); for (let i = n0; i < n1; i++) { if (!ff.stdin.write(await grab(i / fps, .97))) await new Promise(r => ff.stdin.once('drain', r)); if (i % 60 === 0) console.log(i, '/', n1); } ff.stdin.end(); await new Promise(r => ff.on('close', r));
}
await b.close(); srv.close();
