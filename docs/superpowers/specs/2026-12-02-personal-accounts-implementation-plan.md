# 个人账号与角色管理实施计划

设计：`docs/superpowers/specs/2026-12-02-personal-accounts-design.md`（用户已批准）。

## 全局约束

- 一人一账号；单选 `admin` 或 `inspector`，admin 也可被指派巡检；没有共享登录账号、多角色表或外部身份服务。
- 旧共享账号仅按固定 UUID 禁用，密码不重置、不复活；无硬编码新密码。首管理员由本机交互命令初始化；旧任务/异常和已完成快照不篡改。
- 已完成的中文/泰语固定文案全在 `shared/locales/{zh,th}`；个人姓名中泰维护、Thai 空回退中文；自由文本不翻译。
- 服务端用当前数据库用户鉴权；不信任客户端提交的角色、执行人姓名/泰语姓名或历史任务快照；并发下最后管理员和重派/提交约束不可绕过。
- 每阶段先写测试、观察预期失败，最小实现、针对性测试、代码审查，再下一阶段；不能因测试老假设而减少设计范围。最后全量验证和真实浏览器验收，合并到 `main` 并推送 GitHub。

## API 合同

- `POST /api/auth/login`：`{username,password}` → `{accessToken,user:{id,username,name,nameTh,employeeId,role,mustChangePassword}}`；仅活动账号可登录；JWT 增加 `sessionVersion`。
- `GET /api/auth/me`：当前用户无密码资料；`POST /api/auth/change-password`：`{currentPassword,newPassword}` → 新 `accessToken` + 更新后的 `user`，旧会话失效。
- `GET /api/auth/users`：仅活动账号最小资料，供下拉框使用；禁用用户不可指派。
- `GET /api/users`：管理员查所有账号含禁用，不含哈希；`POST /api/users`：`{username,employeeId,name,nameTh,role}` → `{user,initialPassword}`（一次性生成，仅响应显示）；`PATCH /api/users/:id`：`{employeeId?,name?,nameTh?,role?,enabled?}` → 用户；`POST /api/users/:id/reset-password` → `{initialPassword}`。最后管理员保护、唯一约束和停用联动计划由数据库保证。
- `GET /api/tasks`、`GET /api/tasks/:id`：管理员全部，巡检员仅自己；`POST /api/tasks/:id/submit`：仅当前执行人；`POST /api/tasks/:id/reassign`：管理员 `{executorId}`，只对 pending/overdue，回新任务，追加 `assignment_events`。
- `GET /api/exceptions`、`GET /api/exceptions/:id`：管理员全部，巡检员仅自身报告或当前处理；`POST /api/exceptions/:id/dispatch`：管理员仅选启用人员，服务器取姓名快照；`POST /api/exceptions/:id/reassign`：管理员 `{handlerId}`，仅 processing，追加事件；`POST /api/exceptions/:id/handle`：仅当前处理人；验收管理员。
- `POST/PATCH /api/plans` 的执行人 ID 必须为启用人员；服务端读取姓名中泰快照；空库计划默认停用，旧共享执行人计划迁移时停用。管理页路由 `/users`，强制改密路由 `/account/password`。

## 阶段 1：SQLite 升级与安全启动

1. RED：在 `server/database/database.spec.ts` 和 `server/modules/auth/auth.service.spec.ts` 添加旧 v3 数据库升级、固定账号停用/同名非固定账号保留、任务/异常历史不变、计划停用、重复初始化不复活、无默认共享账号和新增字段/事件表的真实 SQLite 测试。
2. GREEN：升级 `server/database/database.ts`/`schema.ts` user_version 与字段/assignment_events；将 `AuthService.ensureDefaultAccounts` 拆为只维护非账号主数据的 seed（保留已有 Thai 修复一次性标记）。旧固定账号只在迁移中停用；默认计划停用；任何旧账号执行计划暂停。
3. RED/GREEN：本机 bootstrap 模块测试（创建唯一首管理员、拒绝重复、密码哈希、强度校验、不打印秘密）；`scripts/bootstrap-admin.mjs` 无回显交互入口、`npm run bootstrap:admin`，异常及时退出。新建数据库没有硬编码账号。

