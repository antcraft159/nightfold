# 자료 출처와 제작 대장

2026-12-17 기준. 편성표(xlsx)의 제작 대장 기준에 맞춰 **새 항목은 모두 '미검토'에서 시작**한다. 아래의 '확인함'은 파일과 이용 조건을 직접 읽었다는 뜻이며 법률 검토를 마쳤다는 뜻이 아니다.

## 게임에 들어가는 것

| 항목 | 위치 | 만든 방법 | 상태 |
|---|---|---|---|
| 대원 15명, 병사, 적, 보스, 설치물 그림 | `src/art/paper.ts`, `src/art/campaign.ts` | `data/core.json` 의 실루엣 문장을 보고 Claude 가 도형 코드로 작성. 외부 그림을 불러오거나 따라 그리지 않음 | 미검토 |
| 배경 9종 | `src/art/campaign.ts` 의 `THEMES` | 같은 방식의 코드 | 미검토 |
| 화면 구성과 효과 | `src/ui`, `src/scenes`, `src/style.css` | 설계서의 배치와 신호 규칙으로 작성 | 미검토 |
| 효과음 23종 | `src/audio/Sound.ts` | 실행 중 합성. 녹음물이나 음원 파일 없음 | 미검토 |
| 배경 음악 | 없음 | 만들지 않음 | 해당 없음 |
| 글꼴 | 기기 기본 글꼴 | 글꼴 파일을 배포하지 않음 | 확인함 |
| 문구, 이름, 수치 | `docs`, `data` 의 기획 원본 | 사용자의 기획안 | 미검토 |
| three.js 0.187.0 (MIT) | npm `three` | 입체 전장. 고지문을 `licenses.md` 로 배포 | 확인함 |
| Phaser 4.3.0 (MIT) | npm `phaser` | 평면 전장(예비). 고지문을 `licenses.md` 로 배포 | 확인함 |
| Phaser 안에 묶인 코드 | `NOTICES.md` | eventemitter3(MIT), Earcut(ISC), Simplify.js(BSD-2), Matter.js(MIT) 등 | 부분 확인 |

Phaser 안의 코드 가운데 eventemitter3, Earcut, Simplify.js 는 원문 고지를 파일에서 그대로 옮겼다. Matter.js, gl-matrix, base64-arraybuffer 는 원문 파일이 함께 들어 있지 않아 알려진 저작자 이름으로 적었으니 출시 전에 각 저장소의 LICENSE 와 맞춰 봐야 한다. 이 게임은 물리 엔진을 쓰지 않는다.

## 만들 때만 쓰는 것 (배포 파일에 없음)

| 이름 | 버전 | 이용 조건 |
|---|---|---|
| Vite | 8.4.4 | MIT |
| Vitest | 5.1.2 | MIT |
| TypeScript | 7.0.2 | Apache-2.0 |
| playwright-core | 1.66.0 | Apache-2.0 |
| fake-indexeddb | 6.2.9 | Apache-2.0 |
| @types/node | 26.6.12 | MIT |

## 제작 도구

| 도구 | 쓴 곳 | 남은 확인 |
|---|---|---|
| Claude Code | 코드, 그림 코드, 효과음 코드, 시험 | 출시할 때의 약관과 결과물 이용 조건을 사용자가 확인하고 날짜를 남긴다 |

## 출시 전에 사람이 할 일

- [ ] 게임명 '밤접이 수선국', 'Nightfold' 와 띄어쓰기·발음이 비슷한 이름의 상표 검색 (KIPRIS 와 출시 지역). **하지 않았다.**
- [ ] 대원 15명의 흑백 축소 그림을 보고 특정 작품의 인물이 떠오르는지 확인
- [ ] 시작부터 결과까지의 화면을 기존 게임과 비교
- [ ] 위 표의 '미검토', '부분 확인' 항목 정리와 검토일 기록
- [ ] 편성표의 제작 대장에 같은 내용을 옮겨 적기 (원본 xlsx 는 바꾸지 않았다)
