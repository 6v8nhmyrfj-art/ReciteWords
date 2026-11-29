# 筛选陌生单词 — 2026-11-29

Student shelf entry: 筛选陌生单词. Exactly two card actions: green 认识 (server reveal only), then green 和我想的一样 (confirm with reveal token), and red 不认识. The first click never grants familiar status. Failed saves retain the current card. Closing/reopening resumes undecided entries; restarting permits changing a previous decision.

Personal decisions are scoped to student + teacher library + English/Chinese content signature. Library edits invalidate affected decisions. No raw service credentials enter the browser. The private-access public table has RLS and no student direct grants; authenticated student-only RPC handles reads and writes. Idempotent confirmations allow a lost response retry; unknown clears the reveal token. This is self-reported familiarity, never a tested pass.

Applied to library self-study grouping and weekly vocabulary learning tasks (including their speech phase). Original library indices are retained for grading. Review/transform tasks, classroom tests and mastery tests do not consult these flags. Existing legacy standalone tasks without a teacher-library identity are unchanged. Weekly item summaries report excluded familiar counts, effective workload and actual checked items separately. All-familiar learning is labelled 无需新学 and writes no check/pass records. Teacher weekly percentages reflect the adjusted workload. Changed exclusions use a distinct local weekly draft key, keeping old drafts from injecting removed targets; confirmed cloud records remain intact.

Backend migration: deploy/tencent/migrations/book-screening.sql. Export v6 includes rw_book_screening, full database backups remain required. Do not publicly export student decisions.

Validated: two-step UI and backend proof, reveal alone not familiar, failed-save retry, unknown/revoke, equal red/green mobile buttons at 320/390/600 widths, actual learning/speech exclusions, unchanged review and classroom test scope, all-familiar exemption without fabricated passes, teacher weekly regression and portable export versions 1–6. QA accounts/tasks/books removed.

Teacher summary performance: avoided per-word helper calls for students with no familiar decisions; live summary measured approximately 64ms server execution on current data after optimization. Filtered books use one set-based join.
