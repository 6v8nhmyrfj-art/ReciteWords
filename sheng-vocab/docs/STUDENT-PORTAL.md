# Student portal from the teacher UI

Both former “测试学生” entries now open “学生端”, with exactly two navigation
choices: “班级学生” and “测试学生”. Real students are grouped by cohort and name;
test students retain one per cohort, sync, and normal interactive student sessions.

Real-student viewing opens the actual student UI in a separate tab. The banner
identifies the student and read-only mode. The teacher's current access token is
kept only in that tab's sessionStorage under rw-student-view:<environment>;
refresh tokens are not copied. Each request goes through rw_student_view, which
verifies teacher role, validates a non-test student, and permits only explicitly
listed reads. It never issues real-student login sessions or exposes their
credentials. Returning clears only the view tab state; it does not sign the
teacher or student out. Expired view authorization requires reopening the view.

The database RPC scopes reads to the selected student, ignoring forged student
filters, then restores request auth context. Mutation RPCs and table writes are
rejected on the server. Supported set-returning catalog functions are aggregated
as JSON arrays, including empty arrays. A private, transaction-local teacher-view
marker permits inspecting setup-pending students without changing password_changed
or recovery state. The helper is unavailable to normal client roles. Tests cover
context restoration and rejection of non-teachers, mutations and password actions.

The four tabs use the same student renderer. Direct study starts are blocked in
read-only mode; test identities remain the place to trial tasks and pronunciation.
Client data caches/outboxes for real-student viewing are isolated in sessionStorage.
Original student progress, login, grades and teacher counts remain unchanged.

Validation: tests/student-view.sql, tests/student-portal.cjs, existing
 tests/test-students.cjs; live Tencent UI navigation into a setup-pending real
student, all four tabs and return to the teacher UI. The existing test-student
login worker still rejects real-student impersonation.
