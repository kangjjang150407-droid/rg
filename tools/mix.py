"""사운드 믹스: 제공된 SFX를 연출 신호(events.json)에 맞춰 배치하고, 저음 드론과 북 박자를 합성해 더한다.
사용법: python3 tools/mix.py <events.json> <SFX 폴더> <출력.wav>"""
import sys, json, glob, subprocess
import numpy as np
SR = 48000; J = json.load(open(sys.argv[1])); N = int((J["end"] + .3) * SR); rng = np.random.default_rng(4)
fx = np.zeros((N, 2)); bed = np.zeros((N, 2)); cache = {}
def sample(n):
    if n not in cache:
        pat = {"jump": "human_jump", "cloth-1": "human_cloth-1", "cloth-2": "human_cloth-2", "cloth-3": "human_cloth-3"}.get(n) or ("blackmyo_1_1-1" if n == "blackmyo" else "zilu_" + n[1:] if n[0] == "z" else "kuroboss_" + n)
        f = glob.glob(f"{sys.argv[2]}/*-{pat}.ogg"); assert f, n
        r = subprocess.run(["ffmpeg", "-v", "error", "-i", f[0], "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        a = np.frombuffer(r, np.float32).reshape(-1, 2).astype(float); a = a / np.abs(a).max()
        i = np.argmax(np.abs(a).max(1) > .12); cache[n] = a[max(0, i - 96):]  # 앞 공백 제거로 타격 시점을 맞춘다
    return cache[n]
def put(b, t, a, g):
    i = int(t * SR); a = a if a.ndim == 2 else np.stack([a, a], 1)
    if i < 0 or i >= N: return
    n = min(len(a), N - i); b[i:i + n] += a[:n] * g
def lp(x, f):  # FFT 저역 통과
    X = np.fft.rfft(x, axis=0); w = 1 / (1 + (np.fft.rfftfreq(len(x), 1 / SR) / f) ** 4); return np.fft.irfft(X * (w[:, None] if x.ndim == 2 else w), len(x), axis=0)
T = lambda d: np.arange(int(d * SR)) / SR
def boom(d=2.6): t = T(d); return np.sin(2 * np.pi * (34 * t + 14 * (1 - np.exp(-t * 9)) )) * np.exp(-t * 1.9) + .5 * lp(rng.normal(size=len(t)), 160) * np.exp(-t * 3) * 6
def thunder(): t = T(3.4); return lp(rng.normal(size=len(t)), 240) * 7 * (np.exp(-t * 1.6) + .6 * np.exp(-((t - .5) * 5) ** 2)) * np.minimum(1, t * 60)
def rumble(): t = T(1.6); return lp(rng.normal(size=len(t)), 110) * 9 * np.sin(np.pi * t / 1.6) ** .7
def taiko(p=1): t = T(.7); return np.sin(2 * np.pi * (58 * p * t + 3.2 * (1 - np.exp(-t * 28)))) * np.exp(-t * 7.5) + .16 * rng.normal(size=len(t)) * np.exp(-t * 60)
def hat(): t = T(.08); x = rng.normal(size=len(t)); return (x - lp(x, 6000)) * np.exp(-t * 60)
SYN = {"thunder": (thunder(), .5), "rumble": (rumble(), .4), "boom": (boom(), .85)}
for e in J["ev"]:
    if e["n"] in SYN: a, k = SYN[e["n"]]; put(fx, e["t"], a / np.abs(a).max(), e["g"] * k)
    else: put(fx, e["t"], sample(e["n"]), e["g"] * .62)
    if e["g"] >= .95 and e["n"][0] in "2467": put(fx, e["t"], boom(1.5), .3)
# 음악 바탕: 150bpm. 편집 구간마다 원래 연출의 시간축으로 바꿔 세기를 정하고, 정적 구간에서는 북이 멈춘다
C = J["clips"]; ENV = [([0, 1.5, 4.8, 5.6, 9.2, 10.6, 11.3, 11.6, 14.8, 15.3, 16.8, 17.2, 17.95, 18, 18.35, 19.4, 20.6, 21, 22.8, 23.6, 24, 27.4], [0, .5, .8, 1, 1, .7, .35, 1, .9, 1, 1.1, .5, .9, 0, 1, .3, .3, .6, .3, .2, .6, 0]),
    ([0, 1.1, 1.5, 2, 2.1, 6.75, 6.85, 7.35, 9.7, 9.8, 10.46, 11, 11.3, 13.5, 13.7, 13.95, 18.8, 18.9, 19.3, 20, 22], [.5, .7, .3, .3, 1, 1, .45, 1, .95, .6, 1, .8, 1.1, 1.1, .6, 1.1, 1.15, .5, 1.1, .4, 1])]
ON = [[(4.8, 9.2), (11.6, 14.8), (15.4, 17.2)], [(2.1, 6.75), (7.35, 9.7), (11.3, 13.5), (13.95, 15.45), (16.1, 18.8)]]
def clip(s): c = [c for c in C if s >= c["s"]][-1]; return c["f"], c["a"] + s - c["s"]
t = np.arange(N) / SR; env = np.zeros(N)
for c in C: m = t >= c["s"]; env[m] = np.interp(c["a"] + t[m] - c["s"], *ENV[c["f"]])
env = np.convolve(env, np.ones(960) / 960, "same")
dr = sum(np.sin(2 * np.pi * f * t + np.sin(2 * np.pi * .3 * t) * d) * a for f, d, a in [(36.7, .6, .5), (55, 1.1, .3), (73.4, 1.7, .22), (110.2, 2.3, .07), (116.5, 2.9, .05)]); bed += (dr * env * .16)[:, None]
for k in range(int(J["end"] * 10)):
    s = k * .1; b = k % 16; f, u = clip(s + 1e-6)
    if any(p <= u < q for p, q in ON[f]):
        if b in (0, 6, 8, 14) or ((f or u > 12) and b in (3, 11)): put(bed, s, taiko(1 if b in (0, 8) else 1.35), .42 if b in (0, 8) else .27)
        if b % 2 == 0: put(bed, s, hat(), .055 if b % 4 else .09)
    elif f == 0 and .7 < u < 4.8 and k % 8 == 0: put(bed, s, taiko(.85), .22 + u * .03)
    elif f == 0 and 17.2 <= u < 17.95 and k % 3 == 0: put(bed, s, taiko(.8), .34)  # 심장 박동
    elif f == 1 and u > 19.9 and k % 5 == 0: put(bed, s, taiko(.8), .2 + (u - 19.9) * .08)  # 숨 고르기에서 점점 커지는 박동
    elif f == 0 and 19.6 < u < 20.6 and k % 10 == 0: put(bed, s, taiko(.7), .25)
def at(f, u): return next(c["s"] + u - c["a"] for c in C if c["f"] == f and c["a"] <= u < c["b"])
for f, a, b in [(0, 3.9, 4.86), (0, 11.0, 11.6), (0, 17.2, 17.96), (0, 20.2, 20.62), (1, .5, 1.15), (1, 6.85, 7.34), (1, 9.85, 10.46), (1, 13.3, 13.95), (1, 18.85, 19.3), (1, 21.1, 21.98)]:  # 상승음
    n = int((b - a) * SR); u = np.arange(n) / n; x = rng.normal(size=n); x = (x - lp(x, 900)) * u ** 3; put(bed, at(f, a), x, .12); put(bed, at(f, a), np.sin(2 * np.pi * np.cumsum(120 + 500 * u ** 2) / SR) * u ** 3, .07)
# 공간감: 지수 감쇠 잔향
ir = rng.normal(size=(int(1.7 * SR), 2)) * np.exp(-T(1.7) * 4.2)[:, None]; ir = lp(ir, 4500); ir[:int(.018 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0)); L = 1 << int(np.ceil(np.log2(N + len(ir))))
wet = np.fft.irfft(np.fft.rfft(fx, L, axis=0) * np.fft.rfft(ir, L, axis=0), L, axis=0)[:N]
m = fx + wet * .2 + bed; q = int(at(0, 18.0) * SR); w = int(.33 * SR); m[q:q + w] *= np.linspace(1, .25, w)[:, None]
pk = np.maximum.reduceat(np.abs(m).max(1), np.arange(0, N, 480)); g = 1 / np.maximum(1, pk / .8) ; g = np.minimum(g, np.minimum(np.roll(g, -1), np.roll(g, 1))); gs = np.interp(np.arange(N), np.arange(len(g)) * 480 + 240, g)
m = np.tanh(m * gs[:, None] * 1.15) ; m *= .93 / np.abs(m).max(); m[-int(.4 * SR):] *= np.linspace(1, 0, int(.4 * SR))[:, None]
print("최대", np.abs(m).max().round(3), "RMS", np.sqrt((m ** 2).mean()).round(3), "신호", len(J["ev"]))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", sys.argv[3]], input=m.astype(np.float32).tobytes(), check=True)
