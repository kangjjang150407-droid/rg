// 모드의 모든 그림을 SVG로 그려 PNG로 저장한다. 사용법: node tools/art.js <프레임 출력 폴더>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const MOD = path.join(__dirname, '..', 'dokkaebi-night');
const OUT = process.argv[2];
if (!OUT) { console.error('프레임 출력 폴더를 지정하세요.'); process.exit(1); }
const font = fs.readFileSync(path.join(MOD, 'fonts/BlackHanSans.ttf')).toString('base64');

const INK = '#150d22', SKIN = '#35b8a6', SKIN_D = '#218a86', COAT = '#5b2a86', COAT_D = '#431c69',
  TRIM = '#ffcf4a', PANTS = '#f3e6cf', PANTS_D = '#d6bf9f', HAIR = '#ff6a2b', STRAW = '#e9b65c', STRAW_D = '#bf8435', WOOD = '#a8582c', WOOD_D = '#7c3a1c';
const P = (d, f, w = 9, x = '') => `<path d="${d}" fill="${f}" stroke="${w ? INK : 'none'}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${x}/>`;
const C = (x, y, r, f, w = 9) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${w ? INK : 'none'}" stroke-width="${w}"/>`;

// 소매: 어깨 → 팔꿈치 → 손목
function arm(sx, sy, hx, hy, bend, col) {
  const mx = (sx + hx) / 2, my = (sy + hy) / 2, dx = hx - sx, dy = hy - sy, L = Math.hypot(dx, dy) || 1;
  const ex = mx - dy / L * bend, ey = my + dx / L * bend;
  const d = `M${sx} ${sy}Q${ex} ${ey} ${hx} ${hy}`;
  const a = Math.atan2(hy - ey, hx - ex), nx = -Math.sin(a), ny = Math.cos(a), cx = Math.cos(a), cy = Math.sin(a);
  const q = (u, v) => `${hx + cx * u + nx * v} ${hy + cy * u + ny * v}`;
  return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="76" stroke-linecap="round"/>
   ${P(`M${q(-34, -34)}L${q(16, -50)}L${q(16, 50)}L${q(-34, 34)}Z`, col)}
   <path d="${d}" fill="none" stroke="${col}" stroke-width="58" stroke-linecap="round"/>
   ${P(`M${q(4, -46)}L${q(18, -50)}L${q(18, 50)}L${q(4, 46)}Z`, TRIM, 7)}`;
}
function hand(x, y, kind, rot = 0) {
  let s = '';
  if (kind === 'fist') s = C(0, 0, 33, SKIN) + P('M-4 -18Q14 -14 24 -18M0 0Q16 2 28 -2M-2 16Q12 18 22 14', 'none', 6);
  else if (kind === 'point') s = P('M-26 -22Q0 -36 22 -24L72 -22Q84 -12 72 -2L28 2Q34 30 0 32Q-32 28 -26 -22Z', SKIN) + P('M0 4Q16 6 26 2', 'none', 6);
  else s = P('M-28 -8Q-34 -44 -20 -56Q-8 -58 -6 -30Q-2 -72 12 -70Q24 -66 16 -28Q32 -58 44 -50Q50 -40 32 -14Q52 -22 54 -8Q46 12 24 28Q-14 40 -28 -8Z', SKIN);
  return `<g transform="translate(${x} ${y}) rotate(${rot})">${s}</g>`;
}
function club(x, y, rot) {
  const studs = [[-20, -118], [18, -128], [0, -92], [-26, -70], [24, -78], [2, -150]];
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
   ${P('M-13 56L-15 -20Q-50 -64 -44 -122Q-38 -176 0 -178Q38 -176 44 -122Q50 -64 15 -20L13 56Q0 66 -13 56Z', WOOD)}
   ${P('M18 -30Q40 -70 34 -124Q30 -158 10 -168Q52 -160 42 -110Q40 -60 18 -30Z', WOOD_D, 0)}
   ${studs.map(([a, b]) => C(a, b, 9, TRIM, 6)).join('')}
   ${P('M-15 -16L15 -16L14 2L-14 2Z', '#e2385a', 7)}</g>`;
}
const MOUTH = {
  smile: P('M-34 -2Q4 30 44 -8', 'none', 9) + P('M26 4L32 20L40 -2Z', '#fff', 6),
  a: P('M-34 -14Q6 -26 48 -16Q46 52 6 54Q-32 48 -34 -14Z', '#5c1230') + P('M-16 36Q6 18 32 34Q20 52 6 52Q-8 50 -16 36Z', '#ff6f8e', 0) + P('M24 -18L32 4L42 -16Z', '#fff', 5),
  o: P('M8 -20Q36 -18 34 14Q30 46 6 46Q-20 42 -20 12Q-18 -18 8 -20Z', '#5c1230') + P('M-6 32Q8 22 22 32Q10 44 -6 32Z', '#ff6f8e', 0),
  e: P('M-42 -12Q6 -4 54 -18Q52 28 8 30Q-36 26 -42 -12Z', '#fff') + P('M-38 8Q8 14 50 4', 'none', 6),
  u: P('M-18 2Q-8 -18 18 -12Q34 2 22 22Q2 32 -14 20Z', '#5c1230'),
};
function kkaebi(p) {
  p = { dx: 0, dy: 0, hx: 0, hy: 0, hr: 0, lh: [330, 600], rh: [668, 545], cr: -28, lk: 'fist', lr: 0, mouth: 'smile', eye: [6, 0], brow: 0, blink: 0, sway: 0, ...p };
  const hip = [500 + p.dx * .35, 655 + p.dy * .55], ch = [500 + p.dx, 480 + p.dy], hd = [512 + p.dx * 1.25 + p.hx, 335 + p.dy * 1.15 + p.hy];
  const shL = [ch[0] - 92, ch[1] + 14], shR = [ch[0] + 92, ch[1] + 14];
  const shoe = (x, f) => `<g transform="translate(${x} 832)">${P('M-46 22Q-50 -22 -16 -30L22 -28Q36 -6 66 -4Q82 4 78 22Z', f)}${P('M-48 18L79 18L77 32L-46 32Z', '#fff', 7)}${P('M4 -14L18 -20M14 -4L30 -10', 'none', 6)}</g>`;
  const leg = (x, s) => P(`M${hip[0] - 72 * s} ${hip[1] - 10}Q${x - 92 * s} ${735 + p.dy * .2} ${x - 34 * s} 800L${x + 36 * s} 800Q${x + 72 * s} 740 ${hip[0] + 16 * s} ${hip[1] + 34}Z`, PANTS)
    + P(`M${x + 8 * s} 790Q${x + 44 * s} 750 ${hip[0] + 22 * s} ${hip[1] + 52}Q${x + 24 * s} 745 ${x + 8 * s} 790Z`, PANTS_D, 0)
    + P(`M${x - 38} 790L${x + 40} 790L${x + 38} 810L${x - 36} 810Z`, '#e2385a', 7);
  const torso = P(`M${ch[0] - 104} ${ch[1] - 10}Q${ch[0]} ${ch[1] - 62} ${ch[0] + 104} ${ch[1] - 10}L${hip[0] + 88} ${hip[1] + 8}L${hip[0] + 112 + p.sway} ${hip[1] + 78}Q${hip[0] + 60} ${hip[1] + 96} ${hip[0] + 28} ${hip[1] + 62}L${hip[0]} ${hip[1] + 34}L${hip[0] - 30} ${hip[1] + 66}Q${hip[0] - 70} ${hip[1] + 96} ${hip[0] - 114 + p.sway} ${hip[1] + 74}L${hip[0] - 88} ${hip[1] + 8}Z`, COAT)
    + P(`M${ch[0] + 60} ${ch[1] - 10}L${ch[0] + 98} ${ch[1]}L${hip[0] + 82} ${hip[1] + 6}L${hip[0] + 102 + p.sway} ${hip[1] + 70}L${hip[0] + 62} ${hip[1] + 76}Q${ch[0] + 84} ${ch[1] + 90} ${ch[0] + 60} ${ch[1] - 10}Z`, COAT_D, 0)
    + P(`M${ch[0] - 46} ${ch[1] - 34}L${ch[0] + 22} ${ch[1] + 62}L${ch[0] + 66} ${ch[1] - 30}Z`, '#fff8e8', 8)
    + P(`M${ch[0] - 60} ${ch[1] - 34}L${ch[0] + 34} ${ch[1] + 92}L${ch[0] + 8} ${ch[1] + 104}L${ch[0] - 84} ${ch[1] - 20}Z`, TRIM, 7)
    + P(`M${ch[0] + 76} ${ch[1] - 32}L${ch[0] + 30} ${ch[1] + 74}L${ch[0] + 16} ${ch[1] + 54}L${ch[0] + 52} ${ch[1] - 38}Z`, TRIM, 7)
    + P(`M${hip[0] - 92} ${hip[1] - 20}L${hip[0] + 92} ${hip[1] - 20}L${hip[0] + 90} ${hip[1] + 14}L${hip[0] - 90} ${hip[1] + 14}Z`, '#e2385a')
    + P(`M${hip[0] + 30} ${hip[1]}Q${hip[0] + 80 + p.sway} ${hip[1] + 30} ${hip[0] + 62 + p.sway * 1.6} ${hip[1] + 92}L${hip[0] + 30 + p.sway * 1.6} ${hip[1] + 88}Q${hip[0] + 44} ${hip[1] + 40} ${hip[0] + 14} ${hip[1] + 8}Z`, '#e2385a', 8)
    + C(hip[0] + 24, hip[1] - 2, 20, '#ff5d7c', 8);
  const br = p.brow, ex = p.eye[0], ey = p.eye[1];
  const eye = (x, r) => p.blink ? P(`M${x - r} 0Q${x} ${r * .7} ${x + r} -2`, 'none', 9)
    : `<ellipse cx="${x}" cy="-6" rx="${r}" ry="${r * 1.2}" fill="#fff6c9" stroke="${INK}" stroke-width="8"/>` + C(x + ex, -4 + ey, 11, INK, 0) + C(x + ex + 4, -9 + ey, 4, '#fff', 0);
  const s = p.sway;
  const head = `<g transform="translate(${hd[0]} ${hd[1]}) rotate(${p.hr})">
   ${P(`M-88 -50Q-150 -40 ${-176 + s} 6Q-140 -4 -132 6Q-170 24 ${-180 + s * 1.4} 72Q-142 50 -126 56Q-140 86 ${-134 + s * 1.2} 116Q-96 92 -74 70L-40 -60Z`, HAIR)}
   ${P(`M-104 -36Q-134 -20 ${-150 + s} 0Q-120 -6 -108 8Q-130 28 ${-146 + s} 50Q-100 34 -84 40Z`, '#ffb03b', 0)}
   ${P('M-96 -40Q-110 60 -50 98Q10 128 70 92Q112 60 104 -40Q0 -100 -96 -40Z', SKIN)}
   ${P('M-90 -10Q-96 62 -44 92Q10 118 66 88Q0 100 -40 62Q-72 30 -74 -20Z', SKIN_D, 0)}
   ${P('M-92 -8Q-142 -34 -152 -8Q-146 38 -94 40Z', SKIN)}${P('M-104 6Q-126 -6 -134 2', 'none', 6)}${C(-118, 40, 11, TRIM, 6)}
   <ellipse cx="-44" cy="36" rx="17" ry="9" fill="#ff8f8f" opacity=".7"/><ellipse cx="86" cy="32" rx="13" ry="9" fill="#ff8f8f" opacity=".7"/>
   ${eye(-10, 27)}${eye(62, 23)}
   ${P(`M-50 ${-44 - br}Q-20 ${-60 - br} 16 ${-42 + br * .5}L12 ${-28 + br * .5}Q-20 ${-44 - br} -46 ${-30 - br}Z`, HAIR, 7)}${P(`M42 ${-42 + br * .5}Q70 ${-58 - br} 96 ${-44 - br}L90 ${-30 - br}Q68 ${-42 - br} 46 ${-28 + br * .5}Z`, HAIR, 7)}
   ${P('M26 12Q46 14 42 30Q30 38 16 30', SKIN_D, 7)}
   <g transform="translate(26 56) scale(.86)">${MOUTH[p.mouth]}</g>
   ${P('M-72 -66Q-70 -152 2 -156Q74 -154 78 -66Z', STRAW)}${P('M34 -148Q70 -130 72 -70L40 -70Q50 -110 34 -148Z', STRAW_D, 0)}
   ${P('M-40 -140Q-52 -110 -50 -74M-8 -152Q-14 -110 -12 -74M26 -150Q32 -110 28 -74', 'none', 5)}
   ${P('M-74 -92Q0 -108 79 -92L80 -68Q0 -82 -75 -66Z', '#e2385a', 7)}
   ${P('M-158 -46Q-90 -96 4 -94Q100 -94 164 -46Q166 -32 150 -32Q0 -76 -146 -32Q-162 -32 -158 -46Z', STRAW)}
   ${P('M-120 -52L-98 -62M-70 -66L-46 -72M60 -72L84 -66M108 -58L132 -48', 'none', 5)}
   ${C(-76, -98, 25, '#fff')}${C(66, -106, 21, '#fff')}
  </g>`;
  if (p.headOnly) return head;
  return leg(600, -1) + shoe(604, '#22304f') + leg(408, 1) + shoe(396, '#2d3f68') + torso + head
    + club(p.rh[0], p.rh[1], p.cr) + arm(shR[0], shR[1], p.rh[0] + 2, p.rh[1] + 30, -46, COAT_D) + hand(p.rh[0], p.rh[1], 'fist', 10)
    + arm(shL[0], shL[1], p.lh[0], p.lh[1], p.lb ?? 34, COAT) + hand(p.lh[0] + (p.ho?.[0] ?? 0), p.lh[1] + (p.ho?.[1] ?? 0), p.lk, p.lr);
}

