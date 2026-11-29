# Classroom test families — 2026-11-29

Tencent production. Three UI families use four independent database modes:
- Consolidation review: reading (English→Chinese, existing oral/typed Chinese response), writing (Chinese→English typed).
- Vocabulary learning: learning (all selected pending entries spoken correctly, then meaning multiple choice). Recognition is ASR-based, not a phonetic score.
- Word transformation: transform (prompt from transform_prompt or zh, typed target in en/alternatives). Prompt must contain a form-change requirement; examples are hidden to avoid revealing the answer. No transformations are invented from ordinary vocabulary books.

Existing reading/writing records and unfinished tests are preserved. New learning/transform results use distinct mode keys, so old review passes do not grant a pronunciation pass. Teachers can explicitly certify learning only after checking meaning and pronunciation. The existing meaning/form test rule remains: fewer than ten entries test all, otherwise random ceil(50%); ≥90% passes the selected range. Speech checks every selected pending entry and requires all to pass.

Class speech sessions reference rw_class_sessions, retain the goal revision, frozen words, and persisted flow. Audio worker authorizes the current test actor (teacher conducting a selected student's test or the student's own test). Student ID is always server-derived. rw_private.classroom rejects learning submissions before pronunciation completes. CAS, quotas, retry and frozen scope behavior are shared with weekly speech. Weekly tasks, withdrawn oral checks and other test categories remain unchanged.

Apply deploy/tencent/migrations/classroom-modes.sql, deploy server/pronunciation-index.ts to the existing worker, restart rw-functions, then publish the static build. Portable export v5 accepts either weekly-item or classroom-session pronunciation references; full backups still required for Auth/private settings.

Validation: teacher-led actual apple audio, denied different actor, blocked premature meaning submission, successful post-speech meaning, independent mode counts, transformation grading and progress reporting; temporary fixtures removed. Existing weekly speech regression, classroom resume tests, three-mode UI/mobile widths and transformation answer-hiding tests passed.
