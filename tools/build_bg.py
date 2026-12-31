"""배경 빌드: 배경 원화에서 지면 위쪽만 잘라 애니메이션 전용 AI 모델로 키운 뒤 js/bg.js로 내장한다.
사용법: python3 tools/build_bg.py <배경 이미지>"""
import sys, io, base64
from PIL import Image
from upscale import x4
im = x4(Image.open(sys.argv[1]).convert("RGB").crop((0, 0, 1280, 340))).resize((4096, 1088), Image.LANCZOS)  # 휴대폰 텍스처 한계(4096)에 맞춘다
b = io.BytesIO(); im.save(b, "WEBP", quality=90, method=6)
open("js/bg.js", "w").write('// 자동 생성 파일 (tools/build_bg.py). 배경 원화 데이터\nconst BACKDROP = "' + base64.b64encode(b.getvalue()).decode() + '";\n'); print(len(b.getvalue()) // 1024, "KB")
