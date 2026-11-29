# Teacher pinned-task overview

`rw_teacher_pinned()` is a teacher-only, read-only batch API on Tencent.
It returns real students only, and only active pins whose inclusive date window
and cohort match (null cohort means all classes). It does not change weekly totals.

- Screening: counts decided entries by current word/meaning signature. Revealing
  a meaning alone is not completion; either confirmed familiar or unfamiliar is
  a decision. Repeated matching entries follow the same behavior as student screening.
- Weekly pin: counts the original target's daily items using `screen_item`, including
  its familiar-word exemptions. No newly copied progress or completion flags.
- Text reminders have no completion record. Library/classroom entry pins do not
  specify a verifiable completion range and display “待核验”, never fabricated 0/100%.
- No pins: “未布置”. One/two: individual type and status. Three or more:
  completed task count over total and remaining count. Click for original titles,
  instructions, counts and status. Name still opens the weekly student details.

All pins, including unquantified reminders, remain in the multi-task denominator;
they cannot become automatically completed. Failed requests display retry rather
than an empty or zero-progress roster. Both read APIs use the same short-lived
account-scoped cache; Refresh invalidates both. Screenshot view includes the column.

Migration: `deploy/tencent/migrations/teacher-pinned-progress.sql`.
Validation: `tests/teacher-pinned.sql` (transaction rollback),
`tests/teacher-weekly.cjs` (multiple counts, details, screenshots, small screens).
