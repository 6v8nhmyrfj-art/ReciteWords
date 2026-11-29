# Class screenshots and daily activity

The screenshot picker selects one cohort, then renders only that cohort's real
students, totals, weekly progress and active pinned-task statuses. “更换班级”
returns to the picker; the normal teacher overview remains unchanged.

The existing `rw_passed_periods()` API now returns daily activity counts, with
`metric: daily_activity_words`. The profile labels these as “今日打卡 / 本周打卡 /
本月打卡 / 本年打卡”, not vocabulary mastery.

Included events: correct learning/review answers, weekly checks, classroom passes,
correct group-test answers and confirmed screening decisions (familiar or unknown).
Simply revealing a screening meaning is excluded. Words/phrases are normalized by
lowercase, whitespace and trimming, deduplicated across sources on each Beijing
calendar day. A later day can count the same word again. Period totals add daily
totals; chart points and headline reconcile. Future buckets are null.

Screening history lives in `rw_screening_activity` with a student/day/word primary
key. No direct client read or write grants; the existing screening transaction
records it via a definer trigger. Historical screening state only retains the last
update, so migration recovers that last known date and cannot reconstruct earlier
screening dates. Future decisions preserve all dates independently of mutable state.

Read API requires a student identity, scopes every source to auth.uid(), and is
compatible with the teacher's existing audited read-only student view.
Export schema v8 includes the new table; versions 1–7 remain supported.

Validation: tests/daily-activity.sql (rolled back), tests/teacher-weekly.cjs,
tests/export-business.py; real Tencent-backed student and teacher UI checks.