// 기본 자세와 목표 자세를 섞어 프레임을 만든다(1 초과는 과장된 동작).
const BASE = { dx: 0, dy: 0, hx: 0, hy: 0, hr: 0, lh: [335, 610], rh: [676, 560], cr: -26, sway: 0, brow: 0 };
const mix = (t, k) => { const o = { ...t }; for (const q in BASE) { const a = BASE[q], b = t[q] ?? a; o[q] = Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * k) : a + (b - a) * k; } return o; };
const SING = {
  singLEFT: { dx: -56, dy: 8, hr: -9, hx: -10, lh: [215, 470], lk: 'point', lr: 180, ho: [-14, 0], lb: 30, rh: [618, 560], cr: -30, sway: 22, mouth: 'e', eye: [-9, 0], brow: 4 },
  singDOWN: { dx: 8, dy: 66, hr: 7, hy: 14, lh: [300, 720], lk: 'open', lr: 190, ho: [-4, 20], lb: 40, rh: [694, 618], cr: -32, sway: -8, mouth: 'u', eye: [4, 9], brow: -8 },
  singUP: { dx: 6, dy: -34, hr: -6, hy: -12, lh: [296, 272], lk: 'open', lr: -12, ho: [-4, -22], lb: -40, rh: [686, 506], cr: -24, sway: 10, mouth: 'a', eye: [4, -9], brow: 12 },
  singRIGHT: { dx: 54, dy: 4, hr: 9, hx: 14, lh: [352, 540], lk: 'fist', lb: 60, rh: [752, 530], cr: -20, sway: -24, mouth: 'o', eye: [10, 0], brow: 6 },
};
const ANIMS = {};
ANIMS.idle = Array.from({ length: 12 }, (_, i) => { const k = Math.sin(Math.PI * Math.min(1, i / 9)) ** 1; const e = i < 3 ? [1, .8, .45][i] : 0;
  return { dy: 20 * e - 7 * k, hy: 9 * e - 4 * k, hr: 4 * e - 3 * k, lh: [335 - 10 * e, 610 + 16 * e - 8 * k], rh: [676 + 4 * e, 560 + 18 * e - 8 * k], cr: -26 - 4 * e, sway: 10 * Math.sin(i / 12 * 2 * Math.PI), blink: i === 1 || i === 2 }; });
