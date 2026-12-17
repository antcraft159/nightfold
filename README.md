# 밤접이 수선국

종이 도시의 골목을 접고 덧대며 싸우는 1인용 2D 전투 게임. 현재 1단계(1-1 먹물 광장 한 판)까지 만들었다.

## 실행

Node.js 22.12 이상이 필요하다.

```sh
npm install
npm run dev        # http://localhost:5173
```

| 명령 | 하는 일 |
|---|---|
| `npm run typecheck` | TypeScript strict 검사 |
| `npm run test` | 전투 규칙 단위 시험 (`data/test-cases.json` 18건 포함) |
| `npm run test:browser` | 설치된 Chrome 으로 키보드·터치 시험. `-- webkit` 은 `npx playwright-core install webkit` 뒤에 쓴다 |
| `npm run build` / `npm run preview` | `dist/` 생성 / 로컬에서 확인 |

서버, 계정, 외부 API 는 쓰지 않는다.

## 배포

`main` 에 푸시하면 `.github/workflows/pages.yml` 이 시험과 빌드를 거쳐 GitHub Pages(https://antcraft159.github.io/nightfold/)에 올린다. 저장소 Settings → Pages → Source 가 GitHub Actions 여야 한다. `dist/` 만 공개하며 기획 원본은 올리지 않는다.

## 조작

| 명령 | PC | 터치 |
|---|---|---|
| 이동 | ← → 또는 A D | 좌우 버튼 누르기 |
| 교대 | 1 2 3 | 대원 칸 |
| 기술 | Space | 기술 버튼 |
| 병사 소환 | Q W E | 병사 버튼 |
| 일시정지 | Esc | Ⅱ 버튼 |

기본 공격은 자동이다. 파수꾼을 쓰러뜨려야 재단기의 잠금이 풀린다.

## 폴더

| 위치 | 내용 |
|---|---|
| `src/core` | 60Hz 정수 틱 전투 규칙. 화면과 브라우저를 모른다 |
| `src/input` | 키보드·포인터를 같은 명령으로 변환 |
| `src/scenes` | Phaser 전장 화면과 연출 |
| `src/ui` | 처음·전투·일시정지·결과 화면과 HUD |
| `src/data` | `first-battle.json` 읽기와 검증, 구현용 가정값 |
| `src/art`, `src/audio` | 코드로 그린 그림, 합성 효과음 |
| `tests` | 단위 시험과 브라우저 시험 |
| `docs`, `data` | 기획 원본. `first-battle.json` 만 게임에 들어간다 |

## 문서에 없어 정한 것

수치는 `src/data/battleData.ts` 의 `ASSUMED` 에 모았다.

- 포격은 1초 전에 떨어질 자리를 예고한다. 반경 1.5m 안에서 착탄점과 가장 가까운 아군 한 명이 맞는다.
- 한꺼번에 나온 적은 1m 간격으로 재단기 쪽으로 늘어서며 99m 를 넘지 않는다.
- 방패병의 저지 인원 2명은 근접 일반 적에만 적용한다. 정원이 차면 다음 적은 지나간다. 대원과 다른 병사는 인원 제한 없이 막는다.
- 강타 240 과 돌진 100 도 대원의 방어력으로 줄어든다. 강타는 범위 안의 아군 모두에게 들어간다.
- 강타의 8초는 예고 시작에서 다음 예고 시작까지다. 무력화 동안에는 이 시계도 멈춘다.
- 첫 세 대원의 기술은 대상이 없어도 쓸 수 있다.
- 이미 서 있는 대원을 다시 고르면 교대 입력이 없던 것으로 본다. 쓰러져 자동으로 바뀌는 것은 교대 대기에 넣지 않는다.
- 대원은 적과 부딪혀 막히지 않고 지나갈 수 있으며 99m 까지 갈 수 있다.
- 병사의 원거리 공격은 발사 순간 판정한다. 날아가는 모습은 연출이다.
- 작은 화면(너비 900px 미만)에서는 버튼 48px 을 지키려고 하단 비율을 28:44:28 에서 24:37:39 로 바꾼다.

## 아직 없는 것

- 첫 승리 보상(우산등, 훈련점)과 진행 저장, 나머지 대원·스테이지·보스: 2단계
- 배경 음악
- 실제 휴대폰, Firefox, Edge 확인

## 자료 출처

그림과 효과음은 모두 이 저장소의 코드로 만들었고 글꼴은 기기 기본 글꼴이다. 게임에 포함되는 외부 코드는 Phaser 4.3.0 (MIT) 하나다. 개발 도구는 Vite(MIT), Vitest(MIT), TypeScript(Apache-2.0), playwright-core(Apache-2.0)이며 결과물에 들어가지 않는다. 포함된 코드의 고지문은 빌드 때 `licenses.md` 로 함께 나간다. 상표와 출시용 검토는 하지 않았다.
