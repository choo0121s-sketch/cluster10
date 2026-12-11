# CLUSTER 10 — AM WORKSPACE + SALES HUB

Cloudflare Workers + D1 + KV로 운영하는 11개점 공동 매출 관리 시스템.

## 배포 구조
- `wrangler.toml`: Worker 이름 `cluster10`, D1 `DB`(cluster10-db), KV `FILES`(첨부·사진·서버 백업).
  D1·KV id는 비워 두면 첫 배포 때 자동 생성·연결된다.
- DB 표는 Worker가 첫 요청 때 `drizzle/*.sql`을 적용해 스스로 만든다(`cf_schema` 표에 기록).
- Cloudflare 대시보드의 Git 연결(Workers Builds)로 `main`에 올라가면 자동 배포된다.

## 첫 비밀번호
- 대시보드 > Worker > Settings > Variables and Secrets 에 **Secret** `AM_INITIAL_PASSWORD` 추가.
- AM으로 그 비밀번호로 처음 로그인하면 운영 비밀번호로 바꾸라는 화면이 나온다.
- 허브 비밀번호는 AM 관리자 설정에서 정한다. 이후 `AM_INITIAL_PASSWORD`는 지워도 된다.
- 비밀번호·토큰은 저장소에 절대 넣지 않는다.

## 데이터 이전
기존 사이트 AM 관리자 설정 > 백업 및 복구 > "전체 백업 ZIP 받기" → 새 사이트 같은 화면 "백업 ZIP 복구".

## 로컬 확인
`node scripts/build.mjs` 후 테스트: `node tests/test-domain.mjs` 등 (README의 START_HERE 기준).
