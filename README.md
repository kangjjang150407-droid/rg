# 도깨비 야시장 (Dokkaebi Night)

Friday Night Funkin' **Psych Engine**용 오리지널 모드입니다. 야시장에서 방망이를 마이크 삼아 노래하는 도깨비 「깨비」와 세 곡을 겨룹니다.
캐릭터, 배경, 음악, 채보는 모두 이 모드를 위해 새로 만들었습니다.

| 곡 | BPM | 특징 |
|---|---|---|
| Yasijang (야시장) | 124 | 느긋한 첫 곡 |
| Bangmangi (방망이) | 148 | 연타와 주고받기 |
| Dokkaebibul (도깨비불) | 172 | 불 노트 등장(보통·어려움), 깨비가 체력을 조금씩 깎음 |

## 설치
1. Psych Engine을 준비합니다(0.7.3 또는 1.0 계열 권장). 엔진은 이 저장소에 들어 있지 않습니다.
2. `dokkaebi-night` 폴더를 통째로 엔진의 `mods` 폴더에 넣습니다. 예: `PsychEngine/mods/dokkaebi-night/pack.json`
3. 게임의 Mods 메뉴에서 모드를 켜고, Story Mode나 Freeplay에서 고릅니다.

플레이어와 여자친구 캐릭터는 엔진에 들어 있는 `bf`, `gf`를 불러 씁니다.

## 도깨비불 노트
빨간 불꽃 노트는 **누르지 말고 지나가게** 두세요. 누르면 체력이 크게 줄어듭니다.

## 쫀득한 움직임
`dokkaebi-night/scripts/squash.lua`가 모든 캐릭터에 스프링 움직임을 줍니다. 파일 위쪽의 `POWER`(세기), `SPEED`(빠르기), `DAMP`(작을수록 오래 출렁임), `CAMERA`(카메라 끌림)로 조절합니다.

## 직접 고치기
- 가락과 곡 구성: `tools/songs.py`
- 그림: `tools/art.js`
- 불 노트 피해량: `dokkaebi-night/custom_notetypes/Dokkaebi Fire Note.lua`의 `DAMAGE`

```bash
pip install numpy pillow lupa      # ffmpeg, Node.js, Playwright도 필요
node tools/art.js /tmp/frames      # 그림
python3 tools/build.py /tmp/frames # 시트, 음악, 채보, 설정(JSON은 덮어씀)
python3 tools/check.py             # 자동 검사
python3 tools/preview.py out.mp4 dokkaebibul 4 20  # 모의 미리보기 영상
```

## 추가 상대 위크
`tools/guest.py`는 따로 가진 원본 그림·음성·Spine 파일로 추가 위크(곡 「선홍」)를 만듭니다. 원본과 결과물은 권리 문제 때문에 이 저장소에 넣지 않습니다.
`tools/player.py`는 같은 방식으로 플레이어 캐릭터를 만들어 모드 **복사본**(`MOD_DIR`)의 모든 곡에 적용합니다.
`tools/bgm.py`는 가진 음악의 박자에 맞춰 채보를 자동으로 만들고 배경을 교체합니다(모드 복사본에만 적용).
Spine 대기 동작은 먼저 `tools/spine_frames.js`로 프레임을 뽑습니다.

## 글꼴
Black Han Sans (SIL Open Font License, `dokkaebi-night/fonts/BlackHanSans-OFL.txt`)
