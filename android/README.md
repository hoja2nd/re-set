# RE:SET Android

현재 웹 앱을 APK에 포함하는 Android 앱입니다. 로컬 서버나 인터넷 연결 없이 실행됩니다.

- 앱 이름: RE:SET
- 패키지: com.resetclock.app
- 버전: 1.1.6 (versionCode 9)
- 최소 운영체제: Android 8.0 (API 26)
- 대상 SDK: Android 16 (API 36)
- 권한: 진동, 알림, Live Update 승격 요청, 정확한 타이머 알람
- 실행 중 화면 켜짐 유지, 기기 진동, 테마에 맞는 시스템 바, 뒤로 가기로 설정 닫기 지원
- 프리셋·언어·색상·현재 목표를 기기에 저장
- 마지막 세트 직전 버튼 터치로부터 0.7초 후, 원이 채워지고 나면 중앙 버튼을 ‘세트 끝내기’로 표시. 누르면 휴식 시간·TARGET을 새로 설정하지 않고 세트 원을 비우며 진행·완료 알림과 완료 예약을 취소. 종료 상태를 저장해 홈 이동·앱 재실행 시 다시 알림을 게시하지 않음. 1세트는 처음부터 ‘세트 끝내기’ 표시
- 길게 눌러 세트를 비울 때도 효과가 시작되는 즉시 알림·완료 예약 취소. 애니메이션 중 홈 이동 및 앱 재실행 시에도 알림 중단 상태 유지. 다음 휴식 시작 시 다시 예약
- 웹 앱과 APK는 각각 별도의 저장 공간을 사용
- 상태 표시줄·내비게이션·카메라 영역의 여백을 한 번만 적용
- 숫자 폰트를 APK 안에 포함하고 숫자·원을 실제 패널 크기에 맞춰 조절
- 홈으로 이동하면 TARGET 알림 표시, Android 16에서는 상태바 칩 표시 요청
- 진행·완료 모두 0~9의 TARGET 리소스 아이콘 사용. 칩 권한이 있어도 실제 승격되지 않으면 일반 상태바 숫자 아이콘으로 표시. 아이콘 색은 시스템 설정을 따름
- TARGET 한 자리와 테마 독립 포인트 색 전달. Mono 배경만 Light 미색 / Dark 쥐색. 칩 글자색과 배경색의 최종 표현은 시스템이 결정
- Android 16 초기 버전의 colorized 조건과 이후 버전의 명시적 승격 요청 조건을 각각 처리
- AlarmManager와 비공개 Receiver로 휴식 완료를 처리합니다. 앱이 보일 때는 짧게 한 번 진동하고, 홈 화면이나 잠금 화면에서는 ‘휴식 완료’ 알림 채널이 진동을 담당합니다. 진단 복사에서 정확한 알람 권한과 완료 채널의 중요도·진동 설정을 확인할 수 있습니다.
- 알림 게시 후 및 앱 복귀 직전에 getActiveNotifications의 시스템 FLAG_PROMOTED_ONGOING을 기록. 권한·후보 적격 여부와 실제 승격 결과를 구분하고 최근 진행·완료 결과를 따로 보관
- 앱 설정에서 실시간 알림/일반 알림 시스템 설정 열기 및 진단 복사. 진단은 사용자 기기에 저장하며 외부 전송 없음
- Samsung 칩 텍스트는 TARGET 한 자리로 명시. 관찰된 One UI extras와 지원 메타데이터를 추가하지만 삼성의 허용 앱 제한을 우회하지 않음. 일반 상태바는 숫자 아이콘, 삼성 페블은 장식 원 아이콘과 TARGET 텍스트 요청
- 알림 열기는 명시적인 MainActivity PendingIntent와 OPEN_CLOCK 액션 사용. singleTop 재사용과 onNewIntent 처리로 앱의 기본 시계 화면 복귀

## 빌드

