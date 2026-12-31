"""미네 스프라이트 빌드: 고유 프레임을 3배 업스케일(xBR)하고 고해상도 원화와 합쳐 js/sprites.js로 내장한다.
사용법: python3 tools/build_sprites.py <업로드 폴더> <추출 프레임 폴더> [미리보기 경로]"""
import sys, io, base64, json, subprocess, tempfile, os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
src, fr, prev = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else None)
K = 3
# 이름: (프레임, 발 중심 x, 지면 y, 검 끝 [x,y]) - 원본 픽셀 기준, 캐릭터는 오른쪽을 본다
LOW = {
 "ready2": ("g00_00",108,216,[190,85]), "draw1": ("g00_02",184,176,[2,20]), "draw2": ("g00_03",181,176,[2,20]), "wind": ("g00_04",125,196,[12,8]),
 "run": ("g00_05",115,173,[0,60]), "run2": ("g00_06",110,165,[0,60]), "ink": ("g01_02",229,218,[4,175]), "after": ("g01_03",220,218,[2,178]),
 "raise": ("g01_06",92,332,[62,2]), "spin": ("g01_07",164,241,[2,165]), "kick1": ("g01_08",152,271,[15,2]), "kick2": ("g01_09",145,271,[2,2]),
 "kneel": ("g02_00",116,158,[0,130]), "kneel2": ("g02_01",115,156,[203,10]), "plant": ("g02_02",72,205,[130,218]), "bkneel": ("g02_04",107,164,[160,100]),
 "back": ("g02_05",78,225,[140,160]), "turn": ("g02_07",80,209,[80,215]), "burst": ("g02_10",172,198,[2,10]), "low1": ("g02_11",138,189,[2,236]), "low": ("g02_13",141,188,[2,235]),
 "over": ("g02_14",139,328,[30,2]), "circ": ("g02_15",123,222,[245,215]), "circ2": ("g02_16",195,195,[2,62]), "high": ("g02_17",118,274,[8,2]),
 "fly": ("g02_18",142,231,[25,2]), "dashsw": ("g02_19",122,263,[2,2]), "dashsw2": ("g02_20",119,269,[2,2]),
}
# 고해상도 원화 (왼쪽을 보므로 좌우 반전): (파일, 축소비, 발 x(반전 후, 원본 단위), 지면 y, 검 끝)
HI = {
 "idle": ("fa8c2b2a",4.0,139,244,[198,100]), "ready": ("c7b02af1",4.02,108,216.5,[196,82]), "dash": ("d129bc21",2.05,128,187,[222,92]),
 "guard": ("984dc598",2.0,79,237,[106,125]), "jump": ("465bba20",2.0,150,226,[165,60]), "stagger": ("298ea7a4",2.0,197,256,[250,120]), "fallen": ("d803205c",2.0,111,192,[8,10]),
}
def upscale(im):
    with tempfile.TemporaryDirectory() as d:
        pad = Image.new("RGBA", (im.width + 8, im.height + 8)); pad.paste(im, (4, 4)); bg = Image.new("RGB", pad.size, (10, 10, 10)); bg.paste(pad, (0, 0), pad); bg.save(d + "/a.png")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", d + "/a.png", "-vf", "bilateral=sigmaS=1.5:sigmaR=0.05,xbr=4", d + "/b.png"], check=True)
        A = pad.getchannel("A").point(lambda v: 255 * (v > 100)).resize((pad.width * 4, pad.height * 4), Image.BICUBIC).filter(ImageFilter.GaussianBlur(2.4))
        a = np.clip((np.asarray(A, float) / 255 - .5) * 3.2 + .5, 0, 1); rgb = np.asarray(Image.open(d + "/b.png").convert("RGB"))
        o = Image.fromarray(np.dstack([rgb, (a * 255).astype(np.uint8)]), "RGBA").resize((pad.width * K, pad.height * K), Image.LANCZOS)
        return o.crop((4 * K, 4 * K, o.width - 4 * K, o.height - 4 * K))
out = {}; pv = []
def emit(n, im, w, h, ax, gy, tip):
    # 투명 영역의 색은 외곽선 색(검정)으로 채워 테두리 번짐을 막는다
    bg = Image.new("RGB", im.size, (6, 6, 6)); bg.paste(im, (0, 0), im); bg.putalpha(im.getchannel("A")); b = io.BytesIO(); bg.save(b, "WEBP", quality=90, method=6, exact=True)
    out[n] = dict(w=round(w, 1), h=round(h, 1), ax=ax, gy=gy, tip=tip, d=base64.b64encode(b.getvalue()).decode()); pv.append((n, bg, w, h, ax, gy, tip))
for n, (f, ax, gy, tip) in LOW.items():
    im = Image.open(f"{fr}/{f}.png"); emit(n, upscale(im), im.width, im.height, ax, gy, tip)
for n, (f, k, ax, gy, tip) in HI.items():
    im = Image.open(f"{src}/{f}-image.webp").convert("RGBA").transpose(Image.FLIP_LEFT_RIGHT); emit(n, im, im.width / k, im.height / k, ax, gy, tip)
open("js/sprites.js", "w").write("// 자동 생성 파일 (tools/build_sprites.py). 미네 스프라이트 데이터\nconst SPRITES = " + json.dumps(out, separators=(",", ":")) + ";\n")
print(len(out), os.path.getsize("js/sprites.js") // 1024, "KB")
if prev:
    C = 9; S = Image.new("RGB", (C * 230, -(-len(pv) // C) * 230), (90, 120, 150)); d = ImageDraw.Draw(S)
    for i, (n, im, w, h, ax, gy, tip) in enumerate(pv):
        ox, oy = (i % C) * 230 + 115, (i // C) * 230 + 215; s = .6; t = im.resize((int(w * s), int(h * s))); S.paste(t, (int(ox - ax * s), int(oy - gy * s)), t)
        d.line((ox - 110, oy, ox + 110, oy), fill="red"); d.line((ox, oy - 8, ox, oy + 8), fill="yellow"); x, y = ox + (tip[0] - ax) * s, oy + (tip[1] - gy) * s; d.ellipse((x - 3, y - 3, x + 3, y + 3), outline="cyan"); d.text((ox - 110, oy - 212), n, fill="yellow")
    S.save(prev)