for (const k in SING) ANIMS[k] = [.72, 1.16, 1.07, .97, 1, 1, 1].map((v, i) => ({ ...mix(SING[k], v), sway: SING[k].sway * [0, 1.5, 1.2, .7, .9, 1, 1][i] }));
const HEY = { dx: 0, dy: -18, hr: -8, lh: [330, 520], lk: 'fist', lb: 70, rh: [744, 300], cr: 14, mouth: 'a', eye: [4, -3], brow: 12, sway: 14 };
ANIMS.hey = [.4, .9, 1.14, 1.06, .98, 1, 1, 1, 1, 1, 1, 1].map(v => mix(HEY, v));

// ---------- 배경 ----------
const svg = (w, h, b, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${b}</svg>`;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const T = (x, y, s, t, f, o = '') => `<text x="${x}" y="${y}" font-family="BHS" font-size="${s}" text-anchor="middle" fill="${f}" ${o}>${t}</text>`;
const GLOW = `<radialGradient id="g"><stop offset="0" stop-color="#ffc96b" stop-opacity=".75"/><stop offset="1" stop-color="#ff8a3b" stop-opacity="0"/></radialGradient>`;
const lantern = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r * 2.6}" fill="url(#g)"/>` + P(`M${x} ${y - r * 1.9}V${y - r}`, 'none', 5) + `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * .9}" fill="${c}" stroke="${INK}" stroke-width="6"/><ellipse cx="${x}" cy="${y}" rx="${r * .45}" ry="${r * .9}" fill="#fff2b8" opacity=".55"/>` + P(`M${x - r * .45} ${y - r * .95}H${x + r * .45}M${x - r * .45} ${y + r * .95}H${x + r * .45}`, 'none', 9) + P(`M${x} ${y + r}V${y + r * 1.7}`, 'none', 5, `style="stroke:${TRIM}"`);
function roof(x, y, w, h, c1, c2, win) {
  let s = P(`M${x + 50} ${y + h * .3}H${x + w - 50}V${y + h}H${x + 50}Z`, c2, 0);
  for (let i = x + 90; i < x + w - 120; i += 110) if (rnd() > .25) s += `<rect x="${i}" y="${y + h * .5}" width="62" height="74" fill="${win}"/>` + P(`M${i + 31} ${y + h * .5}v74M${i} ${y + h * .5 + 37}h62`, 'none', 5, `style="stroke:${c2}"`);
  return s + P(`M${x - 30} ${y + h * .3}Q${x + w * .12} ${y + h * .24} ${x + w * .2} ${y}H${x + w * .8}Q${x + w * .88} ${y + h * .24} ${x + w + 30} ${y + h * .3}Q${x + w / 2} ${y + h * .38} ${x - 30} ${y + h * .3}Z`, c1, 0) + `<rect x="${x + w * .18}" y="${y - 12}" width="${w * .64}" height="20" rx="8" fill="${c2}"/>`;
}
function stall(x, y, w, c, name) {
  const n = 8, sw = w / n; let s = `<ellipse cx="${x + w / 2}" cy="${y + 190}" rx="${w * .7}" ry="240" fill="url(#g)" opacity=".8"/>` + P(`M${x + 24} ${y + 60}H${x + w - 24}V${y + 380}H${x + 24}Z`, '#3a1d45') + `<rect x="${x + 40}" y="${y + 90}" width="${w - 80}" height="140" fill="#ffb95a"/><rect x="${x + 40}" y="${y + 140}" width="${w - 80}" height="12" fill="#c77736"/>`;
  for (let i = 0; i < 7; i++) s += C(x + 76 + i * (w - 152) / 6, y + 124, 15, ['#e2385a', '#fff2b8', '#35b8a6'][i % 3], 5);
  for (let i = 0; i < 5; i++) s += P(`M${x + 78 + i * (w - 156) / 4 - 26} ${y + 232}q26 -66 52 0Z`, ['#fff8e8', '#ff8a3b', '#f7d774'][i % 3], 6);
  s += P(`M${x + 6} ${y + 232}H${x + w - 6}V${y + 262}H${x + 6}Z`, WOOD) + P(`M${x + 24} ${y + 262}H${x + w - 24}V${y + 388}H${x + 24}Z`, WOOD_D) + T(x + w / 2, y + 350, 68, name, TRIM);
  for (let i = 0; i < n; i++) s += P(`M${x + 18 + i * (w - 36) / n} ${y}h${(w - 36) / n}L${x - 14 + (i + 1) * (w + 28) / n} ${y + 72}a${(w + 28) / n / 2} 24 0 0 1 ${-(w + 28) / n} 0Z`, i % 2 ? '#fff2dc' : c, 7);
  return s;
}
function bgs() {
  const W = 2600; let stars = ''; for (let i = 0; i < 130; i++) stars += `<circle cx="${rnd() * W}" cy="${rnd() * 800}" r="${1.5 + rnd() * 3}" fill="#fff" opacity="${.3 + rnd() * .7}"/>`;
  const sky = svg(W, 1400, `<rect width="${W}" height="1400" fill="url(#s)"/>${stars}<circle cx="1420" cy="360" r="330" fill="#ffe9a8" opacity=".12"/><circle cx="1420" cy="360" r="230" fill="#ffe9a8" opacity=".18"/><circle cx="1420" cy="360" r="165" fill="#fff3c9"/><circle cx="1370" cy="320" r="30" fill="#f0d99a"/><circle cx="1475" cy="400" r="42" fill="#f0d99a"/><circle cx="1400" cy="450" r="20" fill="#f0d99a"/>
   <path d="M0 860Q260 600 520 800Q760 560 1060 800Q1340 620 1620 820Q1900 580 2180 800Q2400 660 2600 820V1400H0Z" fill="#2b1a55"/>`, `<linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="#120b33"/><stop offset=".5" stop-color="#3a1d6e"/><stop offset=".8" stop-color="#a23a7c"/></linearGradient>`);
  let r = ''; for (const [x, y, w] of [[-60, 180, 620], [520, 90, 560], [1040, 210, 640], [1640, 70, 560], [2130, 190, 600]]) r += roof(x, y, w, 720 - y, '#33205f', '#241547', '#ffb95a');
  const roofs = svg(W, 720, r);
  const strs = (y0, n, cs) => { let s = '', pts = []; for (let i = 0; i <= n; i++) { const x = W * i / n; if (i) s += P(`M${x - W / n} ${y0}Q${x - W / n / 2} ${y0 + 130} ${x} ${y0}`, 'none', 6); for (const u of [.2, .5, .8]) pts.push([x + W / n * u, y0 + 260 * u * (1 - u)]); } return s + pts.map(([x, y], i) => lantern(x, y + 54, 30, cs[i % cs.length])).join(''); };
  const stalls = svg(W, 760, stall(120, 340, 520, '#e2385a', '떡볶이') + stall(760, 360, 480, '#35b8a6', '도깨비전') + stall(1370, 360, 480, '#ff8a3b', '호떡') + stall(1990, 340, 520, '#5b6ee8', '달고나') + strs(40, 4, ['#e2385a', '#ff8a3b', '#35b8a6', '#ffcf4a']), GLOW);
  let st = ''; for (let j = 0; j < 7; j++) { const y = 30 + j * j * 11 + j * 20, h = 31 + j * 22; for (let i = -1; i < 24 - j * 1.6; i++) { const w = 110 + j * 12, x = i * w + (j % 2) * w / 2; st += `<rect x="${x + 5}" y="${y + 5}" width="${w - 10}" height="${h - 9}" rx="13" fill="${['#55346f', '#4d2f68', '#5d3a78'][Math.floor(rnd() * 3)]}"/>`; } }
  const ground = svg(W, 620, `<rect width="${W}" height="620" fill="#351f4f"/><rect width="${W}" height="30" fill="#6d4488"/>${st}<ellipse cx="1300" cy="140" rx="1050" ry="120" fill="url(#g)" opacity=".5"/>`, GLOW);
  const fg = svg(W, 420, [[180, 110, 84, '#e2385a'], [470, 40, 60, '#ff8a3b'], [2130, 40, 60, '#35b8a6'], [2420, 110, 84, '#e2385a']].map(a => P(`M${a[0]} 0V${a[1]}`, 'none', 8) + lantern(...a)).join(''), GLOW);
  return { sky, roofs, stalls, ground, lanterns: fg };
}
const flame = (c1, c2, c3, t, face) => `<g transform="translate(100 120)">${`<circle r="95" fill="${c1}" opacity=".18"/>`}${P(`M0 62Q-54 58 -52 8Q-46 -22 ${-24 + t} -40Q${-18 + t} -18 -8 -22Q${-10 + t} -66 ${14 + t * 1.6} -92Q12 -56 32 -36Q56 -10 52 18Q46 60 0 62Z`, c1, 8)}${P(`M0 50Q-34 46 -32 12Q-22 -8 -6 -4Q0 -26 ${10 + t} -44Q16 -12 30 4Q40 44 0 50Z`, c2, 0)}${face ? C(-12, 16, 7, INK, 0) + C(16, 16, 7, INK, 0) + P('M-6 30Q2 38 10 30', 'none', 5) : `<ellipse cx="2" cy="28" rx="14" ry="17" fill="${c3}"/>`}</g>`;

(async () => {
  const b = await chromium.launch(), pg = await b.newPage();
  const shot = async (html, w, h, file) => { await pg.setViewportSize({ width: w, height: h }); await pg.setContent(`<style>@font-face{font-family:BHS;src:url(data:font/ttf;base64,${font})}body{margin:0}svg{display:block}</style>${html}`); await pg.evaluate(() => document.fonts.ready); fs.mkdirSync(path.dirname(file), { recursive: true }); await pg.screenshot({ path: file, omitBackground: true }); };
  const img = p => path.join(MOD, 'images', p);
  for (const a in ANIMS) for (let i = 0; i < ANIMS[a].length; i++) await shot(svg(1000, 900, kkaebi(ANIMS[a][i])), 1000, 900, path.join(OUT, `kkaebi/${a}${String(i).padStart(4, '0')}.png`));
  const B = bgs(); for (const k in B) { const [, w, h] = B[k].match(/width="(\d+)" height="(\d+)"/); await shot(B[k], +w, +h, img(`nightmarket/${k}.png`)); }
  for (let i = 0; i < 4; i++) await shot(svg(200, 220, flame('#3fc8ff', '#c9f5ff', '', [0, 9, 0, -9][i], true)), 200, 220, path.join(OUT, `wisp/wisp${String(i).padStart(4, '0')}.png`));
  // 도깨비불 노트: 방향별로 불꽃을 돌리고 화살표를 표시한다.
  const dirs = { purple: 180, blue: 90, green: 270, red: 0 };
  for (const k in dirs) for (let i = 0; i < 4; i++) await shot(svg(200, 220, flame('#ff3d2e', '#ffb03b', '#ffe', [0, 9, 0, -9][i]) + `<g transform="translate(102 146) rotate(${dirs[k]})">${P('M-24 -9H2V-25L30 0L2 25V9H-24Z', INK, 6)}${P('M-18 -5H6V-14L22 0L6 14V5H-18Z', '#fff', 0)}</g>`), 200, 220, path.join(OUT, `firenote/${k}${String(i).padStart(4, '0')}.png`));
  // 체력바 아이콘(평소 | 위기)
  const ic = p => `<g transform="scale(.385) translate(-318 -136)">${kkaebi({ ...p, headOnly: true })}</g>`;
  await shot(svg(300, 150, ic({ mouth: 'smile' }) + `<g transform="translate(150 0)">${ic({ mouth: 'u', brow: -14, eye: [0, 8], hr: 6 })}</g>`), 300, 150, img('icons/icon-kkaebi.png'));
  await shot(svg(620, 110, T(310, 84, 84, '도깨비 야시장', TRIM, `stroke="${INK}" stroke-width="14" paint-order="stroke" stroke-linejoin="round"`)), 620, 110, img('storymenu/dokkaebi-night.png'));
  await shot(`<div style="width:1280px;height:386px;overflow:hidden;position:relative;background:#3a1d6e">${B.stalls.replace('<svg ', '<svg style="position:absolute;left:-10px;top:-40px;transform-origin:0 0;transform:scale(.5)" ')}</div>`, 1280, 386, img('menubackgrounds/menu_nightmarket.png'));
  await shot(`<div style="position:relative;width:150px;height:150px;overflow:hidden;border-radius:24px;background:#3a1d6e">${svg(150, 150, ic({ mouth: 'a', brow: 8 }))}</div>`, 150, 150, path.join(MOD, 'pack.png'));
  await b.close();
})();
