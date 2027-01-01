"""받은 원본 그림·음성으로 추가 상대 위크를 만든다. 그림은 새로 그리지 않고 배치·좌우 반전만 한다.
사용법: python3 tools/guest.py <spine_frames.js 출력 폴더> <왼쪽> <아래> <위> <오른쪽 그림> <음성1> <음성2> <음성3> <음성4>"""
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

idle, poses, voices = Path(sys.argv[1]), sys.argv[2:6], sys.argv[6:10]
sys.argv = sys.argv[:1]
import build  # noqa: E402
from songs import GUESTS  # noqa: E402

KEY, NAME = "seonhong", "rouge"
# 포즈 그림마다 등의 갈기 중심(척추뼈) 가로 위치. 대기 동작의 중심(754)에 맞춰 겹친다.
HUB = dict(zip(("singLEFT", "singDOWN", "singUP", "singRIGHT"), (384, 397, 563, 345)))
W, H, CX, FEET = 1600, 1400, 754, 1381


def main():
    build.FR = Path(tempfile.mkdtemp())
    d = build.FR / NAME
    d.mkdir()
    for f in idle.glob("idle*.png"):
        ImageOps.mirror(Image.open(f).convert("RGBA")).save(d / f.name)
    for (a, hub), src in zip(HUB.items(), poses):
        im, c = Image.open(src).convert("RGBA"), Image.new("RGBA", (W, H))
        c.paste(im, (CX - hub, FEET - im.height))
        ImageOps.mirror(c).save(d / f"{a}0000.png")
    sc, game = .8, .9
    u, size = build.atlas(NAME, f"characters/{NAME}", sc, 4096)
    print("시트", size, "영역", u)
    build.atlas(NAME, f"menucharacters/Menu_{NAME}", .36, 2048, "idle")
    k = game / sc
    anim = lambda a, fps=24, loop=False: dict(anim=a, name=a, fps=fps, loop=loop, indices=[], offsets=[0, 0])
    x = round(330 - ((W - CX) * sc - u[0]) * k - 100)
    build.dump(f"characters/{NAME}.json", dict(
        animations=[anim("idle", 10, True)] + [anim(a) for a in HUB], image=f"characters/{NAME}", scale=k, sing_duration=6.1, healthicon=NAME,
        position=[x, round(870 - 100 - (u[3] - u[1]) * k)], camera_position=[60, 40], flip_x=False, no_antialiasing=False,
        healthbar_colors=[178, 34, 34], vocals_file="Opponent", _editor_isPlayer=False))
    build.place(NAME, x + 100, 870, (640, 430), (100, 100))
    build.dump(f"stages/{NAME}.json", dict(
        directory="", defaultZoom=.72, isPixelStage=False, stageUI="normal", boyfriend=[940, 100], girlfriend=[520, 130], opponent=[100, 100],
        hide_girlfriend=True, camera_boyfriend=[0, 0], camera_opponent=[0, 0], camera_girlfriend=[0, 0], camera_speed=1))
    lua = (build.MOD / "stages/nightmarket.lua").read_text(encoding="utf-8")
    for a, b in (("-- 도깨비 야시장 스테이지", "-- 붉은 야시장 스테이지"), ("dokkaebibul = '도깨비불' }", "dokkaebibul = '도깨비불', seonhong = '선홍' }"), ("상대: 깨비", "상대: 브랜드 디렉터")):
        assert a in lua, a
        lua = lua.replace(a, b)
    step = lambda bar: bar * 16
    lua = lua.replace("function onCreatePost()", "function onCreatePost()\n\tfor _, tag in ipairs({ 'sky', 'roofs', 'stalls', 'ground' }) do\n\t\tsetProperty(tag .. '.color', getColorFromHex('C8606C'))\n\tend", 1)
    lua += f"\n-- 간주마다 상대의 대사를 재생한다(칸 번호 = 마디 x 16).\nlocal LINES = {{ [{step(2)}] = 1, [{step(20) + 8}] = 2, [{step(41)}] = 3, [{step(48)}] = 4 }}\n\nfunction onStepHit()\n\tif LINES[curStep] then\n\t\tplaySound('{NAME}' .. LINES[curStep], 0.9)\n\tend\nend\n"
    (build.MOD / f"stages/{NAME}.lua").write_text(lua, encoding="utf-8")
    (build.MOD / "sounds").mkdir(exist_ok=True)
    for i, v in enumerate(voices, 1):  # 엔진이 읽을 수 있게 Opus → Vorbis
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", v, "-ar", "44100", "-ac", "2", "-c:a", "libvorbis", "-q:a", "6", str(build.MOD / f"sounds/{NAME}{i}.ogg")], check=True)
    # 아이콘: 정면 얼굴이 나온 포즈에서 잘라 쓰고, 위기 아이콘은 어둡게
    face = ImageOps.mirror(Image.open(poses[2]).convert("RGBA").crop((392, 296, 604, 508))).resize((140, 140), Image.LANCZOS)
    mask = Image.new("L", (560, 560))
    ImageDraw.Draw(mask).ellipse((0, 0, 559, 559), fill=255)
    mask = mask.resize((140, 140), Image.LANCZOS)
    icon = Image.new("RGBA", (300, 150))
    for i, (bg, dim) in enumerate((("#f0d9c8", 1), ("#5a1018", .7))):
        t = Image.alpha_composite(Image.new("RGBA", face.size, bg), face).point(lambda v, m=dim: v * m)
        icon.paste(t.convert("RGB"), (5 + i * 150, 5), mask)
        ImageDraw.Draw(icon).ellipse((5 + i * 150, 5, 144 + i * 150, 144), outline="#150d22", width=5)
    icon.save(build.MOD / f"images/icons/icon-{NAME}.png")
    t = Image.new("RGBA", (620, 110))
    ImageDraw.Draw(t).text((310, 55), "붉은 야시장", font=ImageFont.truetype(str(build.MOD / "fonts/BlackHanSans.ttf"), 84), fill="#ff4a4a", stroke_width=7, stroke_fill="#150d22", anchor="mm")
    t.save(build.MOD / f"images/storymenu/{NAME}.png")
    build.dump(f"images/menucharacters/{NAME}.json", dict(image=f"Menu_{NAME}", scale=1, position=[0, 0], idle_anim="idle", confirm_anim="idle", flipX=False))
    s = GUESTS[KEY]
    build.dump(f"weeks/{NAME}.json", dict(
        songs=[[s["title"], NAME, s["color"]]], weekCharacters=[NAME, "bf", "gf"], weekBackground="nightmarket", weekBefore="", storyName="Crimson Night Market",
        weekName="Crimson Night", startUnlocked=True, hiddenUntilUnlocked=False, hideStoryMode=False, hideFreeplay=False, difficulties="Easy, Normal, Hard"))
    print(build.build_song(KEY))


main()
