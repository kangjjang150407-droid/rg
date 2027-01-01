"""미리보기 영상(엔진 화면이 아닌 모의 화면). 사용법: python3 tools/preview.py <출력.mp4> [곡] [시작 마디] [마디 수]"""
import json
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from pathlib import Path
import xml.etree.ElementTree as ET
from PIL import Image, ImageChops, ImageDraw, ImageFont
from songs import GUESTS, SONGS

MOD = Path(os.environ.get("MOD_DIR") or Path(__file__).resolve().parent.parent / "dokkaebi-night")
OUT, KEY, B0, NB = sys.argv[1], (sys.argv[2:3] or ["bangmangi"])[0], int((sys.argv[3:4] or [4])[0]), int((sys.argv[4:5] or [16])[0])
SONG = json.loads((MOD / f"data/{KEY}/{KEY}-hard.json").read_text())["song"]
ST, FPS, Z = 15000 / SONG["bpm"], 30, .6
T0 = B0 * 16 * ST
CHAR, NIGHT = SONG["player2"], SONG["stage"] == "nightmarket"
ANIM, COL = ("singLEFT", "singDOWN", "singUP", "singRIGHT"), ("#b06cff", "#35c8ff", "#5be37d", "#ff5d7c")
notes = sorted((n[0], n[1] % 4, n[2], (n[1] < 4) == s["mustHitSection"], len(n) > 3) for s in SONG["notes"] for n in s["sectionNotes"])


@lru_cache(None)
def sheet(rel, k):
    im, out = Image.open(MOD / f"images/{rel}.png").convert("RGBA"), {}
    for s in ET.parse(MOD / f"images/{rel}.xml").getroot():
        a = {q: int(v) for q, v in s.attrib.items() if q != "name"}
        f = Image.new("RGBA", (a["frameWidth"], a["frameHeight"]))
        f.paste(im.crop((a["x"], a["y"], a["x"] + a["width"], a["y"] + a["height"])), (-a["frameX"], -a["frameY"]))
        out[s.get("name")] = f.resize((round(f.width * k), round(f.height * k)), Image.BILINEAR)
    return out


@lru_cache(None)
def bg(n):
    im = Image.open(MOD / f"images/nightmarket/{n}.png").convert("RGBA")
    if not NIGHT and n != "lanterns":  # 붉은 밤
        im = ImageChops.multiply(im, Image.new("RGBA", im.size, "#c8606c"))
    return im.resize((round(im.width * Z), round(im.height * Z)), Image.BILINEAR)


@lru_cache(None)
def marker(l, hollow):
    im = Image.new("RGBA", (256, 256))
    d = ImageDraw.Draw(im)
    d.ellipse((12, 12, 244, 244), fill="#2a1840cc" if hollow else COL[l], outline=COL[l] if hollow else "#150d22", width=16)
    d.polygon([(60, 104), (132, 104), (132, 60), (204, 128), (132, 196), (132, 152), (60, 152)], fill=COL[l] if hollow else "#fff")
    return im.rotate((180, 270, 90, 0)[l], Image.BICUBIC).resize((72, 72), Image.LANCZOS)


def draw_char(put, who, me, t):
    """캐릭터를 현재 시각의 동작으로 그린다."""
    ch = json.loads((MOD / f"characters/{who}.json").read_text())
    base = json.loads((MOD / f"stages/{SONG['stage']}.json").read_text())["boyfriend" if me else "opponent"]
    last = [n for n in notes if n[3] == me and not n[4] and n[0] <= t < n[0] + n[2] + ST * 3.2]
    an = next(a for a in ch["animations"] if a["anim"] == (ANIM[last[-1][1]] if last else "idle"))
    fs = sheet(ch["image"], Z * ch["scale"])
    k, past = sum(n.startswith(an["name"]) for n in fs), t - last[-1][0] if last else (t if an["loop"] else t % (ST * 8))
    f = int(past * an["fps"] / 1000)
    put(fs[f"{an['name']}{f % k if an['loop'] else min(f, k - 1):04d}"], base[0] + ch["position"][0], base[1] + ch["position"][1], 1)


