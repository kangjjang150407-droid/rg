// 전투 연출: 배우 동작, 이펙트, 카메라, 효과음 신호를 하나의 시간축에 배치한다
const END = 27.6;
const WARP = new TimeWarp([[0, .55], [2, .4], [3.9, .5], [4.6, 1], [5.58, 1], [5.61, .04], [5.74, .06], [5.8, .3], [6.35, .3], [6.42, 1], [8.33, 1], [8.36, .05], [8.5, .05], [8.55, 1], [9.2, 1], [9.22, .05], [9.32, .06], [9.36, 1], [10.6, 1], [10.75, .16], [11.2, .13], [11.36, 1.1], [11.62, 1], [11.64, .08], [11.72, .1], [11.78, 1], [13.45, 1], [13.48, .1], [13.58, .1], [13.62, 1], [14.68, 1], [14.7, .06], [14.82, .1], [14.88, 1], [15.4, .6], [16.75, .6], [16.8, 1], [17.15, 1], [17.25, .14], [17.9, .1], [18, .04], [18.34, .04], [18.4, 1], [19.0, .8], [19.5, .22], [20.6, .16], [20.66, 1], [21.4, .7], [27.6, .5]], END + 1);

// 연출 도구 모음: 배우 두 명, 이펙트, 신호 목록과 공통 함수
function filmKit(scene, warp, end) {
  const A = new Actor(scene, { col: GOLD }), B = new Actor(scene, { col: LIME, ghost: PEACH }), fx = new VFX(scene, warp);
  const EV = [], SHAKE = [], PUNCH = [], SHOCK = [], IMP = [], WHITE = [];
  const snd = (t, n, g = 1) => EV.push({ t, n, g }), shake = (t, a, d = 5) => SHAKE.push([t, a, d]), punch = (t, a, d = 9) => PUNCH.push([t, a, d]);
  const JH = ['z1_1', 'z3_1', 'z3_2-1', 'z4_1-2', 'zp_1', 'zp_2']; // 자로 전용 효과음
  const HITS = ['1_1-2', '2_1', '1_2', '4_2', '6_3-1', '4_3-1', '4_3-2']; let hi = 0;
  const X = (r, tilt = 0) => V(Math.cos(tilt) * r, Math.sin(tilt) * r, 0), Y = (r, tilt = 0, z = .5) => V(-Math.sin(tilt) * r, Math.cos(tilt) * r, z * r);
  const P = (a, ...k) => a.pos.push(k), F = (a, t, n, d, o) => a.fr.push([t, n, d, o]);

  // 칼과 칼이 맞부딪히는 순간의 공통 이펙트
  const clash = (t, p, s = 1, o = {}) => {
    fx.sparks(t, p, 20 * s | 0, 15 * s, HOT, { size: 1.05, drag: 4 }); fx.sparks(t, p, 12 * s | 0, 7, o.col || GOLD, { life: 1.6, size: .9, drag: 2 }); fx.flare(t, p, 2.6 * s, new THREE.Color(1, .4, .1), .12);
    fx.impact(t, p, s, o.col || GOLD); if (s >= 1) fx.spike(t, p, 1.15 * s, o.col || GOLD, { n: 20 }); fx.light(t, p, HOT, 17 * s, 9); shake(t, .13 * s, 7); punch(t, .07 * s); SHOCK.push([t, p, .45 * s]); if (!o.mute) snd(t, o.snd || HITS[hi++ % HITS.length], o.g ?? .75);
  };
  const dust = (t, x, s = 1) => fx.smoke(t, V(x, 0, 0), 9, 4 * s, 1 * s, { col: new THREE.Color(.17, .18, .21), life: .9, int: .6 });
  const avg = (a, t, h = 1) => { const p = V(); for (let i = -3; i <= 3; i++) p.add(a.mid(clamp(t + i * .03, 0, end), h)); return p.divideScalar(7); }, mid = (t, h = 1) => avg(A, t, h).lerp(avg(B, t, h), .5);
  // 카메라 컷, 흔들림, 번쩍임처럼 모든 구간이 같은 방식으로 계산하는 상태
  const base = (t, CAMS, lightning) => {
    const ci = CAMS.findIndex(c => t < c[1]), cut = ci < 0 ? CAMS.length - 1 : ci, c = CAMS[cut], cam = c[2](clamp((t - c[0]) / (c[1] - c[0])), t); let a = .006, f = 0, white = 0, flash = 0;
    for (const [s, m, d] of SHAKE) if (t >= s && t < s + 3) a += m * Math.exp(-(t - s) * d); for (const [s, m, d] of PUNCH) if (t >= s && t < s + 2) f += m * Math.exp(-(t - s) * d); for (const [s, m, d] of WHITE) if (t >= s) white = Math.max(white, m * Math.exp(-(t - s) * d)); for (const [s, m] of lightning) if (t >= s) flash = Math.max(flash, m * Math.exp(-(t - s) * 9) * (.7 + .3 * Math.sin((t - s) * 90)));
    const n = k => noise1(t * 21 + k * 37) + .5 * noise1(t * 43 + k * 91), hand = k => noise1(t * .9 + k * 13) * .035, im = IMP.find(i => t >= i[0] && t < i[1]);
    return { cam, cut, shake: V(n(1) * a * .7 + hand(1), n(2) * a * .7 + hand(2), n(3) * a * .4), roll: n(4) * a * .35, punch: f, white, flash, imp: im ? im[2] : 0, lines: 0, rad: Math.min(.09, f * .35), red: 0, dim: .34 + .3 * Math.max(0, ...SHOCK.map(([s]) => t >= s && t < s + 2 ? Math.exp(-(t - s) * 2.2) : 0)), split: 0, des: 0, fade: 1 };
  };
  return { A, B, fx, EV, SHAKE, PUNCH, SHOCK, IMP, WHITE, snd, shake, punch, JH, HITS, X, Y, P, F, clash, dust, avg, mid, base, warp };
}

