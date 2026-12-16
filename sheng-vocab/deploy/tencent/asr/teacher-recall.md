# 教师生词口答试用

教学概览中的生词口答使用教师身份读取 rw_teacher_recall。范围为北京时间本周的必做词和已选加量词。没有任务写入、学生身份切换、成绩同步或计分接口。关闭面板清空本次练习。正式学生任务需教师后续单独发布。

运行 deploy/tencent/migrations/teacher-recall-20261216.sql 前先备份数据库。验证匿名和学生身份不可读，按学生核对词数与本周生词池 required + chosen 一致。撤回时先撤入口再删除函数。

## 语音资源

网页录音优先使用 processLocally 并检查本地语言包，否则使用 Vosk 的 WebAssembly 版本。用户首次选择本机录音后才准备对应语言包。浏览器会按存储策略回收缓存，后续可能重新下载。缺少权限、内存或网络时仍可使用键盘。键盘听写由用户所用输入法处理。

在 backend-config 的 baseUrl 下提供 localSpeechPath 路径，当前为 /media/rw-oral-v1。在 HTTPS server 块引入 local-models.conf，仅在独立公开目录 /var/www/rw-oral-v1 中安装下列可公开文件。不要把模型、密钥或学生录音放进 GitHub。迁移需要同步配置、CORS、证书和模型资源。大版本更新应使用新路径以避开旧缓存。

- vosk.js 来自 vosk-browser 0.0.8 的 dist/vosk.js，SHA256 29504515526e974f4cb053cf08811c4de5fb2a74007c0a5a957db50eaa8d5d0c。更新版本后同步 recall-speech.mjs 中的 SRI。
- en.tar.gz 和 zh.tar.gz 分别将 README 列出的两个官方小模型目录更名为 model 再用 tar --format=ustar 压缩。保持 model/am、model/conf、model/graph、model/ivector 等目录。
- LICENSE.txt 和 NOTICE.txt 包含 Apache 2.0 许可及项目来源。
- 测试运行 node --test tests/recall-match.test.mjs 及 RECALL_URL=http://127.0.0.1:8953/ node tests/teacher-recall.cjs。后者需要 Playwright、Chrome 和已构建的站点，可用 RECALL_AUDIO 提供本地合成语音夹具。实机验收需测试 iOS/Android 上的首次加载、权限拒绝、断网重入、连续答题及中英文切换。
