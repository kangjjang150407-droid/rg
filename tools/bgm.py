"""받은 음악에 맞춰 채보를 만들고 배경을 교체한다(음악은 앞부분 여백만 자르고, 배경은 그대로 쓴다).
MOD_DIR=<복사본> python3 tools/bgm.py <음악> <배경> <BPM> <첫 박(초)>"""
import json
import os
import random
import subprocess
import sys
from PIL import Image
import numpy as np

assert os.environ.get("MOD_DIR"), "MOD_DIR에 모드 복사본 경로를 지정하세요."
music_file, bg, bpm, start = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
sys.argv = sys.argv[:1]
import build  # noqa: E402

KEY, TITLE, NAME, SR, HOP, NFFT = "brand-director", "Brand Director", "rouge", 22050, 128, 1024
STEP = 60 / bpm / 4


def analyse(path):
    """16분음표 칸마다 소리의 세기, 대표 음높이, 이어짐을 구한다."""
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    y = np.pad(np.frombuffer(raw, "<f4"), (NFFT // 2, NFFT))
    frames = np.lib.stride_tricks.sliding_window_view(y, NFFT)[::HOP]
    mag = np.abs(np.fft.rfft(frames * np.hanning(NFFT).astype("f4"), axis=1)).astype("f4")
    f = np.fft.rfftfreq(NFFT, 1 / SR)
    db = np.log1p(mag * 20)
    flux = np.maximum(0, np.diff(db, axis=0, prepend=db[:1]))
    # 드럼 저음, 가락, 타격 고음을 고르게 섞는다.
    nov = sum(w * flux[:, (f >= a) & (f < b)].mean(1) for a, b, w in ((40, 160, .7), (250, 2500, 1.3), (2500, 9000, .6)))
    mel = (f >= 250) & (f < 2200)
    n = int(len(y) / SR / STEP / 16) * 16
    at = lambda s: int(round(s * STEP * SR / HOP))
    power = np.array([nov[max(0, at(s) - 3):at(s) + 6].max() for s in range(n)])
    pitch = np.array([12 * np.log2(f[mel][mag[at(s) + 3:at(s + 1) + 1][:, mel].mean(0).argmax()] / 440) for s in range(n)])
    loud = np.array([mag[at(s):at(s + 1)][:, mel].mean() for s in range(n)])
    return power, pitch, loud


def pick(power, loud):
    """마디마다 가장 또렷한 칸을 고른다. 난이도가 올라가면 같은 노트에 더 얹는다."""
    bars = len(power) // 16
    heat = np.array([power[b * 16:b * 16 + 16].mean() for b in range(bars)])
    heat = (np.argsort(np.argsort(heat)) / max(1, bars - 1))  # 0(잔잔)~1(격렬)
    w = np.array([1.35, .72, 1.08, .74, 1.2, .72, 1.08, .74, 1.28, .72, 1.08, .74, 1.2, .72, 1.08, .76])
    out = []
    for base, span in ((3, 1.6), (5.2, 2.6), (7.2, 4)):
        keep = set()
        for b in range(bars):
            p = power[b * 16:b * 16 + 16] * w
            k = round(base + span * heat[b])
            for s in np.argsort(-p)[:k]:
                if p[s] > .55 * np.median(p) and not (base == 3 and s % 2):
                    keep.add(b * 16 + int(s))
        out.append(keep)
    return out, heat


def lanes_for(steps, pitch):
    """음높이가 오르면 오른쪽, 내리면 왼쪽. 빠른 연타가 한 줄에 몰리지 않게 한다."""
    rng, res, prev, last = random.Random(158), {}, 1, None
    for s in sorted(steps):
        gap = s - last if last is not None else 99
        up = pitch[s] - (pitch[last] if last is not None else 0)
        if abs(up) < .6 and gap >= 2 and rng.random() < .5:
            lane = prev
        else:
            opts = [k for k in range(4) if k != prev and (up == 0 or (k > prev) == (up > 0))] or [k for k in range(4) if k != prev]
            lane = min(opts, key=lambda k: abs(k - prev) + rng.random() * 1.6)
        res[s] = prev = lane
        last = s
    return res


def main():
    dst = build.MOD / f"songs/{KEY}/Inst.ogg"
    dst.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(start), "-i", music_file, "-map", "0:a", "-map_metadata", "-1", "-af", "volume=-4dB,alimiter=limit=0.89:level=false", "-ar", "44100", "-c:a", "libvorbis", "-q:a", "6", str(dst)], check=True)
    power, pitch, loud = analyse(dst)
    picks, heat = pick(power, loud)
    lanes = lanes_for(picks[2], pitch)
    bars = len(power) // 16
    who = lambda b: "b" if b >= bars - 7 else ("o" if (b // 4) % 2 == 0 else "p")  # 4마디씩 주고받고 마지막은 함께
    st = STEP * 1000
    for d, keep in enumerate(picks):
        order = sorted(keep)
        nxt = {a: b for a, b in zip(order, order[1:])}
        sections = [dict(sectionNotes=[], sectionBeats=4, lengthInSteps=16, mustHitSection=who(b) != "o", typeOfSection=0, gfSection=False, altAnim=False, changeBPM=False, bpm=bpm) for b in range(bars)]
        for s in order:
            if s < 2 or s >= bars * 16 - 4:
                continue
            b, gap, hold = s // 16, nxt.get(s, s + 4) - s, 0
            # 다음 노트까지 비어 있고 소리가 이어지면 길게 끈다.
            room = min(gap - 1, 7, (b // 4 + 1) * 64 - s - 1)
            if room >= 3 and loud[s + 1:s + room].min(initial=9e9) > .55 * loud[s]:
                hold = room - 1
            row = [(lanes[s], hold)]
            if d == 2 and heat[b] > .55 and s % 16 in (0, 8) and power[s] > np.median(power[b * 16:b * 16 + 16]) * 1.25:
                row.append(((lanes[s] + 2) % 4, 0))
            for lane, h in row:
                n = [round(s * st, 3), lane, round(h * st, 3)]
                sections[b]["sectionNotes"].append(n)
                if who(b) == "b":
                    sections[b]["sectionNotes"].append([n[0], lane + 4, n[2]])
        # 동시치기가 앞뒤의 같은 줄 노트와 겹치면 뺀다.
        last = {}
        for sec in sections:
            good = []
            for n in sorted(sec["sectionNotes"], key=lambda n: n[0]):
                k = (n[1] < 4) == sec["mustHitSection"], n[1] % 4
                if n[0] > last.get(k, -1) + 30:
                    good.append(n)
                    last[k] = n[0] + n[2]
            sec["sectionNotes"] = good
        ev = [[round(b * 16 * st, 3), [["Add Camera Zoom", "0.025", "0.02"]]] for b in range(bars) if heat[b] > .5]
        old = json.loads((build.MOD / "data/seonhong/seonhong.json").read_text())["song"]
        build.dump(f"data/{KEY}/{KEY}{['-easy', '', '-hard'][d]}.json", {"song": {**old, "song": TITLE, "bpm": bpm, "speed": (2.0, 2.5, 2.9)[d], "needsVoices": False, "notes": sections, "events": ev}})
    out = build.MOD / f"images/{NAME}/bg.png"
    out.parent.mkdir(exist_ok=True)
    Image.open(bg).convert("RGB").save(out)
    wk = json.loads((build.MOD / f"weeks/{NAME}.json").read_text(encoding="utf-8"))
    wk["songs"] = [[TITLE, NAME, [200, 20, 50]], ["Seonhong", NAME, [178, 34, 34]]]
    build.dump(f"weeks/{NAME}.json", wk)
    # 무대 스크립트: 야시장 층 대신 받은 배경 한 장을 쓴다.
    lua = (build.MOD / f"stages/{NAME}.lua").read_text(encoding="utf-8")
    if "rouge/bg" not in lua:
        a, z = lua.index("local function layer"), lua.index("function onCreatePost()")
        lua = lua[:a] + f"function onCreate()\n\tmakeLuaSprite('bg', '{NAME}/bg', -620, -260)\n\tscaleObject('bg', 2, 2)\n\taddLuaSprite('bg', false)\nend\n\n" + lua[z:]
        a = lua.index("\tfor _, tag in ipairs({ 'sky'")
        lua = lua[:a] + lua[lua.index("\tend\n", a) + 5:]
        a = lua.index("function onUpdate()")
        lua = lua[:a] + lua[lua.index("-- 간주마다", a):]
        lua = "\n".join(x for x in lua.split("\n") if not x.startswith("local WISPS")).replace("seonhong = '선홍' }", "seonhong = '선홍', ['brand director'] = '브랜드 디렉터' }")
        q = [b * 16 for b in (0, 40, 88, 128)]
        lua = lua.replace("\nfunction onStepHit()", f"if songName == '{TITLE}' then\n\tLINES = {{ [{q[0] + 1}] = 1, [{q[1]}] = 2, [{q[2]}] = 3, [{q[3]}] = 4 }}\nend\n\nfunction onStepHit()")
        (build.MOD / f"stages/{NAME}.lua").write_text(lua, encoding="utf-8")
    for s, z in ((NAME, .62), ("nightmarket", .7)):  # 큰 캐릭터 둘이 함께 들어오도록
        j = json.loads((build.MOD / f"stages/{s}.json").read_text())
        j["defaultZoom"] = z
        build.dump(f"stages/{s}.json", j)
    print(f"{TITLE}: {bars}마디, 노트 {[len(p) for p in picks]}")


if __name__ == "__main__":
    main()