def frame(i):
    t = T0 + i * 1000 / FPS
    im = Image.new("RGBA", (1280, 720))
    follow = [s["mustHitSection"] for s in SONG["notes"]]
    b = int(t // (16 * ST)); cur, prev = follow[b], follow[max(0, b - 1)]
    e = min(1, (t / (16 * ST) - b) * 3); e = 1 - (1 - e) ** 3
    cx, cy = 560 + 220 * (prev + (cur - prev) * e), 470

    def put(s, x, y, sc):
        im.alpha_composite(s, (0, 0), (0, 0)) if s is None else im.paste(s, (round(640 + (x - 640 - (cx - 640) * sc) * Z), round(360 + (y - 360 - (cy - 360) * sc) * Z)), s)
    for n, y, sc in (("sky", -460, .15), ("roofs", 0, .5), ("stalls", -25, .85), ("ground", 745, 1)):
        put(bg(n), -640, y, sc)
    for k, (x, y) in enumerate(((-60, 330), (620, 250), (1290, 340))):
        put(sheet("nightmarket/wisp", Z)[f"wisp{(i // 3 + k) % 4:04d}"], x, y, .9)
    draw_char(put, CHAR, False, t)
    if (MOD / f"characters/{SONG['player1']}.json").exists():
        draw_char(put, SONG["player1"], True, t)
    put(bg("lanterns"), -640, -330, 1.2)
    d = ImageDraw.Draw(im)
    f = lambda s: ImageFont.truetype(str(MOD / "fonts/BlackHanSans.ttf"), s)
    lane = lambda l, me: (720 if me else 90) + l * 112
    for me in (0, 1):
        for l in range(4):
            hit = any(n[1] == l and n[3] == me and not n[4] and 0 <= t - n[0] < max(110, n[2]) for n in notes)
            im.alpha_composite(marker(l, not hit), (lane(l, me), 40))
    v = .45 * SONG["speed"]
    for n, l, sus, me, fire in notes:
        y = 40 + (n - t) * v
        if y > 720 or n + sus < t or (fire and y < -100):
            continue
        if sus:
            d.rounded_rectangle((lane(l, me) + 24, max(76, y + 36), lane(l, me) + 48, y + 36 + sus * v), 12, fill=COL[l], outline="#150d22", width=3)
        if n >= t or fire:
            m = sheet("dokkaebi/firenote", .7)[("purple", "blue", "green", "red")[l] + f"{i // 2 % 4:04d}"] if fire else marker(l, False)
            im.alpha_composite(m, (lane(l, me) + 36 - m.width // 2, max(0, round(y + 36 - m.height / 2))))
    d.text((24, 672), {**SONGS, **GUESTS}[KEY]["korean"], font=f(34), fill="#ffcf4a", stroke_width=4, stroke_fill="#150d22")
    d.text((1256, 680), "모드 미리보기 · 실제 게임 화면 아님", font=f(22), fill="#fff", stroke_width=3, stroke_fill="#150d22", anchor="ra")
    return im.convert("RGB").tobytes()


if __name__ == "__main__":
    dur, a = NB * 16 * ST / 1000, MOD / f"songs/{KEY}"
    ss = ["-ss", f"{T0 / 1000}", "-t", f"{dur}"]
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "1280x720", "-r", str(FPS), "-i", "-", *ss, "-i", str(a / "Inst.ogg"), *ss, "-i", str(a / "Voices.ogg"),
                          "-filter_complex", "[1:a][2:a]amix=2:normalize=0,alimiter=limit=0.95[a]", "-map", "0:v", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", OUT], stdin=subprocess.PIPE)
    with ProcessPoolExecutor() as pool:
        for raw in pool.map(frame, range(int(dur * FPS)), chunksize=10):
            p.stdin.write(raw)
    p.stdin.close()
    sys.exit(p.wait())
