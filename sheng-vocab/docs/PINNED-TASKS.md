# Teacher-managed pinned tasks

Teacher overview and Task management expose “置顶任务”. A teacher supplies title,
optional instructions, cohort (or all students), start date and optional inclusive
end date. Empty end date keeps a card visible every day until deactivated.
Supported destinations: screening a library, learning a library, existing weekly
assignment, classroom tests, or a custom text instruction. No default task is
published automatically.

Student Class tasks shows cards before weekly goals. Existing weekly destinations
read their original items including completed past items; progress and deadlines
remain authoritative. Screening and learning use existing modules. Text cards are
instructions only: there is no artificial check-in or vocabulary pass. Pinned
cards do not reset completed learning each day and are not extra weekly-statistic
items. Teachers can edit, deactivate and reactivate; expired cards require an
updated end date to become visible again.

Tencent migration: deploy/tencent/migrations/pinned-tasks.sql. New table
rw_pinned_tasks has RLS and no direct student/anonymous access. rw_pinned RPC
checks teacher/student role, student password setup, cohort/date visibility,
weekly target cohort, FK references and optimistic revisions. A partial index
covers active cohort/start queries. Read RPCs bypass broad cache invalidation.
Portable business export advances to v7, preserving v1–v6 validation.

Validation: tests/pinned-tasks.cjs exercises editor, save, toggle, target selection,
load failure/retry, original-task routing, text-only behavior, 320/390/768 widths
and placement above weekly goals. Tencent API tested teacher mutations, student
read-only access, cohort/date isolation, revisions, and denied anonymous/direct
access with temporary QA fixtures removed. tests/pinned-db.sql validates weekly
item linkage inside a rollback transaction. Existing oral-withdrawal regression
and business export validation retained.
