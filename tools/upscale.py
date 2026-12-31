"""애니메이션 그림 전용 AI 업스케일(Real-ESRGAN x4plus-anime, ncnn CPU). 큰 그림은 겹치는 조각으로 나눠 처리한다.
모델 파일(realesrgan-x4plus-anime.param/.bin)은 PyPI의 realesrgan-ncnn-py 패키지에 들어 있으며, 그 폴더를 SR_MODEL 환경 변수로 지정한다."""
import os, numpy as np
from PIL import Image
_net = None
def _run(a):
    global _net
    import ncnn
    if _net is None:
        m = os.environ["SR_MODEL"] + "/realesrgan-x4plus-anime"; _net = ncnn.Net(); _net.opt.num_threads = int(os.environ.get("SR_THREADS", "1")); _net.load_param(m + ".param"); _net.load_model(m + ".bin")
    x = np.ascontiguousarray(a.transpose(2, 0, 1), np.float32); m = ncnn.Mat(x).clone()  # x가 먼저 해제되면 입력이 깨지므로 변수로 붙잡아 둔다
    for _ in range(3):
        e = _net.create_extractor(); e.input("data", m); _, o = e.extract("output"); r = np.array(o).transpose(1, 2, 0).copy()
        k = r.reshape(a.shape[0], 4, a.shape[1], 4, 3).mean((1, 3))
        if np.isfinite(r).all() and np.abs(k - a).mean() < .06: return r
    raise RuntimeError(f"업스케일 결과가 원본과 다릅니다: {np.abs(k - a).mean():.3f}")
def x4(rgb, tile=112, pad=12):
    """RGB 그림을 4배로 키운다. 모델이 바꾼 전체 밝기와 색은 원본에 맞춰 되돌린다."""
    a = np.pad(np.asarray(rgb.convert("RGB"), np.float32) / 255, ((pad, pad), (pad, pad), (0, 0)), "edge"); w, h = rgb.size; out = np.zeros((h * 4, w * 4, 3), np.float32)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            th, tw = min(tile, h - y), min(tile, w - x); o = _run(a[y:y + th + 2 * pad, x:x + tw + 2 * pad]); p = pad * 4; out[y * 4:(y + th) * 4, x * 4:(x + tw) * 4] = o[p:p + th * 4, p:p + tw * 4]
    from scipy.ndimage import gaussian_filter
    low = lambda v: gaussian_filter(v, (10, 10, 0)); small = np.asarray(Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.BOX), np.float32) / 255
    d = low(a[pad:-pad, pad:-pad] - small); d = np.dstack([np.asarray(Image.fromarray(d[..., c]).resize((w * 4, h * 4), Image.BICUBIC)) for c in range(3)])
    return Image.fromarray((np.clip(out + d, 0, 1) * 255 + .5).astype(np.uint8))
def rgba(im, k=4, bg=(10, 10, 10)):
    """투명 그림을 k배로 키운다. 윤곽(알파)도 같은 모델로 다시 그려 계단이 없는 매끈한 가장자리를 만든다."""
    P = 6; im = im.convert("RGBA"); q = Image.new("RGBA", (im.width + P * 2, im.height + P * 2)); q.paste(im, (P, P)); base = Image.new("RGB", q.size, bg); base.paste(q, (0, 0), q)
    c = x4(base); A = q.getchannel("A"); al = np.asarray(x4(Image.merge("RGB", (A, A, A))).convert("L"), np.float32) / 255; al = np.clip((al - .5) * 1.25 + .47, 0, 1)
    o = Image.merge("RGBA", (*c.split(), Image.fromarray((al * 255 + .5).astype(np.uint8)))).crop((P * 4, P * 4, c.width - P * 4, c.height - P * 4))
    return o if k == 4 else o.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
