# SALES HUB redesign round 1 — 2026-12-11 (Claude)

- New default hub page `mystore` (내 매장): one-time store picker (remembered in localStorage key `cluster10-input-store`, changeable from top bar or page header), then performance input + cumulative status + this-month day list on one screen. Old `#daily` links redirect to `mystore`.
- Input date defaults to the previous day in Asia/Seoul (editable, quick 전일/오늘 chips, max today). Month follows the input date, including month/year boundaries.
- Cumulative basis shown as `M월 D일(요일)까지 누계` from the last entered date; mid-month gaps shown as `중간 N일 미입력`.
- Unsaved input is guarded: changing store/date/page/refresh asks before discarding; nothing is ever saved to another store.
- Hub sidebar: 내 매장 → 통합 현황 → 매장별 실적; 월초 관리: `월 목표 등록 (월 1회)` (FPOS upload kept) and `전년 실적 등록` (placeholder, saves nothing).
- 본사 공식 실적 tab and the dashboard HQ comparison panel removed from the hub UI only. AM 5-type upload, `/api/official` and stored data unchanged.
- Removed the "전년 동월 전체 실적이 없어…" notice. Dashboard: 누계 기준일 + 입력 상태 columns first; status measured against the previous day.
- Password policy: 2–128 chars, no leading/trailing spaces, numeric-only allowed (leading zero kept as string). AM change still requires current password; hub change AM-only and revokes hub sessions. No password in source.
- No DB migration. No API removed.
