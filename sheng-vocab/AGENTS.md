# ReciteWords production conventions

- User decision on 2026-11-27: Tencent is the production backend. All future work,
  database reads/writes, testing and releases target Tencent by default.
- Canonical frontend: https://6v8nhmyrfj-art.github.io/ReciteWords/tencent-test/
  The historical directory name is retained for bookmarks/login continuity;
  this is the primary site, not a disposable test environment.
- API: https://129.204.40.183, configured in backend-config.mjs. Keep endpoint,
  public key and environment in deployment configuration, not business logic.
- Supabase project nnooeadfgsvbddrjwyan is the retired source/archive. Do not
  write there or unfreeze it by default. A rollback needs an explicit plan that
  preserves all new Tencent data; never simply overwrite production with an old dump.
- The working checkout corresponds to sheng-vocab/ in GitHub. app.html and root MJS/CSS are maintained source; index.html in GitHub is a redirect. Generate deployable static assets with
  deploy/tencent/build.py; publish to repository directory tencent-test/. Keep
  sheng-vocab/index.html and class.html as redirects to the canonical frontend.
  Sync authorized code changes to GitHub and verify the deployed page.
- Current environment ID remains tencent-test-20261127 to preserve account cache
  isolation and login continuity. Its name does not imply disposable data.
- The user's own domain DNS was paused for ICP filing. Do not restore it until
  the user says filing is ready. Prepare migration using deployment configuration,
  API origins, auth URLs, Nginx and certificates; do not hardcode the new domain.
- Never publish exports/, database dumps, credentials, service-role keys or
  account/password lists. Temporary test accounts must be cleaned up.
- Main-site databases are live student records. Back up before data migrations,
  compare source/target deltas, and verify row-level access and preservation.

- 每次布置、改期、撤回或自动生成学生任务，都必须先阅读 [布置任务与自动同步标准](docs/TASK-PUBLICATION.md)（发布前计划、发布后对账），核对学生端和教师教学概览通过后再报告完成。
- 每次对话按 [对话协作与任务进度汇报标准](docs/CONVERSATION-STANDARD.md) 执行；最终回复逐项列出本轮及仍在进行的已安排任务，明确已完成、待办、需要用户处理的事项。明确的新长期规则同时维护仓库标准和对应 Google Drive 文档。
- 每次布置任务时同步对应班级的有效测试学生任务，确保测试账号能够实际试做并排除在真实学生成绩统计之外。

- 每次任务布置、变更或自动生成后的当前周对账，运行 `tests/task-publication-audit.sql`；系列算法改动运行 `tests/handbook-threshold-audit.sql`。若跨周，补做指定周核对；任何对账失败不报告完成。
