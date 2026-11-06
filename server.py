#!/usr/bin/env python3
"""연출 메이커 실행 서버.

    python3 server.py            # → http://localhost:8000
    python3 server.py 8080       # 포트 지정

- 앱(정적 파일)을 제공하고,
- /drive/<파일ID> 요청을 제공된 Google Drive 공유 폴더에서 받아 전달한다.
  (Google 이 브라우저의 직접 다운로드를 막기 때문에 서버가 대신 받는다)
- 매니페스트(data/drive)에 있는 파일 ID 만 허용하므로, 그 Drive 폴더 외의 주소로는 요청하지 않는다.
- 받은 파일은 .cache/drive/ 에 저장해 두고 다시 받지 않는다. 동시 다운로드는 4개로 제한한다.
게임 서버에는 어떤 요청도 보내지 않는다.
"""
import json
import mimetypes
import os
import re
import shutil
import sys
import threading
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(ROOT, ".cache", "drive")
DL = "https://drive.usercontent.google.com/download?id={}&export=download&confirm=t"
THUMB = "https://lh3.googleusercontent.com/d/{}=s128"
TSEM = threading.Semaphore(2)
ID_RE = re.compile(r"^[A-Za-z0-9_-]{20,80}$")
SEM = threading.Semaphore(4)
LOCKS, LOCKS_GUARD = {}, threading.Lock()


def load_ids():
    ids, types = set(), {}
    d = os.path.join(ROOT, "data", "drive")
    for fn in os.listdir(d):
        if fn.startswith("c") and fn.endswith(".json"):
            with open(os.path.join(d, fn), encoding="utf-8") as fh:
                for _, name, fid in json.load(fh)["files"]:
                    ids.add(fid)
                    types[fid] = mimetypes.guess_type(name)[0]
    return ids, types


IDS, TYPES = load_ids()


def fetch(fid, thumb=False):
    path = os.path.join(CACHE + ("_thumb" if thumb else ""), fid)
    if os.path.exists(path):
        return path
    with LOCKS_GUARD:
        lock = LOCKS.setdefault(fid, threading.Lock())
    with lock:
        if os.path.exists(path):
            return path
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = path + ".part"
        with (TSEM if thumb else SEM):
            req = urllib.request.Request((THUMB if thumb else DL).format(fid), headers={"User-Agent": "direction-maker/1.0"})
            with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as out:
                if "text/html" in (r.headers.get("Content-Type") or ""):
                    raise IOError("Drive 가 파일 대신 안내 페이지를 반환했습니다")
                shutil.copyfileobj(r, out, 1 << 16)
        os.replace(tmp, path)
        return path


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):
        if "/drive/" in (self.path or "") or (args and str(args[1])[:1] in "45"):
            super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header("Cache-Control", "public, max-age=31536000, immutable" if self.path.startswith(("/drive/", "/thumb/")) else "no-cache")
        super().end_headers()

    def do_GET(self):
        if self.path.startswith("/drive/") or self.path.startswith("/thumb/"):
            thumb = self.path.startswith("/thumb/")
            fid = self.path.split("/", 2)[2].split("?")[0]
            if fid == "ping":
                body = b'{"ok":true}'
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            if not ID_RE.match(fid) or fid not in IDS:
                self.send_error(404, "Drive 매니페스트에 없는 파일")
                return
            try:
                path = fetch(fid, thumb)
            except Exception as e:  # noqa: BLE001
                self.send_error(502, f"Drive 다운로드 실패: {e}")
                return
            size = os.path.getsize(path)
            self.send_response(200)
            self.send_header("Content-Type", "image/png" if thumb else TYPES.get(fid) or "application/octet-stream")
            self.send_header("Content-Length", str(size))
            self.end_headers()
            with open(path, "rb") as fh:
                shutil.copyfileobj(fh, self.wfile, 1 << 16)
            return
        if self.path.startswith("/.cache"):
            self.send_error(404)
            return
        super().do_GET()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    mimetypes.add_type("text/javascript", ".js")
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"연출 메이커: http://localhost:{port}  (Drive 파일 {len(IDS):,}개 사용 가능, 캐시: {CACHE})")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
