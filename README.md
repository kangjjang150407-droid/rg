# 흑운회 제3조장 미네 — 전투 애니메이션

무너진 거리의 용진빌딩 앞에서 미네가 붉은 그림자 분신과 겨루는 25초 분량의 실시간 전투 시네마틱입니다. Three.js(WebGL)로 동작합니다.

## 실행

`index.html`을 브라우저로 열고 **재생**을 누릅니다. Three.js를 CDN에서 받으므로 인터넷 연결이 필요합니다.

- 화면 클릭 또는 스페이스바: 재생/일시정지
- 슬라이더: 구간 이동
- 기기 성능이 부족하면 해상도를 자동으로 낮춥니다.

## 구성

| 파일 | 역할 |
|---|---|
| `js/choreo.js` | 전투 연출: 동작, 이펙트, 카메라, 효과음 시간표 |
| `js/actor.js` | 2.5D 스프라이트 배우: 포즈 전환, 잔상, 림 라이트, 소멸 |
| `js/vfx-mine.js` | 미네 전용 VFX: 타원 검기, 불꽃 창 베기, 가시 폭발, 돌진, 구름 문양, 불기둥 |
| `js/vfx.js` | 공용 VFX: 불꽃, 연기, 암석, 균열, 번개, 오라 |
| `js/world.js` | 무대: 배경 원화를 두 층으로 나눈 거리, 돌바닥 반사, 안개, 가로등, 흩날리는 종이 |
| `js/post.js` | 후처리: 블룸, 모션 블러, 화면 왜곡과 절단, 임팩트 프레임 |
| `js/sprites.js`, `js/bg.js`, `js/mix.js` | 자동 생성된 스프라이트, 배경, 사운드 데이터 |

모든 이펙트는 시간의 함수로 계산하므로 어느 지점으로 이동해도 같은 장면이 나옵니다.

## 상대 캐릭터 교체

`js/choreo.js`의 `B`가 상대입니다. 지금은 `shadow: true`로 미네 스프라이트를 붉은 그림자로 바꿔 씁니다. 새 캐릭터의 포즈를 `tools/build_sprites.py`에 추가하고 `F(B, …)`의 포즈 이름을 바꾸면 됩니다.

## 배경 교체

`tools/build_bg.py`에 1280×768 배경 이미지를 넣으면 `js/bg.js`가 만들어집니다. 건물 위치나 지평선이 다르면 `js/world.js`의 `makeStreet()`에 있는 픽셀 좌표를 맞춥니다.

## 제작 도구

```bash
python3 tools/extract.py <GIF 폴더> <프레임 폴더>            # GIF 고유 프레임 추출
python3 tools/build_sprites.py <이미지 폴더> <프레임 폴더>   # 업스케일 후 내장
python3 tools/build_bg.py <배경 이미지>                      # 배경 내장
node tools/render.mjs <three 폴더> out.mp4 --w 1920 --h 1080  # 프레임 단위 영상 렌더링
node tools/render.mjs <three 폴더> - --events ev.json        # 효과음 시간표 내보내기
python3 tools/mix.py ev.json <SFX 폴더> mix.wav              # 사운드 믹스
```

캐릭터와 배경 이미지, `kuroboss`, `human` 효과음은 제공받은 자료입니다. 북, 저음, 천둥 소리는 합성했습니다.
