# CLUSTER 10 매장 업무 알림 위젯 (1단계: 로컬 시험)

기존 웹 프로젝트와 분리된 폴더입니다. 이 폴더는 기존 프로젝트에 의존성을 추가하지 않습니다.

- `ui/` 위젯 화면(HTML/CSS/JS, 외부 라이브러리 없음). Tauri 창 안에서 실행되며 브라우저에서도 시험 가능.
- `src-tauri/` Windows 프로그램 껍데기(Tauri 2). 항상 위·포커스 안 뺏음·작업표시줄 숨김·트레이·자동 실행·사용자 계정 설치(관리자 권한 불필요).
- `dev/server.mjs` 가상 데이터 시험 서버(가상 매장 TST001·TST002·TST003). `node scripts/build.mjs` 후 `node widget/dev/server.mjs`.
- `dev/shots.mjs`, `dev/am-shots.mjs` 상태별 화면 캡처·동작 점검(Playwright, 작업 공간에 설치된 것 사용).
- `docs/` 설계안, 빌드 템플릿(아직 자동 실행 안 함).

서버 쪽 변경: `worker/widget.js`(위젯 전용 경로·기기 등록), `worker/api.js`(공지 변경 차수·재확인·취소), `drizzle/0008_widget_devices.sql`, 테스트 `tests/test-widget.mjs`.
