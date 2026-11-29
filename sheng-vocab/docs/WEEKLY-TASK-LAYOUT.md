# Compact weekly tasks and scheduled oral tests

Approved order: weekly goals (active pinned tasks first), today's tasks with compact
red pinned rows inside, collapsed makeup tasks, collapsed advance-learning tasks.
Pinned instructions and full book names appear only when expanded. A pinned weekly
target replaces the same normal goal and daily listing; counters do not add that
target twice. Reminder-only pins have no invented completion status. Bottom nav
labels and icons are unchanged.

Scheduling uses Beijing calendar dates. Only `vocabulary` items can start before
their due date, including the pronunciation gate. `review`, `transform`, and `test`
remain date-locked in both begin and classroom resume/submit paths. Overdue tasks
remain available. Starting vocabulary early does not advance review dates.
Future vocabulary items are included by the student list API, including later weeks.

Both vocabulary and review skip currently confirmed familiar entries, using the
existing word/meaning signatures. New checks and summary denominators agree. An
old unfinished session that includes newly familiar entries asks the student to
restart; existing passed checks are retained. Test items never use this exclusion.

Teacher Overview and Task Management expose “单词测试”. Publication chooses cohort,
book, date, and ordinal range and creates one `test` weekly target/item with a
retry-safe UUID. Existing classroom goals are reused without changing their range;
a missing goal is created with the full book. Test ranges use the goal's word
snapshot rather than mutating it.

Tests use the existing oral Chinese answer/typed fallback UI and grading endpoint.
Below 10 words: full scope. Otherwise: ceil(50%) random sample, at least 90% correct.
On success all selected-scope words credit the weekly item; on failure none do.
Prior classroom passes and screening do not exempt assigned test words. The weekly
credit trigger preserves the old 5-question learning/review path and separately
handles sampled tests. New test items do not generate an extra daily oral task.

Database migration: `deploy/tencent/migrations/weekly-task-layout.sql` (Tencent).
No live student task assignments were created by the release; teacher publication
is explicit. Existing student records and bottom navigation remain intact.

Validation: `tests/weekly-layout-db.sql` (rollback fixtures),
`tests/weekly-layout.cjs`, `tests/book-screening.cjs`, and real Tencent-backed
teacher/student read-only UI checks. Export schema v8 already covers all affected
tables; this release adds a target-kind value and functions, no new table.
