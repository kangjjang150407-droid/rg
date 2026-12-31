# 미네 대 자로: 전투 애니메이션

무너진 거리의 용진빌딩 앞에서 흑운회 제3조장 미네와 대검의 자로가 겨루는 50초 분량의 실시간 전투 시네마틱입니다. Three.js(WebGL)로 동작합니다.

## 실행

`index.html`을 브라우저로 열고 **재생**을 누릅니다. Three.js를 CDN에서 받으므로 인터넷 연결이 필요합니다.

- 화면 클릭 또는 스페이스바: 재생/일시정지
- 슬라이더: 구간 이동
- 최대 2560×1440으로 그립니다. 기기 성능이 부족하면 무거운 효과를 먼저 줄이고, 그래도 느리면 해상도를 낮춥니다.

## 구성

| 파일 | 역할 |
|---|---|
| `js/choreo.js` | 도입, 각성, 마지막 일격과 결말 연출, 공통 연출 도구 |
| `js/choreo2.js` | 추가 전투 연출 22초와 전체 편집 순서(`buildMovie`) |
| `js/actor.js` | 2.5D 스프라이트 배우: 포즈 전환, 잔상, 림 라이트, 소멸 |
| `js/vfx-mine.js` | 미네 전용 VFX: 타원 검기, 불꽃 창 베기, 가시 폭발, 돌진, 구름 문양, 불기둥 |
| `js/vfx-jaro.js` | 자로 전용 VFX: 붓 원형 검기, 교차 창 베기, 수평 광선, 노란 지면 폭발 |
| `js/vfx-ref.js` | 참고 영상과 프레임 단위로 비교해 맞춘 핵심 VFX: 황금 타원 검기, 황금 줄기 베기, 붓 고리, 쐐기 베기, 형광선 |
| `js/vfx.js` | 공용 VFX: 불꽃, 연기, 암석, 균열, 번개, 오라 |
| `js/world.js` | 무대: 배경 원화를 두 층으로 나눈 거리, 돌바닥 반사, 안개, 가로등, 흩날리는 종이 |
| `js/post.js` | 후처리: 블룸, 모션 블러, 화면 왜곡과 절단, 임팩트 프레임 |
| `js/sprites.js`, `js/bg.js`, `js/mix.js` | 자동 생성된 스프라이트, 배경, 사운드 데이터 |

모든 이펙트는 시간의 함수로 계산하므로 어느 지점으로 이동해도 같은 장면이 나옵니다.

## 캐릭터 포즈

`js/choreo.js`의 `A`가 미네, `B`가 자로입니다. 자로의 포즈 이름은 `j`로 시작하고, 붉은 검을 뽑은 뒤의 이도류 포즈는 `jr`로 시작합니다. 포즈를 더하려면 `tools/build_sprites.py`에 발 위치와 검 끝 좌표를 적고 다시 실행합니다.

## 배경 교체

`tools/build_bg.py`에 1280×768 배경 이미지를 넣으면 `js/bg.js`가 만들어집니다. 건물 위치나 지평선이 다르면 `js/world.js`의 `makeStreet()`에 있는 픽셀 좌표를 맞춥니다.

## 제작 도구

```bash
python3 tools/extract.py <GIF 폴더> <프레임 폴더>            # GIF 고유 프레임 추출
pip install ncnn scipy pillow numpy   # 업스케일 도구
export SR_MODEL=<모델 폴더>            # realesrgan-ncnn-py 패키지 안의 models 폴더
python3 tools/build_sprites.py <이미지 폴더> <미네 프레임> <자로 프레임>   # 업스케일 후 내장
python3 tools/build_bg.py <배경 이미지>                      # 배경 내장
node tools/render.mjs <three 폴더> out.mp4 --w 1920 --h 1080  # 프레임 단위 영상 렌더링
bash tools/pack_video.sh <완성 영상.mp4>                       # 페이지의 "영상 다운로드" 버튼용 조각 만들기 (video/, 저장소에는 올리지 않음)
node tools/render.mjs <three 폴더> - --events ev.json        # 효과음 시간표 내보내기
python3 tools/mix.py ev.json <SFX 폴더> mix.wav              # 사운드 믹스
```

캐릭터와 배경 이미지, `kuroboss`, `zilu`, `blackmyo`, `human` 효과음은 제공받은 자료입니다. 북, 저음, 천둥 소리는 합성했습니다.
