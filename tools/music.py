"""numpy만으로 반주와 목소리를 합성한다(외부 샘플 없음)."""
import subprocess
import numpy as np
from songs import layout

SR = 44100
VOWELS = [(330, 2250, 2900), (360, 800, 2400), (760, 1250, 2600), (470, 900, 2500)]  # 이, 우, 아, 오


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def env(n, a, d, s=0.0, r=0.02):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * (s + (1 - s) * np.exp(-t / d))
    k = min(n, int(r * SR))
    e[n - k:] *= np.linspace(1, 0, k)
    return e


def saw(f, n, harm=24, tilt=1.0):
    ph = 2 * np.pi * np.cumsum(np.broadcast_to(f, n)) / SR
    top = int(min(harm, SR / 2.3 / np.max(f)))
    return sum(np.sin(k * ph) / k ** tilt for k in range(1, top + 1))


def add(buf, at, x, pan=0.0):
    i = int(at * SR)
    x = x[:max(0, len(buf) - i)]
    buf[i:i + len(x), 0] += x * np.sqrt((1 - pan) / 2) * 1.414
    buf[i:i + len(x), 1] += x * np.sqrt((1 + pan) / 2) * 1.414


def pluck(f, dur, rng):
    """가야금 느낌의 뜯는 소리(카플러스-스트롱)."""
    n, p = int(dur * SR), int(SR / f)
    b = rng.uniform(-1, 1, p)
    b = (b + np.roll(b, 1)) / 2
    out = np.empty(n + p)
    for i in range(0, n, p):
        out[i:i + p] = b
        b = 0.994 * (0.6 * b + 0.4 * np.roll(b, 1))
    return out[:n] * env(n, 0.001, dur * 0.6)


def drums(rng):
    t = np.arange(int(.35 * SR)) / SR
    nz = lambda d: rng.normal(size=int(d * SR))
    hp = lambda x: np.diff(x, prepend=0)
    kick = np.sin(2 * np.pi * (48 * t + 11 * (1 - np.exp(-t * 32)))) * np.exp(-t * 11)
    sn = nz(.22)
    snare = hp(sn) * .45 * env(len(sn), .001, .06) + np.sin(2 * np.pi * 190 * t[:len(sn)]) * .55 * env(len(sn), .001, .05)
    h = hp(hp(nz(.06)))
    hat = h * .16 * env(len(h), .001, .014)
    # 꽹과리: 어긋난 배음의 쇳소리, 장구: 음높이가 떨어지는 북
    gt = np.arange(int(.7 * SR)) / SR
    gong = sum(np.sin(2 * np.pi * f * gt + i) * np.exp(-gt * (5 + i)) for i, f in enumerate((612, 941, 1407, 1893, 2671, 3377))) * .16
    jang = np.sin(2 * np.pi * (165 * t + 3 * (1 - np.exp(-t * 40)))) * np.exp(-t * 17) * .8
    jang[:600] += rng.normal(size=600) * .25 * np.linspace(1, 0, 600)
    return dict(kick=np.tanh(kick * 1.8), snare=snare, hat=hat, gong=gong, jang=jang)