## 阶段 2：个人账号、会话与 API

1. RED：独立真实 HTTP 账号测试，覆盖管理员 CRUD、一次性重置、唯一用户名/工号、密码强度、最后管理员、禁用登录、权限 403、不暴露密码哈希、Thai 错误。
2. GREEN：DTO、AuthService/UsersController、模块路由、事务保证最后管理员和禁用计划联动；服务端生成随机临时密码并 bcrypt，首次改密标记。
3. RED/GREEN：HTTP 测试强制改密 API 限制、本人旧密码、自助改密、JWT sessionVersion 过期、角色/密码/停用后旧 JWT 失效、当前身份从 DB 取；实现 guards 和新 token。
4. 保持现有 `GET /api/auth/users` 供选择器，管理员管理列表另走 `/api/users`。

## 阶段 3：任务归属与重派

1. RED：真实 SQLite + HTTP 两账号测试：巡检员列表/详情隔离、直接提交他人 403、管理员跨人任务不可代提交、admin 和 inspector 均可执行自己任务、无效/禁用执行人拒绝、过期任务重派、已完成不能重派、并发重派与提交只一方成功。
2. GREEN：Controller 从 `req.userContext` 传身份，Service 在查询/事务执行时约束执行人；管理员重派 pending/overdue，只更改未完成任务当前执行人快照并插入 assignment_events；历史完成快照不变。
3. RED/GREEN：任务生成排除/暂停指向禁用用户的计划，计划创建/更新核实有效执行人并从数据库写中泰快照；用户停用联动启用计划停用，启用账号不自动重启计划。

## 阶段 4：异常归属与重派

1. RED：HTTP 测试报告人/处理人可见范围、他人详情 403、整改只能当前处理人、管理员派单/验收、无效/禁用处理人拒绝、处理中重派、关闭后不能改、并发状态约束与事件记录。
2. GREEN：Exception controller/service 接收服务器身份；条件更新 handler、状态检查与 assignment_events 同事务；派单/重派姓名从活动用户表而非 request 传入的名字。
3. 保留已关闭异常的原 reporter/handler/acceptor 中泰快照；自由文本原样。

## 阶段 5：中泰人员管理 UI 与改密

1. RED：新增布局/表单/状态/固定字符串/业务字段契约测试，以及组件交互测试。包括 375px 表单单列与操作目标、Thai 文案、只允许管理员访问、首次改密拦截所有业务路由。
2. GREEN：`client/src/api/users.ts`、`client/src/pages/Users/*`、`client/src/pages/AccountPassword/*`，`Layout`、`AppRoutes`、登录页、任务重派、异常处理/重派、计划和机房人员选择器；按钮只作 UX，后端仍负责授权。
3. 完成 `shared/api.interface.ts` 以及 `shared/locales/zh,th/{ui,common,errors,validation}.json`；新用户中泰姓名、角色标签、空态、错误、确认、复制一次性密码均即时本地化。

## 阶段 6：自测、审查与推送

1. 运行全量 Vitest、server/client typecheck、ESLint、Stylelint、生产构建；真实旧 v3 SQLite 文件迁移和首次管理员 CLI；按 zh/th 各验证登录、管理员 CRUD、最后管理员、巡检员隔离、任务/异常重派及静态资产。
2. Edge/浏览器桌面及 375px 移动测试管理员/巡检员、强制改密、中文/Thai 切换、页面交互与无水平溢出；若受环境阻断，记录证据与剩余缺口，不声称完成。
3. 对整个分支做独立复审并修复 Important；`git diff --check` 和干净工作树；快进 main、在 main 上完整测试、推送 origin/main、比对远端 SHA；关闭临时进程并提交结果报告。
