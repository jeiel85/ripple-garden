# Play 출시

**아직 아무것도 올리지 않았다.** 푸시, main 합치기, Play 업로드와 제출은 사용자가 정한 뒤에 한다.

## 정한 것과 남은 것

- [x] 광고·결제 없이 낸다(2026-12-28 사용자 결정, D-040 그대로). 빌드는 `plain`, 아래 글과 신고 내용도 그 기준이다. 나중에 켜면 "켜면 바꿀 곳"을 함께 고친다.
- [x] Play Console(EL Studio)에 `com.jeiel85.ripplegarden` 앱이 **없다**(2026-12-28 확인: 콘솔 검색 0건, API도 Package not found). 새로 만들어야 한다.
- [ ] 새 앱 자리. 2026-12-28에 "새 앱 생성의 주간 한도에 도달했습니다"로 막혔고, 이미 예약된 다섯 게임(12-31, 1-4)이 앞에 있다. 이 게임의 차례는 사용자가 정한다.
- [ ] 개인정보처리방침 주소. 앱 신고에 공개 주소가 있어야 하는데 이 저장소는 GitHub Pages가 꺼져 있다. main에 합치고 Pages를 켜야 `https://jeiel85.github.io/ripple-garden/privacy.html`이 생긴다.
- [ ] 올릴 트랙. 새 앱은 비공개 테스트부터다. 정식 출시라면 게임제작업 등록을 마쳤는지 먼저 확인한다.

## 순서

1. `npm run android` → `JAVA_HOME`을 Android Studio의 `jbr`(JDK 21)로 두고 `android/`에서 `./gradlew bundlePlainRelease`
2. `play-publish` 스킬로 업로드. 업로드 전과 후에 `-ShowTracks`로 트랙을 확인한다.
3. 버전은 `android/app/build.gradle`의 `versionCode`·`versionName`(지금 30 · 2.0.0). GitHub에도 APK를 내면 업데이트 방식과 서명 키를 채널마다 나눈다.
4. 2026-12-28에 서명한 번들(30 · 2.0.0, 10.5MB)로 업로드 예행 연습(`-DryRun`)까지 통과했다. 출시 빌드를 기기에서 켜 보지는 않았다(태블릿에는 디버그 서명 판이 있어 지우고 깔아야 한다).

## 콘솔에 넣는 값

| 항목 | 값 |
|---|---|
| 앱 이름 / 기본 언어 | 리플 가든 (Ripple Garden) / 한국어(ko-KR), 영어(en-US) |
| 유형 / 카테고리 / 가격 | 게임 / 아케이드 / 무료 |
| 스토어 글 | `store/listing/ko-KR.md` · `en-US.md`, 출시 노트 `notes-ko.txt` · `notes-en.txt` |
| 그림 | 아이콘 `public/icon/icon-512.png`, 그래픽 `store/feature-ko.png` · `feature-en.png`(1024×500), 화면 `store/screenshots/ko` · `en`(1080×1920, 번호가 올리는 순서) |
| 개인정보처리방침 | 원본 `public/privacy.html`, 주소는 위 남은 것 참고 |
| 광고 / 광고 ID | 없음 / 사용 안 함 |
| 앱 액세스 권한 | 모든 기능을 제한 없이 이용 가능 |
| 데이터 보안 | 수집·공유하는 데이터 없음 |
| 타겟층 | 18세 이상(아동 대상 아님) |
| AI 애셋 표시 | 새로 올리는 이미지는 모두 표시(2026-12-24 결정) |

간단한 설명에는 "무료", "광고 없음", 느낌표를 넣지 않는다. 콘솔이 가격·프로모션 문구로 보고 추천에서 뺀다.

## 광고·결제를 켜면 바꿀 곳

`docs/MONETIZATION.md`의 순서를 따르고, 여기서는 스토어 글의 "광고와 결제가 없습니다"(두 언어), 위 표의 광고·광고 ID·데이터 보안, 빌드 이름(`bundleEarnRelease`)을 바꾼다.

## 그림 다시 만들기

`npm run dev`를 켜 두고 찍는다. 봇이 실제로 게임을 하고, 장면마다 후보가 폴더에 남는다. 그중 눈으로 골라 `store/`에 넣는다. 물길 하나에 10~40초 걸리고, 봇이 그 물길까지 못 가면 `did not happen`이라고 나오니 끝에 다른 씨앗 번호를 붙여 다시 돌린다.

```
node tools/store.mjs <폴더> ko garden            처음 화면
node tools/store.mjs <폴더> ko 0,1,2,3,4,dragon  물길(0~5)과 용
node tools/store.mjs <폴더> ko dragon 5 wide     1024×500 그림, 제목이 얹혀 나온다
```
