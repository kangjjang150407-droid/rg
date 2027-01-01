"""받은 원본 그림으로 플레이어 캐릭터를 만들어 모든 곡에 적용한다. 그림은 배치·크기·좌우 반전만 한다.
원본이 섞이지 않도록 모드 복사본에 쓴다: MOD_DIR=<복사본> python3 tools/player.py <대기 프레임 폴더> <이동> <방어> <회피> <피격 그림>"""
import json
import os
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

assert os.environ.get("MOD_DIR"), "MOD_DIR에 모드 복사본 경로를 지정하세요."
idle, (move, guard, evade, hurt) = Path(sys.argv[1]), sys.argv[2:6]
sys.argv = sys.argv[:1]
import build  # noqa: E402

NAME = "noir"
W, H, CX, FEET = 3000, 1900, 1500, 1880
# 그림, 투구의 가로 위치, 크기 보정(왕관 뿔과 발굽 크기로 맞춤), 좌우 반전
POSES = dict(singLEFT=(move, 290, 1.31, False), singDOWN=(evade, 405, 1.31, False), singUP=(guard, 495, 1, False),
             singRIGHT=(move, 290, 1.31, True), hurt=(hurt, 700, 1.08, False))


def main():
    build.FR = Path(tempfile.mkdtemp())
    d = build.FR / NAME
    d.mkdir()
    frames = [(f, Image.open(f).convert("RGBA")) for f in sorted(idle.glob("idle*.png"))]
    bb = frames[0][1].getbbox()
    print("대기 영역", bb)
    for f, im in frames:
        assert im.getbbox()[0] > 0 and im.getbbox()[1] > 0 and im.getbbox()[2] < im.width, f"{f.name}: 잘린 프레임"
        c = Image.new("RGBA", (W, H))
        c.paste(im, (CX - im.width // 2, FEET - bb[3]))
        c.save(d / f.name, compress_level=1)
    for a, (src, head, k, flip) in POSES.items():
        im, c = Image.open(src).convert("RGBA"), Image.new("RGBA", (W, H))
        im = im.crop((0, 0, im.width, im.getbbox()[3]))
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        x = round(head * k)
        if flip:
            im, x = ImageOps.mirror(im), im.width - x
        c.paste(im, (CX - x, FEET - im.height))
        c.save(d / f"{a}0000.png", compress_level=1)
    sc, game = .45, .6
    u, size = build.atlas(NAME, f"characters/{NAME}", sc, 4096)
    print("시트", size, "영역", u)
    mu, _ = build.atlas(NAME, f"menucharacters/Menu_{NAME}", .2, 2048, "idle")
    k = game / sc
    anim = lambda a, n=None, loop=False: dict(anim=a, name=n or a, fps=10, loop=loop, indices=[], offsets=[0, 0])
    pos = [round(1190 - (CX * sc - u[0]) * k - 820), round(870 - 100 - (u[3] - u[1]) * k)]
    sing = ("singLEFT", "singDOWN", "singUP", "singRIGHT")
    # 원본이 왼쪽을 보고 있으므로 flip_x를 켜 두면 플레이어 자리에서 그대로 그려진다.
    common = dict(image=f"characters/{NAME}", scale=k, sing_duration=4, healthicon=NAME, position=pos, flip_x=True, no_antialiasing=False,
                  healthbar_colors=[190, 160, 98], vocals_file="Player", _editor_isPlayer=True)
    build.dump(f"characters/{NAME}.json", dict(animations=[anim("idle", loop=True)] + [anim(a) for a in sing] + [anim(a + "miss", "hurt") for a in sing] + [anim("hurt")],
                                               camera_position=[0, 0], **common))
    build.dump(f"characters/{NAME}-dead.json", dict(animations=[anim(a, "hurt", a == "deathLoop") for a in ("firstDeath", "deathLoop", "deathConfirm")],
                                                    camera_position=[0, 0], **common))
    for n in (NAME, f"{NAME}-dead"):
        build.place(n, pos[0] + 820, 870, (780, 430), (820, 100), True)
    build.dump(f"images/menucharacters/{NAME}.json", dict(image=f"Menu_{NAME}", scale=1, position=[0, 0], idle_anim="idle", confirm_anim="idle", flipX=False))
    # 아이콘: 엔진이 플레이어 쪽 아이콘을 뒤집으므로 미리 뒤집어 둔다.
    icon = Image.new("RGBA", (300, 150))
    mask = Image.new("L", (560, 560))
    ImageDraw.Draw(mask).ellipse((0, 0, 559, 559), fill=255)
    mask = mask.resize((140, 140), Image.LANCZOS)
    for i, (src, box, bg) in enumerate(((evade, (270, 110, 530, 370), "#d9c58f"), (hurt, (555, 215, 855, 515), "#8a3a34"))):
        face = ImageOps.mirror(Image.open(src).convert("RGBA").crop(box)).resize((140, 140), Image.LANCZOS)
        icon.paste(Image.alpha_composite(Image.new("RGBA", face.size, bg), face).convert("RGB"), (5 + i * 150, 5), mask)
        ImageDraw.Draw(icon).ellipse((5 + i * 150, 5, 144 + i * 150, 144), outline="#150d22", width=5)
    icon.save(build.MOD / f"images/icons/icon-{NAME}.png")
    # 모든 채보와 위크의 플레이어 교체
    for f in build.MOD.glob("data/*/*.json"):
        c = json.loads(f.read_text(encoding="utf-8"))
        c["song"].update(player1=NAME, gameOverChar=f"{NAME}-dead")
        build.dump(f.relative_to(build.MOD), c)
    for f in build.MOD.glob("weeks/*.json"):
        c = json.loads(f.read_text(encoding="utf-8"))
        c["weekCharacters"][1] = NAME
        build.dump(f.relative_to(build.MOD), c)
    for f in build.MOD.glob("stages/*.lua"):  # 0.6.x는 채보의 gameOverChar를 읽지 않는다.
        s = f.read_text(encoding="utf-8")
        if "GameOverSubstate" not in s:
            s = s.replace("function onCreatePost()", f"function onCreatePost()\n\tif string.sub(version or '', 1, 3) == '0.6' then\n\t\tsetPropertyFromClass('GameOverSubstate', 'characterName', '{NAME}-dead')\n\tend", 1)
            f.write_text(s, encoding="utf-8")


main()
