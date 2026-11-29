# Teacher test-student preview

Production has one independent test student per real cohort. Teachers enter via
“测试学生” in overview or Classes & students, expand a cohort, and select “查看详情”.
A new tab opens the normal student UI using a test-only login. It inherits that
cohort's weekly tasks, pinned tasks and classroom goals. Test answers belong to
the test identity, never to a real student. A persistent banner returns to the
teacher UI; teacher login storage is preserved.

rw_members gains is_test, test_slot and test_active. Slots are unique per cohort;
only slot 1 is provisioned. “同步测试账号” reconciles real cohorts; unused identities
are deactivated, not silently erased. The user-requested old/surplus identities
were explicitly backed up and deleted separately. Public migrations contain no
student credentials or personal roster assignments.

Dashboard members/learning/answers, weekly overview, classroom roster and class
progress aggregate queries exclude test identities. Real-count queries exclude
is_test. Test accounts may access their own normal student RPCs.

The rw-test-students worker validates a current teacher through Auth and the
member table. Only identities marked as tests in both trusted member data and
Auth app_metadata can receive a preview session. It refuses real-user previews.
Admin-generated login links are verified server-side; random account passwords
and service keys never reach clients. Only test access/refresh tokens return.
Preview sessions live in sessionStorage under a separate key; normal teacher
sessions stay in localStorage. Preview mode verifies is_test/test_active before
mounting; password/recovery setup is bypassed only for protected test identities.
New test Auth users are tagged before member insertion to avoid transient real
student counts after partial provisioning. Incomplete syncs can be retried using
trusted app_metadata lookup. Nginx/API origins remain configuration-driven.

Deploy: test-students.sql, tag-test-members.sql, one-test-student-per-class.sql,
and grade7-cohort-options.sql (cohort option update). Deploy worker and runtime
allowlist through prepare-backend.py. Existing portable business export includes
new member fields without losing account classification.

Validation: tests/test-students.cjs verifies popup/session isolation. Live Tencent
teacher/student/teacher navigation, inherited tasks, denied student administration
and real-student impersonation, and overview count exclusion were verified.
Retired test sessions/accounts were revoked/deleted after backup. Grade-seven
split retained original student identifiers and confirmed learning counts; goal,
weekly item and session references were remapped transactionally for the split.
