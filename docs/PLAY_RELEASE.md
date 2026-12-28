# Play 출시

**아직 아무것도 올리지 않았다.** 푸시, main 합치기, Play 업로드와 제출은 사용자가 정한 뒤에 한다.

## 정해야 하는 것

- [ ] 광고·결제를 켤지. 지금 글과 신고 내용은 모두 **없는 빌드(`plain`)** 기준이다. 켜면 아래 "켜면 바꿀 곳"을 함께 고친다.
- [ ] Play Console에 `com.jeiel85.ripplegarden` 앱이 이미 있는지. 공개 페이지는 404였고 콘솔은 아직 보지 않았다. 없으면 새 앱을 만들어야 하며, 새 앱은 한 주에 만들 수 있는 수가 정해져 있다.
- [ ] 올릴 트랙. 정식 출시라면 게임제작업 등록을 마쳤는지 먼저 확인한다.

## 순서

1. `npm run android` → `JAVA_HOME`을 Android Studio의 `jbr`(JDK 21)로 두고 `android/`에서 `./gradlew bundlePlainRelease`
2. `play-publish` 스킬로 업로드. 업로드 전과 후에 `-ShowTracks`로 트랙을 확인한다.
3. 버전은 `android/app/build.gradle`의 `versionCode`·`versionName`(지금 30 · 2.0.0). GitHub에도 APK를 내면 업데이트 방식과 서명 키를 채널마다 나눈다.

## 콘솔에 넣는 값

| 항목 | 값 |
|---|---|
| 앱 이름 / 기본 언어 | 리플 가든 (Ripple Garden) / 한국어(ko-KR), 영어(en-US) |
| 유형 / 카테고리 / 가격 | 게임 / 아케이드 / 무료 |
| 스토어 글 | `store/listing/ko-KR.md` · `en-US.md`, 출시 노트 `notes-ko.txt` · `notes-en.txt` |
| 그림 | 아이콘 `public/icon/icon-512.png`, 그래픽 `store/feature-ko.png` · `feature-en.png`(1024×500), 화면 `store/screenshots/ko` · `en`(1080×1920, 번호가 올리는 순서) |
| 개인정보처리방침 | 원본 `public/privacy.html`. 공개 주소는 웹에 올린 뒤 정한다 |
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
