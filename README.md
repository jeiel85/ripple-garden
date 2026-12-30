# 리플 가든 (Ripple Garden) — 잉어 떼를 이끄는 물결 아케이드

![리플 가든](store/feature-ko.png)

손가락으로 잉어 떼를 이끌어 물결로 원을 그리고, 떼를 불려 여섯 폭포를 넘어 용이 되는 게임. 한 판은 1분 반~3분, 데려온 잉어는 정원에 남는다.

**[소개 페이지](https://jeiel85.github.io/ripple-garden/)** · [개인정보처리방침](https://jeiel85.github.io/ripple-garden/privacy.html)

| 장르 | 기기 | 기술 | 상태 |
|---|---|---|---|
| 아케이드 | Android | TypeScript · three.js · Capacitor | Google Play 비공개 테스트 준비 중 |

- 끌면 떼가 따라오고, 지나온 물결과 만나 **원이 닫히면** 그 안의 물고기가 모두 합류하고 연꽃이 피고 적은 물러난다.
- 폭포마다 필요한 수가 있다. 앞 웅덩이에서 원을 세 번 그리면 가장 높이 뛴다.
- 폭포를 넘을 때마다 카드 하나를 고른다. 여섯째 폭포를 넘으면 용이 되어 별을 모은다.
- 이름난 잉어 18종은 원으로만 잡히고, 폭포를 넘으면 정원에 남는다. 번 금전으로 정원을 놓고 잉어를 키우면 다음 판이 세진다.

2.0.0에서 처음부터 다시 만들었다(D-041). 1.0 후보까지의 Godot 판은 `v1.0.0-rc.*` 태그에 있다.

## 실행

Node 22.18 이상.

```bash
npm ci
npm run dev        # http://localhost:3188
npm test           # 규칙·손 입력·저장 시험
npm run build      # dist/
```

안드로이드(Android Studio의 JDK 필요):

```bash
npm run android                       # 빌드 후 android/로 복사
cd android && ./gradlew assemblePlainDebug
```

| 빌드 | 들어 있는 것 |
|---|---|
| `plain` (기본) | 게임만. 광고 SDK·결제 라이브러리·광고 ID 권한이 없다. |
| `earn` | 보상형 광고와 Google Play 결제. 지금은 시험용 광고 ID다. [docs/MONETIZATION.md](docs/MONETIZATION.md) |

릴리스 서명은 `.keystore/release-signing.properties`(git 제외)나 `ANDROID_KEYSTORE_*` 환경 변수로 한다.

## 구조 — MVC

규칙이 화면을 모르게 나눴다. 그래서 화면 없이 봇으로 수천 판을 돌려 재미와 균형을 잰다.

| 폴더 | 책임 |
|---|---|
| `src/sim` (모델) | 한 판의 규칙: 떼·물결·원·적·폭포·카드. 시계도 화면도 소리도 모른다. 일어난 일은 `events`로만 알린다. |
| `src/meta` (모델) | 판 밖의 성장과 저장: 정원, 잉어, 일감, 문, 보상 한도. 기기가 더워질 때 그림을 얼마나 줄일지도 여기서 정한다(`heat.ts`). |
| `src/view` (뷰) | three.js 그림: 잔물결 시뮬레이션, 굴절하는 수면, 물길 지형, 동물, 용, 정원. |
| `src/ui` (뷰) | 글자와 버튼: 홈·판·카드·결과·도감·설정. |
| `src/audio` · `src/platform` | 소리 / 안드로이드 광고·결제·진동·뒤로 가기·발열 읽기. |
| `src/game.ts` (컨트롤러) | 입력을 규칙에 넘기고, 규칙의 `events`를 그림·소리·진동·화면으로 옮긴다. |
| `src/hand.ts` | 손가락 이동량과 화면 폭. 어떤 원이 닫히는지를 정하므로 시험이 지킨다. |

MVC를 고른 까닭: 화면이 상태를 한 방향으로만 읽고, 바뀌는 곳이 컨트롤러 한 곳이면 충분하다. 뷰모델이나 더 많은 계층은 지금 규모에 필요하지 않다.

## 도구

| 명령 | 하는 일 |
|---|---|
| `node tools/bots.ts 40 1 okay` | 실력별 봇이 판을 돌려 승률·떼·수입을 잰다 |
| `node tools/career.ts okay 80` | 판을 이어 돌려 정원·잉어·문이 열리는 속도를 잰다 |
| `node tools/flows.mjs` | 실제 터치로 처음부터 끝까지 걸어 본다 (dev 서버 필요) |
| `node tools/device.mjs <시리얼> out` | 연결된 기기에서 한 판을 돌려 프레임·터치·소리·진동·뒤로 가기를 본다. 화면을 차지하므로 기기를 비우고 돌린다 |
| `node tools/cost.mjs <시리얼 또는 주소>` | 한 장면을 그리는 데 드는 시간을 부분별로 잰다. 기기가 뜨거우면 값이 달라지니 식힌 뒤 짧게 잰다 |
| `node tools/soak.mjs <시리얼> 20` | 봇이 판을 이어 가는 동안 15초마다 프레임·크기·온도를 적는다. 손이 닿거나 48°C가 되면 멈춘다. 앱을 먼저 앞에 띄운다 |
| `node tools/power.mjs <무선 ADB 주소>` | 판이 도는 동안 부분을 하나씩 끄며 배터리에서 나가는 전력(W)을 잰다. 케이블을 빼야 읽힌다 |
| `python tools/audio/make.py` | 모든 소리와 음악을 만든다 (ffmpeg 필요) |
| `python tools/art/tex.py` · `beasts.py` | 물길 질감과 동물 모양 |
| `node tools/art/thumbs.mjs` · `python tools/art/icon.py` | 도감 그림 / 아이콘 크기별 자르기 |
| `python tools/font/subset.py` | 글꼴을 게임이 쓰는 글자만 남긴다. **문구를 바꾸면 다시 돌린다** |

그림과 소리의 규칙은 [docs/STYLE.md](docs/STYLE.md), 남은 일은 [BACKLOG.md](BACKLOG.md), 결정은 [DECISIONS.md](DECISIONS.md)에 있다.

저장소는 개발 과정을 보여 주려고 공개한 것이며 오픈소스가 아니다. 모든 권리 보유: [LICENSE](LICENSE). 출시에 쓰는 글과 그림은 [docs/PLAY_RELEASE.md](docs/PLAY_RELEASE.md)에 정리했다.

글꼴: Hahmlet, Pretendard (SIL OFL 1.1). 엔진: three.js, Capacitor (MIT).
