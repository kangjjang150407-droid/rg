"""모드 빌드: 스프라이트 시트, 음악, 채보, 설정 파일. 사용법: python3 tools/build.py <art.js 프레임 폴더>"""
import json
import os
import random
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image
import xml.etree.ElementTree as ET
import music
from songs import GUESTS, SONGS, layout

MOD = Path(os.environ.get("MOD_DIR") or Path(__file__).resolve().parent.parent / "dokkaebi-night")
FR = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".")
FIRE = "Dokkaebi Fire Note"


def dump(rel, data):
    p = MOD / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")


def atlas(src, rel, scale=1.0, width=2048, pick=None):
    """여백을 잘라 Sparrow 형식(PNG+XML)으로 묶는다. 같은 그림은 한 번만 넣는다."""
    items = []
    for f in sorted((FR / src).glob("*.png")):
        if pick and not f.name.startswith(pick):
            continue
        im = Image.open(f).convert("RGBA")
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        items.append((f.stem, im.size, im.getbbox(), im))
    # 모든 프레임의 공통 영역을 원본 크기로 삼아 위치 계산을 쉽게 한다.
    u = [min(i[2][0] for i in items), min(i[2][1] for i in items), max(i[2][2] for i in items), max(i[2][3] for i in items)]
    x = y = row = 0
    seen, place = {}, []
    for name, _, bb, im in sorted(items, key=lambda i: i[2][1] - i[2][3]):
        crop = im.crop(bb)
        key = (crop.size, crop.tobytes())
        if key not in seen:
            if x + crop.width + 2 > width:
                x, y, row = 0, y + row + 2, 0
            seen[key] = (x, y, crop)
            x, row = x + crop.width + 2, max(row, crop.height)
        place.append((name, seen[key], bb))
    sheet = Image.new("RGBA", (width, y + row))
    for px, py, crop in seen.values():
        sheet.paste(crop, (px, py))
    out = MOD / "images" / rel
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(f"{out}.png", optimize=True)
    rows = [f'\t<SubTexture name="{n}" x="{a}" y="{b}" width="{c.width}" height="{c.height}" frameX="{u[0] - bb[0]}" frameY="{u[1] - bb[1]}" '
            f'frameWidth="{u[2] - u[0]}" frameHeight="{u[3] - u[1]}"/>' for n, (a, b, c), bb in sorted(place)]
    Path(f"{out}.xml").write_text('<?xml version="1.0" encoding="utf-8"?>\n<TextureAtlas imagePath="%s.png">\n%s\n</TextureAtlas>\n' % (out.name, "\n".join(rows)), encoding="utf-8")
    return u, sheet.size


def assign_lanes(song):
    """가락이 오르면 오른쪽, 내리면 왼쪽으로 움직이는 손에 편한 배치."""
    rng, lanes, last, prev = random.Random(song["seed"]), {}, None, 1
    for b, bar in enumerate(layout(song)):
        for s, deg, ln in bar["notes"]:
            if last is None:
                lane = rng.randrange(4)
            elif deg == last:
                lane = prev
            else:
                up = deg > last
                opts = [k for k in range(4) if (k > prev) == up and k != prev] or [k for k in range(4) if k != prev]
                lane = rng.choice(opts)
            lanes[b, s], last, prev = lane, deg, lane
    return lanes


def chart(key, song, diff, lanes):
    rng, st = random.Random(song["seed"] * 10 + diff), 60000 / song["bpm"] / 4
    sections, hit = [], False
    for b, bar in enumerate(layout(song)):
        who = bar["who"]
        hit = {"o": False, "p": True, "b": True}.get(who, False)
        notes = []
        for s, deg, ln in bar["notes"]:
            if diff == 0 and (s % 4 if ln < 3 else s % 2):
                continue  # 쉬움: 정박 위주
            if diff == 1 and s % 2 and song["bpm"] > 160:
                continue  # 보통: 빠른 곡의 16분 연타 제외
            t = (b * 16 + s + (song["swing"] * 2 if s % 2 else 0)) * st
            sus, lane = round((ln - 1) * st, 3) if ln >= 3 else 0, lanes[b, s]
            row = [lane]
            if diff == 2 and bar["level"] >= 3 and s in (0, 8):
                row.append((lane + 2) % 4)  # 어려움: 강박 동시치기
            for k, l in enumerate(row):
                mine = [round(t, 3), l, sus if k == 0 else 0]
                if who == "b":
                    notes += [mine, [mine[0], l + 4, mine[2]]]
                else:
                    notes.append(mine)
        # 마지막 곡의 기믹: 플레이어 줄에 밟으면 안 되는 도깨비불
        if key == "dokkaebibul" and who in "pb" and diff > 0 and bar["level"] >= 2:
            used = {(round(n[0] / st) % 16) for n in notes}
            busy = [(round(n[0] / st) % 16, round((n[0] + n[2]) / st) - b * 16, n[1]) for n in notes if n[1] < 4]
            for s in (range(2, 16, 4) if diff == 2 else (6, 14)):
                free = [l for l in range(4) if not any(a - 2 <= s <= e + 2 and l == q for a, e, q in busy)]
                if s in used and free and rng.random() < .6:
                    notes.append([round((b * 16 + s) * st, 3), rng.choice(free), 0, FIRE])
        sections.append(dict(sectionNotes=sorted(notes, key=lambda n: (n[0], n[1])), sectionBeats=4, lengthInSteps=16, mustHitSection=hit,
                             typeOfSection=0, gfSection=False, altAnim=False, changeBPM=False, bpm=song["bpm"]))
    ev, bars = [], layout(song)
    for b, bar in enumerate(bars):
        t = round(b * 16 * st, 3)
        if bar["level"] >= 3:
            ev += [[round(t + k * 8 * st, 3), [["Add Camera Zoom", "0.02", "0.02"]]] for k in (0, 1)]
        if song.get("hey", True) and bar["who"] == "i" and b % 4 == 3 and b + 1 < len(bars):
            ev.append([round(t + 12 * st, 3), [["Play Animation", "hey", "dad"]]])
    d = ["-easy", "", "-hard"][diff]
    dump(f"data/{key}/{key}{d}.json", {"song": dict(
        song=song["title"], bpm=song["bpm"], speed=song["speed"][diff], needsVoices=True, player1="bf", player2=song.get("opponent", "kkaebi"), gfVersion="gf",
        stage=song.get("stage", "nightmarket"), validScore=True, notes=sections, events=ev)})


