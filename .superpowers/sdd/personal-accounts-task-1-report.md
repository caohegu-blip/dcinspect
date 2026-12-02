# Task 1 实施报告：SQLite 升级与安全启动

日期：2026-12-02
分支：`feat/personal-accounts`

## 状态

DONE

## 实现摘要

- 将 SQLite schema 版本从 v3 升级到 v4，并把建表与迁移放入同一个 SQLite 事务。
- 为 `users` 新增 `must_change_password`（默认 false）与 `session_version`（默认 0）。
- 新增追加式 `assignment_events` 表及实体查询索引，字段覆盖任务/异常类型、业务实体、原执行人、新执行人、操作者和时间。
- v4 迁移仅按两个固定 UUID 停用旧共享管理员和巡检员；同显示名但不同 UUID 的个人账号保持启用。
- 迁移暂停固定默认计划以及所有仍指向旧共享账号的启用计划；不修改已完成任务、已关闭异常、待执行/超时任务状态或中泰历史快照。
- 移除 AuthService 启动时创建/恢复共享账号及硬编码密码的行为；种子逻辑改名为 `ensurePatrolSeedData`，继续幂等维护 20 个中泰点检项、机房、模板及一次性 Thai 修复标记。
- 全新数据库仍创建默认计划定义，但默认保持停用，且不创建任何账号。
- 新增本地首管理员 bootstrap 模块：
  - 只在不存在启用的个人管理员时创建；固定旧共享 UUID 不视为个人管理员。
  - 用户名、工号、中文姓名必填并去除首尾空白；Thai 姓名可空并以 null 保存，由展示层按既有规则回退中文。
  - 密码至少 12 字符，必须含大写、小写、数字和符号，并限制在 bcrypt 的 72 UTF-8 字节范围内。
  - bcrypt cost 12，仅返回非秘密账号资料，不输出明文或哈希。
  - 检查与插入在数据库事务中完成；重复执行不覆盖账号或重置密码。
- 新增 `npm run bootstrap:admin`：只接受真实交互终端，密码和确认密码使用 raw mode 无回显；拒绝管道输入，失败仅输出安全错误信息并返回非零状态。入口先构建服务端，再执行编译后的 CLI，不通过参数或环境变量传递密码。
- 更新 HTTP 集成测试，显式创建独立测试管理员/巡检员，不再依赖已删除的生产共享账号。

## 变更文件

- `package.json`：新增 `bootstrap:admin` 命令。
- `scripts/bootstrap-admin.mjs`：交互终端安全边界、服务端构建及 CLI 启动包装。
- `server/bootstrap-admin-cli.ts`：可见字段提示、无回显密码读取、数据库生命周期和安全错误输出。
- `server/database/database.ts`：v4 schema、事务迁移、固定共享账号停用、关联计划暂停。
- `server/database/schema.ts`：新增用户安全字段与 `assignmentEvents` Drizzle schema。
- `server/database/database.spec.ts`：真实 v3 SQLite 升级、幂等重启、账号精确停用、计划暂停、历史保留和新 schema 测试。
- `server/modules/auth/auth.service.ts`：删除共享账号 seed，保留非账号巡检主数据及 Thai 修复，默认计划停用。
- `server/modules/auth/auth.service.spec.ts`：改为验证无共享账号、巡检 seed 幂等和默认计划停用。
- `server/modules/auth/bootstrap-admin.ts`：首管理员创建、强密码校验、事务保护和 CLI 编排。
- `server/modules/auth/bootstrap-admin.spec.ts`：真实 SQLite bootstrap、重复拒绝、密码哈希/强度、固定旧账号边界、秘密输出及真实 CLI 管道拒绝测试。
- `server/i18n-http.spec.ts`：显式建立个人测试账号，保留原有 64 个 HTTP 回归断言。
- `.superpowers/sdd/personal-accounts-task-1-report.md`：本报告。

## TDD RED 证据

### SQLite 迁移与 seed

命令：

```text
npm test -- server/database/database.spec.ts server/modules/auth/auth.service.spec.ts
```

预期且观察到的失败：

- v3 文件重开后 `PRAGMA user_version` 仍为 3，而测试要求 4。
- 空库执行启动 seed 后仍出现两个共享账号，而测试要求没有账号。

