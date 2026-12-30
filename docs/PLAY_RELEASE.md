# Play 출시

**Play에는 아직 올리지 않았다.** 아래 예약에서 비공개 테스트까지 낸다. 정식 출시, 광고·결제 켜기, 이름·패키지 변경은 사용자가 따로 정한다.

## 정한 것

- [x] 광고·결제 없이 낸다(2026-12-28 사용자 결정, D-040 그대로). 빌드는 `plain`, 아래 글과 신고 내용도 그 기준이다. 나중에 켜면 "켜면 바꿀 곳"을 함께 고친다.
- [x] Play Console(EL Studio)에 `com.jeiel85.ripplegarden` 앱이 **없다**(2026-12-28 확인: 콘솔 검색 0건, API도 Package not found). 새로 만들어야 한다.
- [x] 새 앱 자리: 2027-01-04 10:00 예약에서 미끼·때 빼고 광내고·눈썰매·알까기·장단 다음, 맨 뒤(2026-12-28 사용자 결정). 앱 만들기부터 비공개 테스트 제출까지 하고, 주간 한도에 걸리면 멈춘다.
- [x] 개인정보처리방침 주소: `https://jeiel85.github.io/ripple-garden/privacy.html`. `.github/workflows/pages.yml`이 소개 페이지(`landing/`)와 `public/privacy.html`만 내보낸다. 게임은 웹에 올리지 않는다.
- [x] 올릴 트랙: 비공개 테스트(`alpha`). 정식 출시는 정하지 않았고, 게임제작업 등록을 마쳤는지 먼저 확인한다.

## 순서

1. `npm run android` → `JAVA_HOME`을 Android Studio의 `jbr`(JDK 21)로 두고 `android/`에서 `./gradlew bundlePlainRelease`
2. `play-publish` 스킬로 업로드. 업로드 전과 후에 `-ShowTracks`로 트랙을 확인한다.
3. 버전은 `android/app/build.gradle`의 `versionCode`·`versionName`(지금 30 · 2.0.0). GitHub에도 APK를 내면 업데이트 방식과 서명 키를 채널마다 나눈다.
4. 2026-12-28에 서명한 번들(30 · 2.0.0, 10.5MB)로 업로드 예행 연습(`-DryRun`)까지 통과했다. 출시 빌드를 기기에서 켜 보지는 않았다(태블릿에는 디버그 서명 판이 있어 지우고 깔아야 한다).

## 콘솔에 넣는 값

| 항목 | 값 |
|---|---|
| 앱 이름 / 기본 언어 | 리플 가든 (Ripple Garden) / 한국어(ko-KR), 영어(en-US) |
| 패키지 | `com.jeiel85.ripplegarden` |
| 유형 / 카테고리 / 가격 | 게임 / 아케이드 / 무료 |
| 스토어 글 | `store/listing/ko-KR.md` · `en-US.md`, 출시 노트 `notes-ko.txt` · `notes-en.txt` |
| 그림 | 아이콘 `public/icon/icon-512.png`, 그래픽 `store/feature-ko.png` · `feature-en.png`(1024×500), 화면 `store/screenshots/ko` · `en`(1080×1920, 번호가 올리는 순서) |
| 개인정보처리방침 | `https://jeiel85.github.io/ripple-garden/privacy.html`(원본 `public/privacy.html`) |
| 광고 / 광고 ID | 없음 / 사용 안 함 |
| 앱 액세스 권한 | 모든 기능을 제한 없이 이용 가능 |
| 데이터 보안 | 수집·공유하는 데이터 없음 |
| 타겟층 | 18세 이상(아동 대상 아님) |
| 비공개 테스트 | 대한민국, `sitdory-tester@googlegroups.com` |
| AI 애셋 표시 | 아이콘과 그래픽은 표시, 게임 화면은 표시하지 않음(다른 게임과 같게) |

간단한 설명에는 "무료", "광고 없음", 느낌표를 넣지 않는다. 콘솔이 가격·프로모션 문구로 보고 추천에서 뺀다.

## 출시 기록

| 날짜 | 버전 | 트랙 | 결과 |
|---|---|---|---|
| 2026-12-28 | 2.0.0 (30) | — | 서명한 번들과 업로드 예행 연습까지. 콘솔에 앱이 없어 2027-01-04 예약에서 만든다 |

## 광고·결제를 켜면 바꿀 곳

`docs/MONETIZATION.md`의 순서를 따르고, 여기서는 스토어 글의 "광고와 결제가 없습니다"(두 언어), 위 표의 광고·광고 ID·데이터 보안, 빌드 이름(`bundleEarnRelease`)을 바꾼다.

## 그림 다시 만들기

`npm run dev`를 켜 두고 찍는다. 봇이 실제로 게임을 하고, 장면마다 후보가 폴더에 남는다. 그중 눈으로 골라 `store/`에 넣는다. 물길 하나에 10~40초 걸리고, 봇이 그 물길까지 못 가면 `did not happen`이라고 나오니 끝에 다른 씨앗 번호를 붙여 다시 돌린다.

```
node tools/store.mjs <폴더> ko garden            처음 화면
node tools/store.mjs <폴더> ko 0,1,2,3,4,dragon  물길(0~5)과 용
node tools/store.mjs <폴더> ko dragon 5 wide     1024×500 그림, 제목이 얹혀 나온다
```
