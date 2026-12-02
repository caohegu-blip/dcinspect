# 阶段 7 最终验证报告

日期：2026-12-02

## 状态

验证已完成：全量自动化、类型检查、静态检查、生产构建、真实 HTTP、桌面/移动浏览器和 admin/inspector 权限均已执行。最终代码审查、合并与 GitHub 推送在本报告提交后执行。

## 全量自动化与构建

在最终工作树上重新执行（含全分支审查后的修复与回归测试）：

```text
npm test
24 test files / 168 tests passed

npm run type:check
server passed / client passed

npm run eslint
passed

npm run stylelint
passed

npm run build:prod
server: 66 files compiled
client: 1885 modules transformed, production build passed
```

构建后确认以下 NestJS i18n 资源存在：

- `dist/server/locales/zh/errors.json`
- `dist/server/locales/th/errors.json`

Vite 仅保留主 chunk 大于 500 kB 的非阻塞性能提示；没有构建错误。

## 真实 HTTP 冒烟

使用最终生产构建服务 `http://127.0.0.1:3100` 执行 `node scripts/smoke-localized-api.mjs`：

```text
Localized API smoke passed: 23 assertions against http://127.0.0.1:3100
```

覆盖：

- `th-TH` 登录失败返回 Thai 401；
- 不支持的 `en-US` 回退中文；
- admin / inspector 真实登录与 JWT；
- 登录用户 Thai 姓名；
- 机房 API 双语字段；
- 任务列表契约；
- inspector 新建机房返回 Thai 403；
- admin 双语机房创建、读取和清理；
- 根 HTML 与生产 JavaScript MIME。

Postman CLI 额外验证 admin 登录：201、JWT 字符串断言 1/1 通过。Windows PowerShell 必须使用 `--%` 并保留 JSON 内层转义；未转义的 `--body @file` 在当前 CLI/PowerShell 组合中被解释为 multipart 文件字段，之前的 401 是请求体传参问题，不是应用认证失败。

## 浏览器验收

使用 Microsoft Edge Headless + Chrome DevTools Protocol 驱动最终生产前端，脚本实际登录并执行 21 项页面/权限/布局断言：

- 桌面 1440×1000：中文、ไทย；
- 移动 375×812：中文、ไทย；
- 7 个功能页逐页验证：Tasks、Exceptions、Stats、Rooms、Items、Templates、Plans；
- 登录前即时语言切换与 `dcinspect.language` 持久化；
- 登录后即时语言切换，无刷新；
- admin 可见机房新建和管理操作；
- inspector 不可见机房新建、编辑、启停和删除操作；
- 移动导航抽屉可打开、导航后自动关闭；
- 每个功能页等待加载完成，未出现表单错误；
- 中泰桌面和移动核心页无水平溢出。

生成并人工检查以下截图：

- Thai 登录桌面；
- 中文任务桌面；
- Thai 机房桌面；
- Thai 任务 375px；
- 中文任务 375px；
- Thai inspector 机房桌面。

人工检查未发现截断、横向溢出、错误语言、缺失 Thai、角色按钮泄漏或空白页面。

## 多语言数据闭环

自动化与真实运行共同覆盖：

- locale key 对称、非空、无重复 raw key；
- 活跃前端固定文案和业务字段渲染 AST 契约；
- SQLite v1→v2 迁移、重复打开和索引/唯一约束保留；
- 默认用户、机房、20 条点检项、模板和计划的中泰种子修复；
- 主数据 API/DTO/数据库双语字段；
- 任务和异常双语不可变快照；
- pending/overdue 并发提交和事务回滚；
- zh/th backend error、DTO validation、framework 404/400 和未知 500 脱敏；
- Bangkok 日期、相对截止时间、数字、Thai 星期和照片水印；
- Thai 为空回退中文；用户输入的备注、异常描述、整改和验收文字不翻译。

## 最终分支审查修复

独立全分支审查指出五项 Important 和一项 Minor；均通过失败回归测试复现后修复：

1. 任务提交 DTO 的泰语分类长度由 32 调整为与主数据创建一致的 100，真实 HTTP 测试覆盖合法长分类提交。
2. 种子修复新增 SQLite 版本 3 和一次性标记；只补未维护的遗留空值，重启不覆盖显式清空的 Thai 字段。测试包括旧版库已编辑/未编辑记录及重启。
3. 20 条点检项目的 Thai 标准、方法改为各自对应的实际阈值与操作；旧通用占位语在首次升级时更新，用户自定义非空翻译不覆盖。
4. 模板 itemIds 和计划 roomIds 更新 DTO 恢复逐项 UUID 校验，真实 Thai HTTP 400 回归覆盖。
5. Thai 任务提交错误以快照 `nameTh` 插值，空值回退中文；三个业务错误均有真实 HTTP 验证。
6. 点检项目更新 DTO 恢复与创建一致的字段长度约束，七组超长 PATCH 真实 HTTP 回归覆盖。

7. 复审追加发现单位字段在主数据无长度限制而任务快照仅容纳 16 字符，已统一创建/更新/任务快照为 64；数值范围字段恢复 32 字符上限。五项 HTTP 回归先失败后通过。

修复后 24 文件 / 168 测试通过，服务端和客户端 typecheck、ESLint、Stylelint、生产构建均通过；最终构建的真实 HTTP 冒烟仍为 23/23。已在原有 SQLite 数据上验证 v3、修复标记和温湿度泰语 18–27℃ / 40–60% 标准。

## 剩余非阻塞项

- Vite 主 bundle 约 517.77 kB，超过默认 500 kB 提示线。该提示不影响功能或生产构建；代码分割属于后续性能优化范围。
