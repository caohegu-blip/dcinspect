# Task 5A handback与独立验证记录

来源：Task5A 实现代理无法写入 Markdown 报告，以下 RED 证据和完整命令结果直接转录自其手回报告；主会话另行执行了可复验的聚焦命令。实现提交：`1a786ee`。

## 变更

个人账号 API 客户端、admin-only `/users` 页面（列表/筛选/创建/编辑/启停/重置/仅内存展示一次密码）、`/account/password` 本人/首次改密、登录页移除共享凭据和展示本机初始化提示、AuthProvider/RequireLogin、桌面与移动导航、双语 zh/th 文案与响应式样式。Task5B 的任务/异常/计划人员操作未覆盖。

## 代理报告的 TDD 证据（本会话无法重放修改前状态）

- `npm test -- client/src/personal-accounts.spec.ts --maxWorkers=1`：最初 3 个因默认旧凭据、缺账号页/路由而失败。
- `npm test -- client/src/api/session.spec.ts --maxWorkers=1`：最初 3 个因缺新 token 替换行为失败。
- `npm test -- client/src/app/route-access.spec.ts --maxWorkers=1`：最初 11 个因缺保护路由行为失败。
- GREEN 聚焦 4 files / 21 tests；另路由/本地化 3 files / 24 tests。
- 代理报告最终 `npm test -- --maxWorkers=1` 31 files / 229 tests passed，1 worker harness intentionally skipped；`npm run type:check:client`、`npm run eslint`、`npm run stylelint`、`npm run build:client`、`git diff --cached --check` passed。Vite 仍有主 bundle >500 kB 和未来 config-loader warning。

## 主会话独立验证

- `npm test -- client/src/personal-accounts.spec.ts client/src/api/session.spec.ts client/src/app/route-access.spec.ts client/src/localization-source-contract.spec.ts client/src/responsive-layout.spec.ts --maxWorkers=1`：5 files / 32 tests passed。
- `npm run type:check:client`：通过。
- `git diff --check a483c3e HEAD`：通过；分支工作树干净。

- 独立 Task5A 首审发现错误旧密码 401 清会话、原生 required 阻断中泰验证，及确认弹窗/共享类型两项一致性问题；修复提交 `3a095f2`，复审待开展。
- 实现代理补充 RED：session 1/5 failed（无 /me probe）；原生表单 1/4 failed；确认 Modal 1/5 failed；语言切换 1/5 failed。GREEN：session 5/5、账号+本地化 15/15、共享 API 2/2；代理报告串行全量 31 files / 234 tests passed，1 worker harness skipped；client typecheck、ESLint、Stylelint、client build 通过。一次启动超时由代理停止自己遗留的测试进程后重跑通过。
- 主会话新鲜验证：`npm test -- client/src/api/session.spec.ts client/src/personal-accounts.spec.ts shared/api.interface.spec.ts client/src/localization-source-contract.spec.ts --maxWorkers=1` 4 files / 22 tests passed；`npm run type:check:client` 通过；`git diff --check 1a786ee HEAD` 通过。
- 账号编辑保存仍使用 `window.confirm`，与新增的启停/重置 Modal 不一致；复审会判定是否需继续修改。

## Task 5A 阻塞复审修复（2026-12-02）

- RED：先为两个缺陷补充行为契约测试，再执行 `npm test -- client/src/personal-accounts.spec.ts --maxWorkers=1`；结果为 1 file、7 tests 中 2 failed / 5 passed。失败点分别是缺少 `userFormValidationKey`（已有泰语姓名的账号清空后仍会提交）和缺少 `createPendingEdit`（编辑保存仍没有可保留 payload/双语姓名的应用内确认状态）。
- GREEN：编辑保存改为带即时 `LanguageSwitcher` 的应用内 `Modal`，待确认状态同时保留目标账号和完整提交 payload；确认文案使用提交后的中泰姓名，取消确认后表单及编辑值仍保留。已有非空泰语姓名的账号不得清空；历史 `nameTh` 为 null/空字符串的账号仍可不填且更新 payload 继续省略该字段；新账号泰语姓名必填行为不变。
- `npm test -- client/src/personal-accounts.spec.ts --maxWorkers=1`：1 file / 7 tests passed。
- `npm test -- client/src/personal-accounts.spec.ts client/src/localization-source-contract.spec.ts client/src/responsive-layout.spec.ts client/src/app/route-access.spec.ts client/src/api/session.spec.ts --maxWorkers=1`：5 files / 38 tests passed。
- `npm test -- client --maxWorkers=1`：14 files / 68 tests passed。
- `npm run type:check:client`、`npm run eslint`、`npm run stylelint`：通过。
- `npm run build:client`：通过；保留既有主 bundle 超过 500 kB 警告。

## 未做/待办

- 当前阶段未做真实浏览器桌面/375px 截图；Task6 负责。
- Task5B 须完成任务/异常/计划/机房人员交互。
- 独立审查仍待开展；报告的实现陈述视作代理声明，审查须直接核对 diff。