JDK와 Android SDK platform 36 / build-tools 35.0.1이 필요합니다. Gradle이나 Node 패키지 설치는 필요 없습니다.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\android\build-apk.ps1
```

이 PC에서는 SDK를 `%LOCALAPPDATA%\ResetClockBuild\sdk`에 준비했습니다. 다른 경로라면 `-SdkRoot`를 지정하세요. JDK 경로는 `javac` 명령에서 찾으며 `-JdkRoot`로 직접 지정할 수 있습니다.

결과: `dist\RE-SET-1.1.6.apk`. 빌드 시 현재 HTML/CSS/JS와 아이콘·숫자 폰트를 다시 포함합니다. 서명·ZIP 정렬·패키지 정보를 검증하고 SHA-256 파일도 생성합니다. 기존 버전 위에 업데이트로 설치할 수 있습니다.

알림 숫자 PNG를 다시 만들려면 `android/generate-notification-icons.ps1`을 실행합니다. 24dp 크기의 흰색 알파 마스크를 4배 해상도에서 생성하며 배경은 투명합니다.

숫자 폰트는 Inter Display ExtraLight이며 SIL Open Font License 1.1을 따릅니다. 원본과 라이선스를 `assets/fonts`에 보관하고 APK에도 함께 포함합니다.

## 다음 버전

`AndroidManifest.xml`의 versionCode를 증가시키고 versionName을 변경한 뒤 다시 빌드하세요. `android\.signing`의 키와 암호 파일은 같은 사용자 계정만 접근할 수 있도록 보호됩니다. 이 폴더를 보관해야 이후 버전을 기존 앱의 업데이트로 설치할 수 있습니다. 공유하는 파일은 APK만으로 충분합니다.

Android 13 이상에서는 첫 휴식 시작 시 알림 권한을 요청합니다. Android 12에서 알람 권한이 없으면 부정확한 시스템 알람으로 대체되어 완료 알림이 늦을 수 있습니다. Android 13 이상에서는 앱의 핵심 타이머 기능에 USE_EXACT_ALARM을 사용합니다. 강제 종료·재부팅 시 진행 알림 복원은 보장되지 않습니다.

칩은 지원되는 OS/One UI 및 사용자 알림 설정이 허용해야 표시됩니다. 실기기가 연결되어 있지 않아 S25에서의 칩 승격과 시스템 색 표현은 직접 검증하지 못했습니다. 웹 UI는 280×480, 360×780, 412×850에서 확인했습니다.

One UI 8.5에서 확인 순서: 최신 APK 업데이트 설치 → 새 휴식 시작 → 홈 화면에서 확인 → 앱 복귀 → 설정 → 상태바 알림 → 진단 복사. `progress.promoted`는 시스템 승격 플래그이며 페블의 실제 표시에 대한 검사 결과가 아닙니다. 사용자가 보낸 1.1.1 진단은 promoted=true이나 실제 화면은 숫자 아이콘이었습니다. 페블이 안 보이면 ‘One UI 표시 설정’에서 개발자 옵션의 ‘모든 앱의 실시간 알림’을 확인합니다. 앱에서 이 시스템 제한을 해제할 수는 없습니다.

페블 첫 터치를 알림 펼침으로 처리하는 SystemUI에서는 contentIntent가 그 다음 알림 열기 단계에서 실행됩니다. 단일 터치로 앱 실행을 강제하는 공개 Android API는 제공되지 않습니다. 완료 상태는 공개 Live Update 조건에 맞지 않으므로 일반 숫자 알림입니다.

참조: [Android Live Updates](https://developer.android.com/develop/ui/views/notifications/live-update), [One UI ongoing-activity 조사](https://akexorcist.dev/live-notifications-and-now-bar-in-samsung-one-ui-7-as-developer-en/), [Android 16 chip 터치 구현](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-qpr2-release/packages/SystemUI/src/com/android/systemui/statusbar/chips/ui/viewmodel/OngoingActivityChipViewModel.kt).
