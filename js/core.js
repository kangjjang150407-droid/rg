// 공용 수학/노이즈/타임라인 도구
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// 시드 고정 난수: 언제 재생해도 같은 장면이 나온다
function makeRng(s) {
  return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const hash1 = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise1 = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash1(i), hash1(i + 1), u) * 2 - 1; };

const EASE = {
  lin: k => k,
  in: k => k * k * k,
  in2: k => k * k,
  out: k => 1 - Math.pow(1 - k, 3),
  io: k => k * k * (3 - 2 * k),
  snap: k => 1 - Math.pow(1 - k, 6),
  hold: k => 0,
};

// 시간 왜곡: 화면 시간 t -> 물리 시간 W(t). 히트스톱과 슬로모션이 파티클·천에 적용된다
class TimeWarp {
  constructor(keys, end) {
    this.keys = keys; this.dt = 1 / 480; this.n = Math.ceil(end / this.dt) + 2; this.tab = new Float32Array(this.n);
    let s = 0;
    for (let i = 0; i < this.n; i++) { this.tab[i] = s; s += this.rate(i * this.dt) * this.dt; }
  }
  rate(t) {
    const k = this.keys; if (t <= k[0][0]) return k[0][1];
    for (let i = 1; i < k.length; i++) if (t < k[i][0]) return lerp(k[i - 1][1], k[i][1], (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
    return k[k.length - 1][1];
  }
  at(t) { const x = clamp(t / this.dt, 0, this.n - 1.001), i = x | 0; return lerp(this.tab[i], this.tab[i + 1], x - i); }
}

// 스칼라 키프레임 트랙 [[t,v,ease],...]
function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const a = keys[i - 1], b = keys[i]; return lerp(a[1], b[1], EASE[b[2] || 'io']((t - a[0]) / (b[0] - a[0])));
  }
  return keys[keys.length - 1][1];
}

// 타일링 fbm 노이즈 텍스처 (R: 부드러운 fbm, G: 능선형, B: 세포형, A: 고주파)
function makeNoiseTexture(N = 512) {
  const rng = makeRng(7), lat = {};
  const grid = p => lat[p] || (lat[p] = Float32Array.from({ length: p * p }, rng));
  const vn = (x, y, p) => {
    const g = grid(p), X = x * p, Y = y * p, i = Math.floor(X), j = Math.floor(Y), fx = X - i, fy = Y - j;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = i % p, b = (i + 1) % p, c = (j % p) * p, d = ((j + 1) % p) * p;
    return lerp(lerp(g[a + c], g[b + c], u), lerp(g[a + d], g[b + d], u), v);
  };
  const C = 12, pts = []; for (let i = 0; i < C * C; i++) pts.push([rng(), rng()]);
  const cell = (x, y) => {
    const X = x * C, Y = y * C, i = Math.floor(X), j = Math.floor(Y); let a = 9, b = 9;
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
      const p = pts[((i + dx + C) % C) + ((j + dy + C) % C) * C], d = Math.hypot(i + dx + p[0] - X, j + dy + p[1] - Y);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return b - a;
  };
  const D = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let f = 0, r = 0, a = .5, h = 0;
    for (let o = 0, p = 4; o < 7; o++, p *= 2) { const n = vn(u, v, p); f += n * a; r += (1 - Math.abs(n * 2 - 1)) * a; if (o > 2) h += n * a * 6; a *= .5; }
    const k = (x + y * N) * 4;
    D[k] = clamp((f - .22) * 1.8) * 255; D[k + 1] = clamp(r * r * 1.1) * 255; D[k + 2] = clamp(cell(u, v)) * 255; D[k + 3] = clamp((h / 1.5 - .24) * 4.2 + .5) * 255;
  }
  const t = new THREE.DataTexture(D, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

// 모든 셰이더가 공유하는 유니폼
const U = { uT: { value: 0 }, uTime: { value: 0 }, uNoise: { value: null }, uFlash: { value: 0 }, uRed: { value: 0 }, uRimDir: { value: V(0, .3, -1) } };
const MOON = V(.1, .3, -1).normalize();
const BLUE = new THREE.Color(.18, .55, 1.0), RED = new THREE.Color(1.0, .13, .04), HOT = new THREE.Color(1.0, .36, .07);
