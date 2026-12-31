#!/bin/bash
# 완성 MP4를 30MB 이하 조각과 목록(video/parts.json)으로 나눈다. 사용법: bash tools/pack_video.sh <영상.mp4>
set -e; mkdir -p video; rm -f video/battle-* video/parts.json
split -b 30M -d --additional-suffix=.bin "$1" video/battle-
mv video/battle-00.bin video/battle-00.mp4 # 첫 조각에는 MP4 머리 정보가 있어 확장자를 맞춘다
printf '{"name":"mine-vs-jaro-1440p60.mp4","size":%s,"parts":[%s]}\n' "$(stat -c %s "$1")" "$(cd video; ls battle-* | sed 's/.*/"&"/' | paste -sd,)" > video/parts.json; cat video/parts.json
