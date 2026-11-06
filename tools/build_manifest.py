#!/usr/bin/env python3
"""Google Drive 공유 폴더의 파일 목록(경로 → 파일 ID)을 수집해 data/drive/ 에 폴더별로 나눠 저장한다.

사용법:
  python3 tools/build_manifest.py                # 크롤링 + 저장
  python3 tools/build_manifest.py --from raw.json  # 이미 수집한 목록으로 저장만

파일 내용은 내려받지 않고 목록만 가져온다. 앱은 실행 중에 필요한 파일만
drive.usercontent.google.com 에서 직접 받아 브라우저 캐시에 저장한다.
"""
import html, json, os, re, sys, threading, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = "1Nk9WWMxEcovs5Ewku5ICT1PbfByNcV_z"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "drive")
SKIP = ("Text/Json (Text)",)  # Text/Json 과 같은 내용의 .txt 사본


def ls(fid):
    for attempt in range(5):
        try:
            h = urllib.request.urlopen(f"https://drive.google.com/embeddedfolderview?id={fid}", timeout=60).read().decode()
            return [(m.group(1), html.unescape(m.group(2)), html.unescape(m.group(3)))
                    for m in re.finditer(r'id="entry-([^"]+)".*?href="([^"]+)".*?flip-entry-title">([^<]*)', h, re.S)]
        except Exception:
            time.sleep(2 * (attempt + 1))
    print("FAIL", fid, file=sys.stderr)
    return []


def crawl():
    files, lock, done = [], threading.Lock(), threading.Event()
    state = {"pending": 1}
    pool = ThreadPoolExecutor(16)

    def visit(fid, path):
        try:
            for i, href, t in ls(fid):
                p = f"{path}/{t}" if path else t
                if "/folders/" in href:
                    with lock:
                        state["pending"] += 1
                    pool.submit(visit, i, p)
                elif "/document/" in href or "/spreadsheets/" in href:
                    continue
                else:
                    with lock:
                        files.append([p, i])
        finally:
            with lock:
                state["pending"] -= 1
                if state["pending"] == 0:
                    done.set()

    pool.submit(visit, ROOT, "")
    done.wait()
    return files


def write(files):
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".json"):
            os.remove(os.path.join(OUT, f))
    chunks = {}
    for p, i in files:
        if p.startswith(SKIP):
            continue
        d, name = p.rsplit("/", 1) if "/" in p else ("", p)
        parts = d.split("/")
        key = "/".join(parts[:2])
        rel = "/".join(parts[2:])
        c = chunks.setdefault(key, {"dirs": [], "dmap": {}, "files": []})
        if rel not in c["dmap"]:
            c["dmap"][rel] = len(c["dirs"])
            c["dirs"].append(rel)
        c["files"].append([c["dmap"][rel], name, i])
    index = {"root": ROOT, "generated": time.strftime("%Y-%m-%d"), "chunks": []}
    for n, key in enumerate(sorted(chunks)):
        c = chunks[key]
        c["files"].sort(key=lambda x: (c["dirs"][x[0]].lower(), x[1].lower()))
        fn = f"c{n:03d}.json"
        with open(os.path.join(OUT, fn), "w", encoding="utf-8") as fh:
            json.dump({"key": key, "dirs": c["dirs"], "files": c["files"]}, fh, ensure_ascii=False, separators=(",", ":"))
        index["chunks"].append({"key": key, "file": fn, "count": len(c["files"])})
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, ensure_ascii=False, indent=0)
    print("chunks", len(chunks), "files", sum(len(c["files"]) for c in chunks.values()))


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "--from":
        raw = json.load(open(sys.argv[2], encoding="utf-8"))
        write(raw["files"] if isinstance(raw, dict) else raw)
    else:
        write(crawl())