def place(name, left, bottom, cam, base, player=False):
    """화면에 보일 왼쪽/발끝 위치와 카메라 중심을 엔진 좌표로 바꿔 저장한다.
    엔진은 배율을 그림 중심 기준으로 적용하므로 늘어난 만큼 되돌려 줘야 한다."""
    rel = f"characters/{name}.json"
    ch = json.loads((MOD / rel).read_text(encoding="utf-8"))
    f = ET.parse(MOD / f"images/{ch['image']}.xml").getroot()[0]
    w, h, k = int(f.get("frameWidth")), int(f.get("frameHeight")), ch["scale"]
    x, y = left + (k - 1) * w / 2, bottom - h * k + (k - 1) * h / 2
    ch["position"] = [round(x - base[0]), round(y - base[1])]
    mx, my = x + w * k / 2, y + h * k / 2
    ch["camera_position"] = [round(mx - 100 - cam[0]) if player else round(cam[0] - mx - 150), round(cam[1] - my + 100)]
    dump(rel, ch)


def build_song(key):
    song = {**SONGS, **GUESTS}[key]
    lanes = assign_lanes(song)
    for d in range(3):
        chart(key, song, d, lanes)
    inst, vp, vo = music.render(song, lanes)
    for name, x in (("Inst", inst), ("Voices-Player", vp), ("Voices-Opponent", vo), ("Voices", vp + vo)):
        music.save(MOD / f"songs/{key}/{name}.ogg", x)
    return f"{song['title']} {len(inst) / music.SR:.1f}초 완료"


def main():
    u, size = atlas("kkaebi", "characters/kkaebi", .8, 4096)
    print("깨비 시트", size, "프레임", u)
    atlas("wisp", "nightmarket/wisp", .8, 1024)
    atlas("firenote", "dokkaebi/firenote", .8, 1024)
    atlas("kkaebi", "menucharacters/Menu_Kkaebi", .45, 2048, ("idle", "hey"))
    anim = lambda a, loop=False, fps=24: dict(anim=a, name=a, fps=fps, loop=loop, indices=[], offsets=[0, 0])
    grow = 1.125  # 시트를 줄여 담은 만큼 게임에서 키운다
    h = round((u[3] - u[1]) * grow)
    # 엔진은 상대를 스테이지의 opponent 좌표 + position에 둔다. 발끝이 y=870에 오도록 맞춘다.
    dump("characters/kkaebi.json", dict(
        animations=[anim("idle", fps=20)] + [anim(a) for a in ("singLEFT", "singDOWN", "singUP", "singRIGHT")] + [anim("hey")],
        image="characters/kkaebi", scale=grow, sing_duration=6.1, healthicon="kkaebi", position=[-60, 870 - 100 - h], camera_position=[30, 20],
        flip_x=False, no_antialiasing=False, healthbar_colors=[53, 184, 166], vocals_file="Opponent", _editor_isPlayer=False))
    place("kkaebi", 40, 870, (520, 450), (100, 100))
    dump("stages/nightmarket.json", dict(
        directory="", defaultZoom=.8, isPixelStage=False, stageUI="normal", boyfriend=[820, 100], girlfriend=[420, 130], opponent=[100, 100],
        hide_girlfriend=False, camera_boyfriend=[0, 0], camera_opponent=[0, 0], camera_girlfriend=[0, 0], camera_speed=1))
    dump("weeks/dokkaebi-night.json", dict(
        songs=[[s["title"], "kkaebi", s["color"]] for s in SONGS.values()], weekCharacters=["kkaebi", "bf", "gf"], weekBackground="nightmarket",
        weekBefore="", storyName="Dokkaebi Night Market", weekName="Dokkaebi Night", startUnlocked=True, hiddenUntilUnlocked=False,
        hideStoryMode=False, hideFreeplay=False, difficulties="Easy, Normal, Hard"))
    dump("images/menucharacters/kkaebi.json", dict(image="Menu_Kkaebi", scale=1, position=[0, -20], idle_anim="idle", confirm_anim="hey", flipX=False))
    dump("pack.json", dict(name="도깨비 야시장 (Dokkaebi Night)", description="Beat Kkaebi the dokkaebi in a night market rap battle! 3 original songs.",
                           restart=False, runsGlobally=False, color=[91, 42, 134]))
    with ProcessPoolExecutor(3) as pool:
        for line in pool.map(build_song, SONGS):
            print(line)


if __name__ == "__main__":
    main()
