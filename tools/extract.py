"""GIF에서 고유 프레임을 뽑아 RGBA로 저장하고, 확인용 격자 시트를 만든다."""
import sys, glob, os
from PIL import Image, ImageDraw
import numpy as np
order = "6863e069 c3a19f37 6e9e5870 f86ffe15 fb59e449 4d7ca1d3 0c4fa942 03a2da5c 19da096b 30551528 ea4ca1cf f254ca00".split()
src, out = sys.argv[1], sys.argv[2]
if len(sys.argv) > 3: order = sys.argv[3].split(",")  # 다른 캐릭터는 GIF 파일 앞머리를 쉼표로 넘긴다
seen = []
cells = []
for gi, k in enumerate(order):
    im = Image.open(f"{src}/{k}-image.gif")
    for f in range(im.n_frames):
        im.seek(f); a = im.convert("RGBA"); arr = np.array(a); bb = a.getchannel("A").getbbox()
        if not bb: continue
        c = np.array(a.crop(bb))
        dup = False
        for s in seen:
            if s.shape == c.shape and np.abs(s.astype(int) - c.astype(int)).mean() < 6: dup = True
        if dup: continue
        seen.append(c); name = f"g{gi:02d}_{f:02d}"; Image.fromarray(c).save(f"{out}/{name}.png"); cells.append((name, Image.fromarray(c)))
W = 340; cols = 6; H = 330; rows = -(-len(cells) // cols)
sh = Image.new("RGB", (W * cols, H * rows), (90, 120, 150)); d = ImageDraw.Draw(sh)
for i, (n, c) in enumerate(cells):
    x, y = (i % cols) * W, (i // cols) * H; sh.paste(c, (x, y + 14), c); d.text((x + 2, y), f"{n} {c.size}", fill="yellow")
    for g in range(0, 340, 50): d.line((x + g, y + 14, x + g, y + 20), fill="red")
    d.line((x, y, x + W, y), fill=(60, 80, 100)); d.line((x, y, x, y + H), fill=(60, 80, 100))
sh.save(f"{out}/../sheet_{os.path.basename(out.rstrip("/"))}.png"); print(len(cells), sh.size)
