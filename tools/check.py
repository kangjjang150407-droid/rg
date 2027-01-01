"""모드 자동 검사. 사용법: python3 tools/check.py (Lua 검사는 `pip install lupa` 필요)"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path
import xml.etree.ElementTree as ET
import numpy as np
from PIL import Image

MOD = Path(os.environ.get("MOD_DIR") or Path(__file__).resolve().parent.parent / "dokkaebi-night")
bad = []


def ok(cond, msg):
    if not cond:
        bad.append(msg)


def load(rel):
    return json.loads((MOD / rel).read_text(encoding="utf-8"))


def pcm(f):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(f), "-ac", "1", "-ar", "8000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4")


# 1. 스프라이트 시트
for x in MOD.glob("images/**/*.xml"):
    im = Image.open(x.with_suffix(".png"))
    ok(max(im.size) <= 4096, f"{x.name}: 시트가 4096을 넘음 {im.size}")
    for s in ET.parse(x).getroot():
        a = {k: int(v) for k, v in s.attrib.items() if k != "name"}
        ok(a["x"] + a["width"] <= im.width and a["y"] + a["height"] <= im.height, f"{x.name}/{s.get('name')}: 시트 밖")
        ok(-a["frameX"] + a["width"] <= a["frameWidth"] and -a["frameY"] + a["height"] <= a["frameHeight"], f"{x.name}/{s.get('name')}: 프레임 밖")
names = lambda rel: {s.get("name") for s in ET.parse(MOD / rel).getroot()}
# 2. 설정 파일끼리의 연결
for f in MOD.glob("characters/*.json"):
    ch = load(f.relative_to(MOD))
    sheet = names(f"images/{ch['image']}.xml")
    for a in ch["animations"]:
        ok(any(n.startswith(a["name"]) for n in sheet), f"{f.name} 애니메이션 없음: {a['name']}")
    if "firstDeath" in {a["anim"] for a in ch["animations"]}:
        continue  # 게임 오버 전용 캐릭터
    ok({"idle", "singLEFT", "singDOWN", "singUP", "singRIGHT"} <= {a["anim"] for a in ch["animations"]}, f"{f.name}: 필수 동작 누락")
    ok(Image.open(MOD / f"images/icons/icon-{ch['healthicon']}.png").size == (300, 150), f"{f.name}: 아이콘 크기")
songs = []
for f in MOD.glob("weeks/*.json"):
    wk = load(f.relative_to(MOD))
    songs += wk["songs"]
    mc = load(f"images/menucharacters/{wk['weekCharacters'][0]}.json")
    who = wk["weekCharacters"][1]
    ok(who == "bf" or (MOD / f"images/menucharacters/{who}.json").exists(), f"{f.name}: 메뉴 플레이어 누락")
    ok((MOD / f"images/menucharacters/{mc['image']}.xml").exists() and (MOD / f"images/menubackgrounds/menu_{wk['weekBackground']}.png").exists()
       and (MOD / f"images/storymenu/{f.stem}.png").exists(), f"{f.name}: 위크 그림 누락")
for c in ("purple", "blue", "green", "red"):
    ok(c + "0000" in names("images/dokkaebi/firenote.xml"), f"도깨비불 노트 {c} 누락")
# 3. 채보와 음악
for title, *_ in songs:
    key, counts = title.lower().replace(" ", "-"), []
    tracks = {n: pcm(MOD / f"songs/{key}/{n}.ogg") for n in ("Inst", "Voices", "Voices-Player", "Voices-Opponent") if (MOD / f"songs/{key}/{n}.ogg").exists()}
    ok(len({len(t) // 800 for t in tracks.values()}) == 1, f"{key}: 트랙 길이 다름")
    for t, v in tracks.items():
        ok(.1 < np.abs(v).max() <= 1.05, f"{key}/{t}: 음량 이상 {np.abs(v).max():.2f}")
    for d in ("-easy", "", "-hard"):
        song = load(f"data/{key}/{key}{d}.json")["song"]
        st, end = 15000 / song["bpm"], len(tracks["Inst"]) / 8
        ok((MOD / f"characters/{song['player2']}.json").exists() and (MOD / f"stages/{song['stage']}.json").exists(), f"{key}{d}: 참조 누락")
        for who in (song["player1"], song.get("gameOverChar", "bf")):
            ok(who == "bf" or (MOD / f"characters/{who}.json").exists(), f"{key}{d}: 플레이어 {who} 없음")
        mine, theirs, silent = [], [], 0
        for i, sec in enumerate(song["notes"]):
            for n in sec["sectionNotes"]:
                ok(0 <= n[1] < 8 and i * 16 * st - 1 <= n[0] < (i + 1) * 16 * st + 1, f"{key}{d}: 잘못된 노트 {n}")
                ok(n[0] + n[2] < end, f"{key}{d}: 곡이 끝난 뒤의 노트 {n}")
                who = mine if (n[1] < 4) == sec["mustHitSection"] else theirs
                who.append((n[1] % 4, n[0], n[2], len(n) > 3))
                if len(n) > 3:
                    ok((MOD / f"custom_notetypes/{n[3]}.lua").exists(), f"노트 종류 없음: {n[3]}")
                    ok(who is mine, f"{key}{d}: 도깨비불이 상대 줄에 있음")
                elif song["needsVoices"]:  # 노트 시각에 실제로 목소리가 나는지
                    v = tracks["Voices-Player" if who is mine else "Voices-Opponent"]
                    k = int((n[0] + 15) * 8)
                    silent += np.sqrt(np.mean(v[k:k + 400] ** 2)) < .03
        ok(silent == 0, f"{key}{d}: 목소리 없는 노트 {silent}개")
        for side in (mine, theirs):
            side.sort()
            for a, b in zip(side, side[1:]):
                ok(a[0] != b[0] or b[1] > a[1] + a[2] + 20, f"{key}{d}: 같은 줄 겹침 {a} {b}")
        counts.append(f"{sum(not n[3] for n in mine)}(+불 {sum(n[3] for n in mine)})")
        ok(mine and theirs, f"{key}{d}: 빈 채보")
    print(f"{title}: {len(tracks['Inst']) / 8000:.1f}초, 플레이어 노트 쉬움/보통/어려움 = {' / '.join(counts)}")
# 4. Lua: 엔진 함수를 흉내 내 모든 콜백을 실행
try:
    from lupa import LuaRuntime
except ImportError:
    bad.append("lupa가 없어 Lua 검사를 못 함")
else:
    API = set("makeLuaSprite makeAnimatedLuaSprite setScrollFactor addLuaSprite addAnimationByPrefix makeLuaText setTextFont setTextSize setTextColor setTextBorder setTextAlignment setObjectCamera addLuaText doTweenX runTimer setProperty scaleObject setPropertyFromClass playSound cameraShake cameraFlash setPropertyFromGroup".split())
    for f in MOD.rglob("*.lua"):
        for ver in ("0.6.3", "0.7.3", "1.0.4"):
            lua, calls = LuaRuntime(), []
            g = lua.globals()
            for n in API:
                g[n] = lambda *a, n=n: calls.append((n, *a))
            g.getSongPosition = lambda: 1234.0
            g.getColorFromHex = lambda h: int(h, 16)
            g.getProperty = lambda p: 2 if p == "unspawnNotes.length" else 1.0
            g.getPropertyFromGroup = lambda *a: "Dokkaebi Fire Note"
            g.curStep = 128
            g.curBeat, g.stepCrochet = 32, 101.0
            g.songName, g.crochet, g.difficulty, g.version, g.botPlay = "Bangmangi", 405.0, 2, ver, False
            try:
                lua.execute(f.read_text(encoding="utf-8"))
                for cb, args in (("onCreate", ()), ("onCreatePost", ()), ("onSongStart", ()), ("onUpdate", (.016,)), ("onStepHit", ()), ("onBeatHit", ()), ("noteMiss", (0, 1, "", False)), ("onEvent", ("Change Character", "", "")), ("onTimerCompleted", ("cardOut", 1, 0)),
                                 ("goodNoteHit", (0, 1, "Dokkaebi Fire Note", False)), ("opponentNoteHit", (0, 1, "", False)), ("onUpdatePost", (.016,))):
                    if g[cb]:
                        g[cb](*args)
            except Exception as e:
                bad.append(f"{f.name}({ver}): {e}")
            for c in calls:
                if c[0] in ("makeLuaSprite", "makeAnimatedLuaSprite"):
                    ok((MOD / f"images/{c[2]}.png").exists(), f"{f.name}: 그림 없음 {c[2]}")
                if c[0] == "playSound":
                    ok((MOD / f"sounds/{c[1]}.ogg").exists(), f"{f.name}: 소리 없음 {c[1]}")
                if c[0] == "setTextFont":
                    ok((MOD / f"fonts/{c[2]}").exists(), f"{f.name}: 글꼴 없음 {c[2]}")
            shader = any("rgbShader.enabled" in c for c in calls)
            ok(shader == ("custom_notetypes" in str(f) and ver != "0.6.3"), f"{f.name}({ver}): 셰이더 처리 오류")
print("\n".join("실패: " + b for b in bad[:30]) or "모든 검사 통과")
sys.exit(bool(bad))