结果：2 个目标测试失败、其余 7 个通过，证明测试命中了缺失的 v4 迁移和共享账号 seed 行为。

### 首管理员 bootstrap

命令：

```text
npm test -- server/modules/auth/bootstrap-admin.spec.ts
```

预期且观察到的失败：首次运行因 `./bootstrap-admin` 尚不存在而失败；模块最小实现后，新增真实 CLI 边界测试因 `scripts/bootstrap-admin.mjs` 尚不存在而按预期失败，错误不是要求的“interactive terminal required”。

### 旧测试假设暴露

首次完整 `npm test` 中，52 个 HTTP 测试统一从原期望状态变成 401。根因是 `server/i18n-http.spec.ts` 仍登录已按要求删除的共享账号。测试随后改为显式创建个人测试账号，未减少或放宽任何原业务/本地化断言。

## GREEN 与最终验证

- `npm test -- server/database/database.spec.ts server/modules/auth/auth.service.spec.ts server/modules/auth/bootstrap-admin.spec.ts`
  - 3 files passed，15 tests passed。
- `npm test -- server/i18n-http.spec.ts`
  - 1 file passed，64 tests passed。
- `npm run type:check:server`
  - 通过，无 TypeScript 错误。
- `npm test`
  - 25 files passed，175 tests passed。
- `npm run build:server`
  - SWC 成功编译 69 个文件；确认 `dist/server/bootstrap-admin-cli.js` 存在。

测试输出仍包含现有 Vitest/Vite `configLoader: native` 未来兼容性警告；它不是本任务引入的失败，所有测试均通过。

## 自审与安全检查

- 确认生产代码中不再包含 `Admin123!` / `Inspector123!` 或任何新默认密码。
- 旧账号按固定 UUID 精确处理，不按用户名或显示名批量停用。
- v4 迁移只暂停计划，不改变任务/异常历史状态、姓名快照或自由文本。
- 重启 v4 数据库不会创建/复活共享账号，也不会重新启用已暂停计划。
- bootstrap 密码不进入命令行参数、环境变量、日志、成功返回对象或错误输出；非 TTY 管道输入在读取前被拒绝。
- bcrypt 72 字节上限被显式校验，避免静默截断。
- 管理员存在检查与插入处于同一 SQLite 事务；并发第二次初始化只能失败，不会覆盖现有密码。
- 没有提前实现后续账号管理 API、权限守卫、重派业务或前端 UI。

## 关注事项

- 无阻塞问题。
- `npm run bootstrap:admin` 明确要求在本机真实交互终端运行；CI、管道和重定向场景会安全失败，这是设计行为。
- 首管理员强密码策略在本阶段确定为“至少 12 字符 + 大写/小写/数字/符号 + 最多 72 UTF-8 字节”，后续账号 API 应复用同一校验函数，避免策略漂移。

## 评审修复：Unicode 密码编辑

评审发现无回显输入逐码点读取字符，却用 `slice(0, -1)` 按 UTF-16 code unit 退格；对 emoji 等补充平面字符退格会留下不可再次输入的孤立代理项。终端方向键等 ANSI 转义序列的尾部也可能被误记入密码。

### RED

命令：

```text
npm test -- server/modules/auth/bootstrap-admin.spec.ts
```

新增可测试终端流用例，输入 `StrongPass12🙂é`、跨数据块的左方向键序列，再执行两次退格。预期结果为 `StrongPass12`，且密码不能回显。观察到用例失败：`readSecretFromTerminal is not a function`，证明原实现没有可隔离验证的终端编辑入口；原逻辑同时会按 UTF-16 单元截断并保留转义序列尾部。

### 修复

- 将无回显读取提取为可注入终端流的 `readSecretFromTerminal`，生产路径仍只使用真实 TTY。
- 使用 `Intl.Segmenter` 按 Unicode grapheme cluster 删除最后一个用户可见字符，emoji 与组合字符不会留下孤立代理项或残缺组合。
- 增加跨数据块 ANSI CSI/SS3 状态处理，完整忽略方向键等转义序列及其尾部。
- 增加直接执行保护，测试导入 CLI 模块不会启动 bootstrap 主流程。

### GREEN

- `npm test -- server/modules/auth/bootstrap-admin.spec.ts`
  - 1 file passed，7 tests passed。
- `npm run type:check:server`
  - 通过，无 TypeScript 错误。