function buildFilm(scene) {
  const { A, B, fx, EV, SHAKE, PUNCH, SHOCK, IMP, WHITE, snd, shake, punch, JH, HITS, X, Y, P, F, clash, dust, avg, mid, base } = filmKit(scene, WARP, END);
  // ── 1. 대치 (0–4.8)
  P(A, 0, -4.4, 0); F(A, 0, 'kneel', 1, { pop: 0 }); F(A, 2.72, 'kneel2', 1, { pop: .03 });
  P(B, 0, 4.4, 0); F(B, 0, 'jidle', -1, { pop: 0 }); F(B, 4.2, 'jcharge', -1, { pop: .06 }); fx.flare(3.42, V(4.4, 1.56, .12), 1.5, LIME, .3); snd(3.42, 'z2_1-1', .5); fx.limeBurst(4.22, V(4.4, 0, 0), .8); snd(4.22, 'z3_2-2', .5);
  fx.aura(.6, 5, t => B.at(t), .75, 2.9, LIME, t => .1 * sstep(.8, 1.5, t) + .3 * sstep(3.3, 3.6, t)); fx.arcs(3.3, 4.8, V(4.4, 0, 0), .8, 1.6, LIME, 12);
  snd(.75, 'thunder', .8); snd(1.6, 'cloth-1', .6);
  fx.flare(2.86, V(-4.4 + (203 - 115) / PX, (156 - 10) / PX, .1), 3.4, new THREE.Color(1, .34, .06), .28); snd(2.8, '5_3-1', .7); snd(3.38, 'cloth-3', 1); snd(3.4, 'rumble', .7);
  F(A, 4.0, 'plant', 1, { pop: .06 }); F(A, 4.26, 'back', 1, { pop: .08 }); F(A, 4.52, 'turn', 1, { pop: .08 }); F(A, 4.7, 'ready', 1);
  snd(4.0, '4_1-1', .75); fx.lance(4.08, V(-3.9, 5.5, .1), V(-3.9, -.3, .1), .5, GOLD, { life: .4 }); snd(4.1, '4_1-2', .8); shake(4.1, .12); fx.light(4.1, V(-3.7, 1.2, .8), GOLD, 45, 4); fx.crack(4.1, V(-3.9, 0, 0), 1.8, GOLD, 0, 1.3); fx.ring(4.1, V(-3.9, 0, 0), 4, GOLD, .5); fx.toonRocks(4.1, V(-3.9, 0, 0), 14, 6, .26);
  [[-5.4, 2.0, 1.5], [-3.0, 2.5, 1.2], [-4.9, .7, 1.1]].forEach(([x, y, s], i) => fx.cloud(4.34 + i * .07, V(x, y, -.3), s * 1.25, new THREE.Color(1, .95, .85), .55, i % 2 ? -1 : 1));

  // ── 2. 돌진과 첫 격돌 (4.8–6.4)
  P(A, 4.86, -4.4, 0); F(A, 4.86, 'dash', 1); fx.dash(4.88, V(-4.4, 0, 0), 1); P(B, 4.94, 4.4, 0); F(B, 4.88, 'jblur', -1); F(B, 4.97, 'jmove', -1); fx.jdash(4.96, V(4.4, 0, 0), -1); snd(4.87, 'jump', 1); snd(4.95, 'z4_1-1', .9); shake(4.88, .1);
  fx.rubble(4.9, V(-4.4, 0, 0), 2.2, 1, 18); P(A, 5.6, -1.12, 0, 'in2'); P(B, 5.6, 1.12, 0, 'in2');
  F(A, 5.57, 'draw1', 1); F(B, 5.57, 'jlunge', -1); fx.jcross(5.62, V(0, 1.15, .15), -1, .2, 1.2); snd(5.6, 'zp_1', .9);
  const c1 = V(0, 1.15, .1); fx.arc(5.55, V(-.8, .95, .05), X(1.9, .12), Y(1.0, .12), 3.4, 7.2, GOLD, { life: .55 }); fx.jarc(5.55, V(.8, 1.0, .05), X(-1.9, .1), Y(1.0, .1), 2.6, 6.9, { life: .55 });
  clash(5.6, c1, 1.7, { snd: '2_3', g: 1 }); snd(5.6, '4_3-3', .8); fx.ring(5.6, V(0, 0, 0), 6, HOT, .6); fx.dome(5.6, c1, 3.4, HOT, .35); fx.smoke(5.62, V(0, 0, 0), 22, 8, 1.3, { col: new THREE.Color(.18, .19, .22), flat: 1 }); fx.crack(5.6, V(0, 0, 0), 2.6, HOT, 0, 2.2); fx.toonRocks(5.6, V(0, 0, 0), 26, 9, .34);
  fx.sparks(5.75, c1, 130, 9, HOT, { dur: .3, dir: V(0, .5, .2), spread: 1, life: .6, size: 1.2 }); WHITE.push([5.6, .3, 26]);
  P(A, 6.3, -.92, 0, 'lin'); P(B, 6.3, .92, 0, 'lin'); fx.arcs(5.75, 6.35, V(0, 0, 0), 1.2, 1.8, HOT, 12);

  // ── 3. 난타전 (6.4–9.2): 위치를 바꿔 가며 연속 격돌
  P(A, 6.62, -2.6, 0, 'out'); P(B, 6.62, 2.6, 0, 'out'); F(A, 6.4, 'jump', 1); F(B, 6.4, 'jevade', -1); clash(6.38, c1, .9, { snd: '6_2', g: .6 }); dust(6.6, -2.4); dust(6.6, 2.4); snd(6.5, 'cloth-2', .8);
  const EX = [ // 시각, A위치, B위치, A포즈, B포즈, 이펙트
    [6.90, -.8, 0, .85, 0, 'draw2', 'jlunge'], [7.18, 1.15, 0, -.95, 0, 'ink', 'jfin'], [7.42, -1.0, .1, 1.0, .5, 'kick2', 'jleap'], [7.62, .9, 1.3, -.9, 1.5, 'spin', 'jover'],
    [7.82, -.95, 2.5, .95, 2.6, 'circ2', 'jspin'], [8.04, .9, 1.4, -1.0, 1.1, 'fly', 'jover'],
  ];
  EX.forEach(([t, ax, ay, bx, by, af, bf], i) => {
    const da = Math.sign(bx - ax), db = -da, p = V((ax + bx) / 2, (ay + by) / 2 + 1.05, .1);
    F(A, t - .15, i % 2 ? 'dashsw' : 'dash', da, { pop: .2 }); F(B, t - .15, 'jmove', db, { pop: .2 }); F(A, t - .015, af, da, { pop: .16 }); F(B, t - .015, bf, db, { pop: .16, shake: 1 });
    P(A, t - .15, ...A.pos.at(-1).slice(1, 3)); P(B, t - .15, ...B.pos.at(-1).slice(1, 3)); P(A, t, ax, ay, 'out'); P(B, t, bx, by, 'out');
    const ti = [.15, -.35, .5, -.1, .3, -.55][i], up = i % 2 ? -1 : 1;
    fx.arc(t - .03, V(ax + da * .5, ay + .95, .06), X(1.75 * da, ti * da), Y(.95 * up, ti * da), 2.8, 7.3, GOLD); fx.jarc(t - .01, V(bx + db * .5, by + 1, -.05), X(1.65 * db, -ti * db), Y(-.9 * up, -ti * db), 2.8, 6.9, { fleck: 6 });
    if (i % 2) fx.lance(t, p.clone().add(V(-da * 1.8, -.7 * up, 0)), p.clone().add(V(da * 2.3, .8 * up, 0)), .22, GOLD, { life: .3 }); clash(t, p, i === 4 ? 1.25 : .85, i % 2 ? { snd: JH[i % 6], col: LIME } : {}); if (!(i % 2)) { fx.jcross(t + .02, p, db, ti * .6 + .1, .75); snd(t + .02, JH[(i + 2) % 6], .55); } else fx.hline(t, V(bx, by + 1, .1), db, 7, .5);
    if (ay < .2) { dust(t, ax); fx.streak(t, V(bx, 0, 0), 2.2 + i * .2, db * -1); } snd(t - .13, 'jump', .3);
  });
  // 공중에서 내려찍기 -> 방어
  P(A, 8.06, .9, 1.4); P(B, 8.06, -1.0, 1.1); P(A, 8.24, 1.0, 0, 'in2'); P(B, 8.2, -.6, 2.6, 'out'); P(B, 8.34, -.55, 0, 'in'); F(A, 8.2, 'guard', -1, { rim: -1 }); F(B, 8.1, 'jover', 1); F(B, 8.33, 'jlunge', 1); fx.limeBurst(8.34, V(.9, 0, 0), 1.3); snd(8.34, 'z3_2-2', 1); snd(8.33, 'z1_1', .9);
  fx.jarc(8.3, V(-.1, 1.05, .1), X(-1.9, -.2), Y(1.7, -.2, .1), -1.2, 2.9, { th: .45, life: .5 }); clash(8.34, V(.45, 1.3, .15), 1.6, { snd: '4_3-3', g: 1, col: LIME }); snd(8.34, '2_3', .5); fx.crack(8.34, V(.9, 0, 0), 2.9, LIME, 0, 3.4); fx.ring(8.34, V(.9, 0, 0), 5, LIME, .5); fx.toonRocks(8.34, V(.9, 0, 0), 28, 8, .36); fx.smoke(8.35, V(.9, 0, 0), 18, 7, 1.2, { flat: 1, col: new THREE.Color(.17, .18, .2) }); fx.rubble(8.34, V(1.2, 0, 0), 2, 1, 16);
  P(A, 8.5, 1.1, 0); P(A, 8.72, 1.5, 0, 'out'); P(B, 8.62, -.55, 0);
  // 미네의 반격, 자로의 받아치기
  F(A, 8.62, 'wind', -1); F(A, 8.78, 'high', -1); P(A, 8.78, .55, 0, 'out'); F(B, 8.76, 'jguard', 1, { shake: 1 }); P(B, 8.95, -1.5, 0, 'out'); fx.arc(8.76, V(.1, 1, .1), X(-2, .2), Y(1.1, .2), 3.0, 7.3, GOLD); fx.lance(8.8, V(1.4, .5, .1), V(-2.8, 1.6, .1), .3, GOLD); clash(8.8, V(-.6, 1.15, .1), 1.05);
  F(B, 9.08, 'jblur', 1); fx.hline(9.1, V(-1.5, 1, .1), 1, 8, .6); P(B, 9.08, -1.5, 0); P(B, 9.2, -.75, 0, 'in2'); F(B, 9.19, 'jfin', 1); P(A, 9.2, .55, 0);
  // 강타: 미네가 왼쪽으로 돌아 날아가도록 위치를 교차
  P(B, 9.201, 1.5, 0); F(B, 9.2, 'jfin', -1, { pop: .25 }); P(A, 9.201, .2, 0); F(A, 9.2, 'stagger', 1, { rot: -.35, shake: 1, pop: .25 });
  const c2 = V(.55, 1.1, .1); fx.lance(9.2, V(3.6, 2.2, .1), V(-3.4, .5, .1), .55, PEACH, { life: .5, sparks: 30 }); fx.lance(9.22, V(2.8, .3, .1), V(-2.6, 1.9, .1), .26, LIME, { life: .45 }); fx.jarc(9.19, V(1, 1.15, .05), X(-2.2, .1), Y(1.7, .1), 2.6, 7.6, { life: .6 }); snd(9.2, 'z3_1', 1); snd(9.22, 'z4_1-2', .8); fx.spike(9.2, c2, 2, LIME, { n: 70, sp: 17 }); clash(9.2, c2, 1.8, { col: LIME, snd: '2_3', g: 1 }); snd(9.2, '7_4-1', .8); WHITE.push([9.2, .4, 25]);
  P(A, 9.34, .1, .15); P(A, 9.62, -9, .75, 'lin'); F(A, 9.36, 'stagger', 1, { rot: -.6 }); fx.streak(9.36, V(-.5, 0, 0), 6, -1, 1);
  const pl = V(-9, 1.3, -.5); fx.toonRocks(9.6, pl, 60, 11, .75, { dir: V(-.7, .35, .15), col: 2.6 }); fx.smoke(9.6, pl, 26, 7, 1.7, { col: new THREE.Color(.18, .185, .2), life: 1.5 }); fx.light(9.6, pl, HOT, 20, 7); shake(9.6, .3, 5); SHOCK.push([9.6, pl, .6]); snd(9.6, '4_1-2', .9); fx.rubble(9.62, V(-9.2, 0, 0), 2.8, -1, 34);
  P(A, 9.78, -10.4, 0, 'lin'); P(A, 10.25, -12.2, 0, 'out'); F(A, 9.76, 'low', 1, { pop: .15 }); fx.sparks(9.78, V(-11.2, .05, .2), 90, 7, GOLD, { dur: .3, dir: V(.9, .5, 0), spread: .5, size: 1.3 }); dust(9.8, -10.5, 1.4); dust(9.95, -11.4, 1.2); fx.rubble(9.8, V(-10.4, 0, .1), 1.8, -1, 18); snd(9.8, '6_3-1', .5);

  // ── 4. 건물을 등진 도약과 내려찍기 (10.2–12.2)
  P(B, 10.3, 1.5, 0); F(B, 9.7, 'jidle', -1); F(B, 10.08, 'jcharge', -1, { pop: .15 }); F(B, 10.3, 'jleap', -1, { pop: .25 }); snd(10.3, 'z4_1-1', 1); fx.jdash(10.3, V(1.5, 0, 0), -1, { s: 1.2 }); fx.crack(10.3, V(1.5, 0, 0), 2, LIME, 0, 4.1); shake(10.3, .15);
  P(B, 10.8, -5.2, 5.6, 'out'); P(B, 11.3, -7.4, 6.1, 'lin'); F(B, 10.85, 'jover', -1, { pop: .08, rot: -.1 }); P(B, 11.6, -11.4, 0, 'in2'); F(B, 11.3, 'jspin', -1, { rot: .5 }); fx.aura(10.7, 11.62, t => B.at(t).add(V(0, -.2, 0)), .8, 2.6, LIME, t => .8);
  fx.flare(11.12, V(-7.45, 7.9, .2), 4, LIME, .2); snd(11.05, '5_3-1', .8); snd(10.8, 'cloth-1', .8);
  F(A, 10.9, 'kneel2', 1); F(A, 11.5, 'jump', 1, { pop: .3 }); fx.cloud(11.52, V(-12.2, 1, .1), 2.1, new THREE.Color(1, .9, .7), .5); fx.sparks(11.54, V(-12.2, 1, 0), 34, 7, GOLD);
  const c3 = V(-12, 0, 0); F(B, 11.6, 'jlunge', -1, { pop: .3 }); fx.jarc(11.58, V(-11.7, 1.5, .1), X(-2.4, .2), Y(2.1, .2), -1.4, 2.9, { life: .6 }); fx.limeBurst(11.6, c3, 1.5); snd(11.6, 'z3_2-2', 1); snd(11.6, 'zp_2', .9); fx.pillar(11.6, c3, 11, .8, LIME, 1.1); snd(11.6, '7_4-2', 1); snd(11.6, '4_1-2', .7); shake(11.6, .55, 3); SHOCK.push([11.6, V(-12, .5, 0), 1.1]); WHITE.push([11.6, .55, 18]); punch(11.6, .15, 5); fx.rubble(11.62, V(-11, 0, 0), 3.4, 1, 34, { n: 0 }); fx.rubble(11.62, V(-13, 0, 0), 3, -1, 28, { n: 0 });

  // ── 5. 순간이동 연격 (12.2–14.8)
  F(B, 12.15, 'jguard', 1); P(B, 11.62, -11.4, 0); P(B, 12.2, -11.4, 0); const CB = [ // 시각, A의 x,y, 포즈, 기울기
    [12.40, -9.8, .1, 'draw2', .1], [12.58, -13.0, .7, 'kick2', -.4], [12.74, -10.0, 1.5, 'circ2', .55], [12.90, -12.9, .1, 'ink', -.15], [13.04, -9.9, .8, 'high', .7], [13.17, -13.0, 1.2, 'fly', -.7], [13.29, -10.1, .2, 'low1', .35]];
  P(A, 11.52, -12.2, 0); P(A, 11.53, -9, 3); [[-12.6, 2.5, 1.7], [-10, 3, 1.4], [-11.6, .7, 1.2], [-9.3, 1.4, 1.5], [-13.7, 1.2, 1.3]].forEach(([x, y, s], i) => fx.cloud(12.12 + i * .1, V(x, y, i % 2 ? .4 : -.5), s, new THREE.Color(1, .93, .8), .9, i % 2 ? -1 : 1));
  CB.forEach(([t, x, y, f, ti], i) => {
    const d = Math.sign(-11.4 - x), p = V(-11.4, 1.05, .12); P(A, t - .06, x - d * 1.6, y + .3); P(A, t + .05, x + d * .35, y, 'out'); P(A, t + .1, x + d * .4, y); F(A, t - .06, 'dash', d); F(A, t - .01, f, d, { pop: .2 }); F(B, t, i % 2 ? 'jhurt' : 'jguard', d < 0 ? 1 : -1, { shake: 1, rot: i % 2 ? -.2 : 0, pop: .16 });
    P(B, t + .03, -11.4 + d * .12, 0, 'out'); fx.arc(t - .02, V(x + d * .8, y * .6 + 1, .1), X(1.8 * d, ti * d), Y(i % 2 ? -1 : 1, ti * d), 2.7, 7.2, GOLD, { fleck: 8 }); fx.lance(t, p.clone().add(X(-2.3 * d, ti * d)), p.clone().add(X(2.6 * d, ti * d)), .24, GOLD, { life: .3, sparks: 10 }); clash(t, p, i % 3 === 2 ? 1.1 : .75, { g: .65 }); if (i % 2) fx.streak(t, V(-11.4, 0, 0), 2.6, d);
  });
  // 띄우기 -> 공중 추격 -> 내려찍기
  P(A, 13.4, -13, 0); F(A, 13.36, 'dash', 1); P(A, 13.47, -12.1, 0, 'out'); F(A, 13.46, 'kick2', 1, { pop: .3 }); P(B, 13.46, -11.2, 0); F(B, 13.47, 'jevade', -1, { rot: .5, shake: 1 }); const c4 = V(-11.2, 1, .1); fx.arc(13.45, V(-11.7, 1.2, .1), X(1.3, 0), Y(2.1, 0, .1), -1.9, 2.4, GOLD, { th: .42, life: .5 }); fx.lance(13.47, V(-12.4, -.2, .1), V(-10.2, 4.8, .1), .5, GOLD, { life: .5, sparks: 30 }); clash(13.47, c4, 1.6, { snd: '4_3-1', g: 1 }); fx.dash(13.6, V(-12, 0, 0), 1, GOLD); fx.rubble(13.47, V(-11.6, 0, 0), 2.2, 1, 20);
  P(B, 13.6, -11.1, .4); P(B, 13.95, -9.4, 4.1, 'out'); P(A, 13.62, -12.1, 0); P(A, 13.93, -10.6, 4.2, 'out'); F(A, 13.62, 'fly', 1, { rot: -.6 });
  [[13.96, .4, 'spin'], [14.1, -.6, 'circ'], [14.24, .9, 'draw1']].forEach(([t, ti, f], i) => { const d = i % 2 ? -1 : 1, p = V(-9.3 + i * .15, 5.1, .1); P(A, t, p.x - d * 1.15, 4.1, 'out'); P(B, t, p.x, 4.1); F(A, t, f, d, { pop: .2 }); F(B, t, i % 2 ? 'jhurt' : 'jevade', -d, { rot: .4 + i * .35, shake: 1 }); fx.arc(t - .02, p.clone().add(V(-d * .5, 0, 0)), X(1.9 * d, ti * d), Y(1.1, ti * d), 2.7, 7.2, GOLD, { fleck: 8 }); fx.lance(t, p.clone().add(X(-2.4, ti)), p.clone().add(X(2.6, ti)), .28, GOLD, { life: .32 }); clash(t, p, 1, { g: .7 }); });
  P(A, 14.42, -10.1, 5.5, 'out'); F(A, 14.4, 'raise', 1, { rot: -.2 }); P(B, 14.52, -9, 4.1); P(A, 14.56, -9.9, 4.6, 'in2'); F(A, 14.54, 'over', 1, { pop: .25, rot: .3 }); fx.arc(14.52, V(-9.5, 5, .1), X(2.1, -.4), Y(1.9, -.4, .1), 3.2, -1.1, GOLD, { th: .45 }); clash(14.55, V(-9, 5, .1), 1.3, { snd: '4_2', g: .8 }); F(B, 14.55, 'jhurt', -1, { rot: 1.2 });
  P(B, 14.68, -7.4, 0, 'in2'); F(B, 14.68, 'jcharge', -1, { pop: .4, shake: 1 }); fx.pillar(14.68, V(-7.4, 0, 0), 9, .65, GOLD, .95); snd(14.68, '4_3-3', 1); snd(14.68, '7_4-1', .8); shake(14.68, .45, 3.5); SHOCK.push([14.68, V(-7.4, .4, 0), 1]); WHITE.push([14.68, .4, 18]); punch(14.68, .12, 5); fx.rubble(14.7, V(-7, 0, 0), 3.2, 1, 34, { n: 6 });
  P(A, 14.6, -10.2, 4.4); P(A, 15.0, -12, 0, 'in2'); F(A, 14.86, 'jump', 1); F(A, 15.0, 'kneel', 1, { pop: .15 }); dust(15, -12, 1.2); snd(15, 'cloth-3', .9); P(B, 14.9, -7.4, 0); P(B, 15.3, -4.6, 0, 'out');

  // ── 6. 각성: 붉은 하늘과 황금 기운 (15.2–16.8)
  F(B, 15.45, 'jrraise', -1, { pop: .2 }); fx.limeBurst(15.45, V(-4.6, 0, 0), .8); snd(15.44, 'zp_1', 1); snd(15.46, 'blackmyo', .8); fx.jarc(15.44, V(-4.6, 1.6, .05), X(-2, .1), Y(2.1, .1), -1.2, 5, { life: .7, lime: 0 }); fx.flare(15.5, V(-5, 3.75, .15), 5, CRIM, .4); fx.aura(15.4, 17.95, t => B.at(t), 1.15, 5.5, CRIM, t => 1.1 * sstep(15.4, 15.55, t)); fx.arcs(15.4, 16.9, V(-4.6, 0, 0), 1.7, 3.6, LIME, 46); fx.ring(15.45, V(-4.6, 0, 0), 9, CRIM, .7); fx.crack(15.45, V(-4.6, 0, 0), 3.4, LIME, 0, 5.2); fx.toonRocks(15.5, V(-4.6, 0, 0), 46, 2.6, .42, { grav: -.8, area: 3.2, life: 1.6, dur: .5 }); fx.light(15.45, V(-4.6, 1.5, 1), CRIM, 45, 2.5); snd(15.42, '4_1-2', .8); snd(15.45, 'rumble', 1); snd(15.45, 'thunder', .9); shake(15.45, .28, 2.2); fx.beams(15.45, fx.boltSegs(V(-1, 26, -9), V(-4.6, .2, 0), 2.4, { w: .13, n: 40, life: .22, fork: 1 }), CRIM, { taper: 0, int: 1.6 });
  F(A, 15.9, 'ready', 1, { pop: .06 }); fx.aura(15.95, 17.95, t => A.at(t), 1.0, 4.2, GOLD, t => .85 * sstep(15.95, 16.15, t)); fx.light(16, V(-12, 1.4, 1), GOLD, 55, 2.2); fx.ring(16, V(-12, 0, 0), 7, GOLD, .6); fx.arcs(16.0, 16.8, V(-12, 0, 0), 1.2, 2.2, GOLD, 16); snd(15.98, '4_1-1', .9); [[-13.3, 2.1, 1.6], [-10.8, 2.4, 1.4], [-11, .8, 1.1], [-13.5, .7, 1.2]].forEach(([x, y, s], i) => fx.cloud(16.02 + i * .08, V(x, y, i % 2 ? .3 : -.4), s, new THREE.Color(1, .85, .5), .7, i % 2 ? -1 : 1));
  fx.flare(16.42, V(-12 + (182 - 108) / PX, (216 - 88) / PX, .1), 4, new THREE.Color(1, .32, .05), .3); snd(16.4, '5_3-1', .9);

  // ── 7. 최후의 일격 (16.8–19.2)
  P(A, 16.84, -12, 0); P(B, 16.84, -4.6, 0); F(A, 16.84, 'dash', 1, { pop: .2 }); F(B, 16.84, 'jrrun', -1, { pop: .2 }); snd(16.88, 'z4_1-1', 1); fx.dash(16.86, V(-12, 0, 0), 1, GOLD, { s: 1.5 }); fx.jdash(16.88, V(-4.6, 0, 0), -1, { s: 1.4 }); fx.rubble(16.87, V(-12, 0, 0), 2.6, 1, 24); snd(16.85, 'jump', 1); snd(16.88, '6_2', .8); shake(16.86, .2);
  P(A, 17.2, -9.9, 0, 'out'); P(B, 17.2, -6.5, 0, 'out'); P(A, 17.92, -9.0, 0, 'lin'); P(B, 17.92, -7.55, 0, 'lin'); F(A, 17.2, 'wind', 1); F(B, 17.2, 'jrover', -1); fx.flare(17.45, V(-9.9, 1.55, .1), 3.4, new THREE.Color(1, .34, .07), .1); P(A, 18, -8.95, 0, 'in'); P(B, 18, -7.2, 0, 'in'); F(A, 17.96, 'ink', 1); F(B, 17.96, 'jrthrust', -1); fx.flare(17.62, V(-8.75, 3.4, .1), 3, CRIM, .12); snd(17.6, 'z2_1-1', .5);
  IMP.push([18, 18.07, 1], [18.07, 18.14, 2], [18.14, 18.22, 3], [18.22, 18.28, 1], [18.28, 18.33, 2]); snd(17.94, '1_1-1', 1); snd(18, '7_4-1', 1); const c5 = V(-8.3, 1.2, .1); fx.lance(18, V(-3.4, 3, .2), V(-13, -.6, .2), .5, PEACH, { life: .4 }); fx.arc(18, c5, X(2.6, .2), Y(1.6, .2), 2.6, 7.4, GOLD, { th: .4 }); snd(18, 'z3_2-1', .9);
  P(A, 18.34, -8.3, 0); P(B, 18.34, -8.3, 0); P(A, 18.5, -4.7, 0, 'snap'); P(B, 18.5, -12.0, 0, 'snap'); F(A, 18.34, 'low', 1, { pop: .25 }); F(B, 18.34, 'jrlow', -1, { pop: .2 }); fx.jarc(18.36, V(-9.6, 1.4, .3), X(-3.4, -.1), Y(2.3, -.1), 2.4, 8, { life: .9 }); fx.lance(18.38, V(-1.6, 4.6, .4), V(-14.6, -1.6, .4), .42, PEACH, { life: 1 }); fx.hline(18.36, V(-3, 1.2, .3), -1, 14, .9, .6); snd(18.36, 'z3_2-2', 1); snd(18.4, 'z1_1', .8);
  fx.pillar(18.36, V(-8.3, 0, 0), 14, 1.0, CRIM, 1.35); fx.lance(18.36, V(-1.2, 5.4, .5), V(-15.5, -2.6, .5), .55, CRIM, { life: 1.1, sparks: 60 }); fx.spike(18.36, c5, 3.4, PEACH, { n: 120, sp: 22, life: .5 }); fx.jarc(18.36, c5, X(-4.6, -.1), Y(2.4, -.1), 3, 9, { th: .4, life: .9 }); fx.smoke(18.4, V(-8.3, 0, 0), 50, 13, 2.6, { flat: 1.1, life: 2.6, drag: 2.2, col: new THREE.Color(.17, .175, .2) }); fx.toonRocks(18.38, V(-8.3, 0, 0), 70, 17, .7, { area: 2, life: 3 }); fx.ring(18.36, V(-8.3, 0, 0), 15, LIME, 1);
  snd(18.35, '7_4-2', 1); snd(18.36, '4_3-3', 1); snd(18.36, 'boom', 1); shake(18.36, .7, 2.4); SHOCK.push([18.36, c5, 1.6]); WHITE.push([18.34, .6, 13]); fx.light(18.4, V(-8.3, 2, 1), PEACH, 60, 2.6); fx.streak(18.4, V(-9, 0, 0), 4.5, -1, 1.2); fx.streak(18.4, V(-8, 0, 0), 4, 1, 1);

  // ── 8. 정적, 뒤늦은 참격, 미네의 최후 (19.2–27.4)
  snd(19.4, 'cloth-2', .7);
  [[.25, 0], [-.6, .09], [.9, .17], [-.15, .25], [1.35, .33]].forEach(([a, d], i) => { const t = 20.62 + d, p = V(-4.7, 1.05, .15); if (i % 2) fx.lance(t, p.clone().add(X(2.8, a)), p.clone().add(X(-3, a)), .26, CRIM, { life: .35, over: 1 }); else fx.jcross(t, p, -1, a, 1.05); fx.light(t, p, PEACH, 38, 8); shake(t, .1, 9); snd(t, JH[i], .7); });
  fx.spike(21, V(-4.7, 1.1, .1), 2.4, CRIM, { front: 1, n: 80, sp: 16, life: .45 }); snd(21, 'zp_1', 1); snd(21, 'z3_2-2', .7); snd(21, 'boom', .5); shake(21, .3, 4); SHOCK.push([21, V(-4.7, 1, 0), .8]); fx.streak(21, V(-4.7, 0, 0), 3.4, 1, 1); fx.crack(21, V(-4.7, 0, 0), 2.6, CRIM, 0, 4);
  F(A, 20.62, 'stagger', 1, { shake: 1, rot: -.12 }); F(A, 21.06, 'plant', 1, { pop: .25, shake: 1 }); // 칼을 짚고 버틴다
  const ember = (t, n, col, w, up) => fx.particles(t, n, (i, r) => ({ p: V(-4.7 + (r() - .5) * w, r() * .9, (r() - .5) * .3), v: V((r() - .5) * .8, up * (.4 + r()), (r() - .5) * .6), life: 1 + r() * 2, size: .02 + r() * .025, delay: r() * .9 }), { col, drag: 1, grav: -.3, stretch: .01, turb: .4, int: 1.1 });
  ember(21, 60, GOLD, 1.6, 1);
  F(B, 21.95, 'jguard', -1, { pop: .05 }); snd(21.95, 'z4_1-2', .5); F(B, 22.75, 'jidle', -1, { pop: .06 }); snd(22.72, 'z2_1-1', .8); fx.flare(22.76, V(-12, 1.62, .15), 1.1, LIME, .22); fx.ring(22.76, V(-12, 0, 0), 4, LIME, .6); // 자로가 검을 거둔다
  // 검을 거두는 소리와 함께 미네가 쓰러진다 (사망 스프라이트)
  F(A, 23.62, 'fallen', 1, { pop: .3, shake: 1 }); snd(23.6, 'cloth-3', 1); snd(23.64, 'boom', .7); snd(23.64, '5_3-1', .6); shake(23.62, .16, 5); dust(23.63, -4.7, 1.3); fx.smoke(23.64, V(-4.7, 0, 0), 14, 4, .9, { flat: 1, life: 1.6, col: new THREE.Color(.17, .17, .18) }); fx.flare(23.68, V(-4.9, 1.2, .15), 2, CRIM, .25); ember(23.66, 70, GOLD, 2, 1.1); ember(24.8, 50, GOLD, 2, 1);

  A.sort(); B.sort();

  // ── 카메라 컷: [시작, 끝, (u,t) => {p 위치, l 시선, f 화각, r 기울기}]
  const E = (k, n = 'io') => EASE[n](clamp(k)), v = (x, y, z) => V(x, y, z), off = (p, x, y, z) => p.clone().add(V(x, y, z));
  const CAMS = [
    [0, 2.2, u => ({ p: v(lerp(-2.2, .4, u), lerp(.35, .75, u), lerp(11, 8.8, u)), l: v(lerp(-1, 0, u), 2.15, 0), f: 42, r: .02 })],
    [2.2, 3.2, (u, t) => ({ p: v(-4.0 + u * .1, 1.0, lerp(3.9, 2.35, E(t < 2.72 ? u * .3 : .25 + (t - 2.72) * 3.5, 'out'))), l: v(-4.2, .98, 0), f: 38, r: lerp(.05, -.03, u) })],
    [3.2, 3.98, (u, t) => ({ p: v(4.0, 1.15, lerp(4.4, 2.3, E((t - 3.32) * 5, 'out')) - u * .15), l: v(4.25, 1.5, 0), f: 40, r: -.08 })],
    [3.98, 4.8, (u, t) => ({ p: v(-4.4 + Math.sin(u * 1.5 - .6) * 4.2, lerp(.4, 1.0, u), Math.cos(u * 1.5 - .6) * lerp(3.7, 4.6, u)), l: v(-4.2, 1.2, 0), f: 46, r: lerp(-.12, .06, u) })],
    [4.8, 5.1, (u, t) => { const p = avg(A, t); return { p: off(p, lerp(1.6, 2.6, u), -.45, lerp(4.4, 3.2, u)), l: off(p, .7, 0, 0), f: lerp(48, 58, u), r: -.1 }; }],
    [5.1, 5.56, (u, t) => { const p = avg(B, t); return { p: off(p, -2.2, -.3, 3.6), l: off(p, -.5, 0, 0), f: 54, r: .12 }; }],
    [5.56, 6.4, (u, t) => { const a = lerp(-.75, .7, E(u * 1.05, 'io')), R = lerp(4.3, 5.4, E(u * 4, 'out')) - .9 * E((t - 5.8) * 1.9); return { p: v(Math.sin(a) * R, lerp(.5, 1.5, u), Math.cos(a) * R), l: v(0, 1.1, 0), f: 44, r: lerp(.14, -.1, u) }; }],
    [6.4, 7.05, (u, t) => ({ p: v(lerp(-1.4, .6, u), .7, lerp(8, 5.6, E(u))), l: off(mid(t), 0, .1, 0), f: 42, r: -.05 })],
    [7.05, 7.32, (u, t) => ({ p: off(mid(t), 1.9, .5, 4.3 - u * .5), l: mid(t), f: 46, r: .16 })],
    [7.32, 7.73, (u, t) => ({ p: off(mid(t), -1.9, -.6, 4.6), l: off(mid(t), 0, .15, 0), f: 48, r: -.18 })],
    [7.73, 8.12, (u, t) => ({ p: v(1.4 - u * 1.6, .5, 5.4), l: off(mid(t), 0, .2, 0), f: 50, r: .12 })],
    [8.12, 8.62, (u, t) => ({ p: v(lerp(3.0, 2.1, u), lerp(2.3, .75, E(u * 2.6, 'out')), lerp(5.6, 4.0, E(u * 2.6, 'out'))), l: v(.35, 1.35, 0), f: 47, r: lerp(.2, -.05, E(u * 3, 'out')) })],
    [8.62, 9.17, (u, t) => ({ p: off(mid(t), -1.5 + u, .1, lerp(5.2, 4.1, u)), l: mid(t), f: 45, r: -.1 })],
    [9.17, 9.36, (u, t) => ({ p: v(-1.7, .55, 3.7), l: v(.3, 1.15, 0), f: lerp(58, 52, u), r: .2 })],
    [9.36, 10.24, (u, t) => { const p = avg(A, t); return { p: off(p, lerp(2.6, -1.0, E(u)), lerp(.1, -.2, u), lerp(6.4, 4.6, u)), l: off(p, lerp(-.9, .1, u), .05, 0), f: 50, r: lerp(-.12, .05, u) }; }],
    [10.24, 10.72, (u, t) => { const p = avg(B, t); return { p: v(-10.4, .4, 5.4), l: off(p, -1.5, -.2, 0), f: lerp(58, 46, u), r: .08 }; }],
    [10.72, 11.36, (u, t) => { const p = avg(B, t, 1.1); return { p: p.clone().addScaledVector(MOON, -lerp(9.5, 7.6, u)).add(V(.35, 0, 0)), l: p, f: 40, r: lerp(-.1, .07, u) }; }],
    [11.36, 11.6, (u, t) => { const p = avg(B, t); return { p: v(-13.7, .55, 4.4), l: p.lerp(V(-12, 1, 0), .35), f: 62, r: -.18 }; }],
    [11.6, 12.22, (u, t) => ({ p: v(lerp(-10.4, -9.6, u), lerp(1.5, 3.2, E(u, 'out')), lerp(6.4, 10.6, E(u, 'out'))), l: v(-12, 1.6, 0), f: 50, r: lerp(.14, .02, u) })],
    [12.22, 12.98, (u, t) => { const a = lerp(-.5, .65, u); return { p: v(-11.4 + Math.sin(a) * 5.4, lerp(1.6, .7, u), Math.cos(a) * 5.4 - u * .5), l: v(-11.4, 1.2, 0), f: 46, r: lerp(-.14, .12, u) }; }],
    [12.98, 13.44, (u, t) => { const a = lerp(.6, -.55, u); return { p: v(-11.4 + Math.sin(a) * 4.4, .55, Math.cos(a) * 4.4), l: v(-11.4, 1.15, 0), f: 48, r: lerp(.16, -.14, u) }; }],
    [13.44, 13.9, (u, t) => { const p = mid(t); return { p: v(-13.4, .35, lerp(4.4, 5.6, u)), l: p.lerp(V(-11.3, 1.4, 0), 1 - E((t - 13.58) * 6)), f: 54, r: -.16 }; }],
    [13.9, 14.55, (u, t) => ({ p: v(lerp(-7.6, -9.8, u), lerp(3.6, 5.2, u), lerp(5.0, 4.6, u)), l: off(mid(t), 0, .1, 0), f: 48, r: lerp(.16, -.12, u) })],
    [14.55, 15.22, (u, t) => ({ p: v(lerp(-10.2, -10.9, u), lerp(.9, 1.7, E(u, 'out')), lerp(5.6, 9.2, E(u * 1.4, 'out'))), l: avg(B, t).lerp(V(-8.6, 1.4, 0), E(u * 1.8)), f: 50, r: lerp(-.16, 0, u) })],
    [15.22, 15.88, (u, t) => ({ p: v(-5.8 + u * .4, .35, lerp(6.8, 4.9, E(u * 1.3, 'out'))), l: v(-4.6, 1.75, 0), f: 50, r: .1 })],
    [15.88, 16.8, (u, t) => ({ p: v(-11.5 - u * .2, lerp(.7, 1.3, u), lerp(5.6, 2.15, E((t - 15.9) * 1.6 - (t < 16.35 ? .35 : 0), 'out'))), l: v(-11.95, lerp(1.2, 1.3, u), 0), f: 42, r: lerp(-.12, .04, u) })],
    [16.8, 17.16, (u, t) => ({ p: v(-8.3, .55, lerp(9.2, 7.4, u)), l: v(-8.3, 1.4, 0), f: 54, r: 0 })],
    [17.16, 17.56, (u, t) => { const p = A.mid(t); return { p: off(p, 1.4 - u * .5, .05, 3.0 - u * .4), l: off(p, .3, .1, 0), f: 44, r: -.14 }; }],
    [17.56, 17.86, (u, t) => { const p = B.mid(t); return { p: off(p, -1.3, .1, 3.0 - u * .4), l: off(p, -.2, .3, 0), f: 44, r: .14 }; }],
    [17.86, 18.34, (u, t) => ({ p: v(-8.3, .85, lerp(5.0, 3.7, E(u * 3, 'out'))), l: v(-8.3, 1.1, 0), f: 46, r: .06 })],
    [18.34, 19.4, (u, t) => ({ p: v(lerp(-8.3, -7.2, u), lerp(1.2, 3.0, E(u, 'out')), lerp(7, 14.5, E(u, 'out'))), l: v(-8.3, lerp(1.2, 2.4, u), 0), f: 48, r: lerp(-.08, 0, u) })],
    [19.4, 20.56, (u, t) => ({ p: v(lerp(-13.2, -12.7, u), .75, lerp(4.8, 4.1, u)), l: v(lerp(-11.7, -11.8, u), 1.1, 0), f: 44, r: -.03 })],
    [20.56, 21.8, (u, t) => ({ p: v(-5.3 - u * .3, lerp(.8, .6, u), lerp(4.6, 5.4, E(u))), l: v(-4.7, lerp(1.1, 1.2, u), 0), f: 46, r: lerp(.1, -.02, u) })],
    [21.8, 23.2, (u, t) => ({ p: v(-12.2 + u * .1, .75, lerp(5, 3.8, E(u))), l: v(-11.9, 1.2, 0), f: 42, r: .02 })],
    [23.2, 25, (u, t) => ({ p: v(-4.3 - u * .25, lerp(.95, .7, E(u)), lerp(4.6, 3.5, E(u))), l: v(-4.65, lerp(.95, .62, E((t - 23.5) * 1.6)), 0), f: 42, r: -.03 })],
    [25, END, (u, t) => ({ p: v(lerp(-6.4, -7.9, E(u)), lerp(.7, 1.6, E(u)), lerp(7.4, 11.4, E(u))), l: v(lerp(-6.6, -8.2, E(u)), lerp(1.1, 2.1, E(u)), 0), f: 42, r: 0 })],
  ];
  const lightning = [[.75, 1], [.86, .6], [2.2, .25], [4.1, .3], [11.12, .5], [15.45, 1.2], [15.6, .7], [18.36, .8], [19.7, .25], [20.98, .5]];
  const state = t => {
    const b = base(t, CAMS, lightning);
    const lines = Math.max(track([[4.84, 0], [4.9, .8], [5.5, .9], [5.58, 0]], t), track([[9.36, 0], [9.4, .7], [9.7, .5], [9.9, 0]], t), track([[11.34, 0], [11.4, .8], [11.58, .8], [11.6, 0]], t), track([[16.82, 0], [16.88, .9], [17.15, .8], [17.3, .3], [17.9, .5], [17.98, 0]], t), track([[13.6, 0], [13.65, .5], [13.9, 0]], t));
    return { ...b, lines, rad: b.rad + track([[10.24, 0], [10.35, .1], [10.7, 0], [11.36, 0], [11.5, .16], [11.62, 0]], t),
      red: track([[15.3, 0], [15.6, 1], [18.34, 1], [18.6, .1], [20, 0]], t), split: track([[18.36, 0], [18.4, .055, 'out'], [18.75, .05], [18.95, 0, 'in']], t), des: track([[19.4, 0], [19.7, .55], [20.6, .55], [20.7, 0]], t), fade: Math.min(sstep(0, .5, t), 1 - sstep(END - 1.1, END - .15, t)),
      A: { glow: track([[2.7, 0], [2.85, .5], [4, .3], [4.2, .9], [5, .3], [12.2, .2], [12.4, .6], [14.8, .4], [15.9, .1], [16.1, 1.2], [18.4, .8], [19.3, 0], [20.6, 0], [20.7, .8], [21.6, .15], [23.6, .15], [23.7, .6], [25, .1]], t), hide: t > 11.6 && t < 12.34, white: Math.max(0, .8 * Math.exp(-(t - 9.2) * 14) * (t >= 9.2), t >= 20.62 && t < 21.06 ? .2 + .2 * Math.sin(t * 90) : 0), dis: 0 },
      B: { glow: track([[0, .15], [3.3, .2], [3.45, .6], [5, .5], [15.4, .3], [15.6, .7], [18.4, .8], [19.5, .3], [20.6, .3], [22.7, .3], [22.8, .8], [23.6, .35], [27, .25]], t), hide: t < .74, dis: 0, white: Math.max(...CB.map(c => t >= c[0] ? .32 * Math.exp(-(t - c[0]) * 22) : 0), t >= 13.47 ? Math.exp(-(t - 13.47) * 14) : 0, t >= 14.68 ? Math.exp(-(t - 14.68) * 12) : 0) } };
  };
  return { A, B, fx, EV, SHOCK, state, warp: WARP };
}