def voice(midi, dur, lane, low):
    """포먼트 합성 목소리. 방향마다 모음이 다르다."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    bend = -1.6 * np.exp(-t * 45) + .22 * np.sin(2 * np.pi * 6 * t) * np.clip((t - .14) * 6, 0, 1)
    f = hz(midi + bend)
    ph = 2 * np.pi * np.cumsum(f) / SR
    shift = .86 if low else 1.14
    x = np.zeros(n)
    f0 = hz(midi)
    for k in range(1, int(min(40, 7000 / f0)) + 1):
        fr = k * f0
        g = sum(a / (1 + ((fr - c * shift) / (bw * shift)) ** 2) for c, a, bw in zip(VOWELS[lane], (1, .62, .3), (110, 150, 240)))
        x += np.sin(k * ph) * (g + .05) / k ** .35
    if low:  # 깨비는 한 옥타브 아래를 섞어 걸걸하게
        x = np.tanh(x * 1.5) + .35 * np.sin(ph / 2)
    x /= np.sqrt(np.mean(x ** 2)) + 1e-6
    return x * .2 * env(n, .008, .5, .75, .035)


def echo(buf, d, g=.22):
    k, out = int(d * SR), buf.copy()
    for i in (1, 2, 3):
        out[k * i:, ::(-1 if i % 2 else 1)] += buf[:-k * i] * g ** i
    return out


def pitch(song, deg):
    s = song["scale"]
    return song["root"] + 12 * (deg // len(s)) + s[deg % len(s)]


def render(song, lanes):
    """lanes[(마디, 칸)] = 방향. 반주/플레이어/깨비 세 트랙을 돌려준다."""
    rng = np.random.default_rng(song["seed"])
    bars, st = layout(song), 60 / song["bpm"] / 4
    N = int((len(bars) * 16 * st + 1.5) * SR)
    inst, vp, vo, lead = (np.zeros((N, 2)) for _ in range(4))
    D, duck = drums(rng), np.ones(N)
    when = lambda b, s: (b * 16 + s + (song["swing"] * 2 if s % 2 else 0)) * st
    for b, bar in enumerate(bars):
        lv, root, last = bar["level"], song["root"] + bar["chord"], b % 4 == 3
        for s in range(16):
            t = when(b, s)
            if lv >= 2 and (s in (0, 8) or (s == 10 and b % 2) or (lv >= 3 and s in (4, 12))) or (lv < 2 and s == 0):
                add(inst, t, D["kick"] * .62)
                i = int(t * SR); m = min(N - i, int(.16 * SR))
                duck[i:i + m] = np.minimum(duck[i:i + m], np.linspace(.45, 1, m))
            if lv >= 2 and s in (4, 12) or (lv >= 2 and last and s in (13, 14, 15)):
                add(inst, t, D["snare"] * .55)
            if lv >= 1 and (s % 2 == 0 or lv >= 4):
                add(inst, t, D["hat"] * (.9 if s % 4 == 2 else .5), .3)
            if s in (0, 3, 6, 8, 11, 14) and lv != 3:
                add(inst, t, D["jang"] * (.5 if s in (0, 8) else .32), -.35)
            # 베이스
            if lv >= 1 and s in ((0, 3, 6, 8, 11, 14) if lv < 3 else (0, 2, 4, 6, 8, 10, 12, 14)):
                n = int(st * 1.9 * SR)
                f = hz(root - 12 + (12 if s in (6, 14) else 0) + (12 if root < 36 else 0))
                add(lead, t, np.tanh(saw(f, n, 9, 1.3) * 1.2) * env(n, .004, .18, .3) * .30)
            # 가야금 아르페지오
            if s % 2 == 0:
                deg = [5, 7, 8, 10, 8, 7, 9, 7][(s // 2 + b) % 8]
                add(inst, t, pluck(hz(pitch(song, deg) + 12), .5, rng) * (.26 if bar["who"] == "i" else .13), .45 if s % 4 else -.45)
        if b % 4 == 0:
            add(inst, when(b, 0), D["gong"] * .55, .2)
        # 화음 패드
        n = int(16 * st * SR)
        fifth = [0, 7, 12] + ([15] if bar["chord"] in (0,) else [16])
        for k, iv in enumerate(fifth):
            for det in (-.07, .07):
                add(lead, when(b, 0), saw(hz(root + 12 + iv + det), n, 7, 1.7) * env(n, .05, 3, .8, .08) * .028, (k - 1.5) / 2.5)
        for s, deg, ln in bar["notes"]:
            m, dur, lane = pitch(song, deg) + 12, st * (ln * .96 if ln > 1 else 1.25), lanes[b, s]
            if bar["who"] in "ob":
                add(vo, when(b, s), voice(m, dur, lane, True) * .8, -.12)
            if bar["who"] in "pb":
                add(vp, when(b, s), voice(m + 12, dur, lane, False) * .8, .12)
        # 간주에서는 첫 악구를 가야금이 연주
        if bar["who"] == "i" and lv:
            for s, deg, ln in layout({**song, "plan": [("o", "A", 1)]})[b % 4]["notes"]:
                add(inst, when(b, s), pluck(hz(pitch(song, deg) + 24), .7, rng) * .4)
    inst += lead * duck[:, None]
    inst = np.tanh(echo(inst, st * 3, .2) * .95) * .8
    vp, vo = (np.tanh(echo(v, st * 3, .2) * 1.15) * .8 for v in (vp, vo))
    return inst, vp, vo


def save(path, x):
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-",
                    "-c:a", "libvorbis", "-q:a", "5", str(path)], input=pcm, check=True)
