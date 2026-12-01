# 双语计划阶段 4 报告

## 范围

- 基线提交：`17546a3`
- 本次仅完成阶段 4 最终复审遗留 R4：稳定错误 key 全量迁移、源码契约扫描和真实 HTTP 错误矩阵。
- URL、HTTP method、RBAC 和业务状态机保持不变；未修改前端。

## TDD：RED → GREEN

- RED：先新增 `server/i18n-source-contract.spec.ts` 并扩充 `server/i18n-http.spec.ts`，首次定向运行共 48 tests，其中 10 tests 按预期失败：
  - 业务源码仍存在普通 Nest 异常构造和 `FALLBACK_KEYS`；
  - 三个动态任务错误保留 `{name}`；
  - Multer `LIMIT_FILE_SIZE` 返回未本地化的 413；
  - 上传目录在模块加载时固化，未写入测试临时目录；
  - DTO 缺少真实 `isIn` 验证。
- GREEN：先迁移生产异常、删除中文反查、补齐框架上传分支和 DTO 约束，再运行同一组定向测试，48/48 通过。
- 专项最终复审 RED：继续先新增普通框架 404 中泰用例、malformed JSON 框架 400 用例并扩大源码扫描；定向运行 51 tests，其中 3 tests 按预期失败，分别暴露 `Cannot DELETE ...` 与 `Unexpected end of JSON input` 原文。
- 专项最终复审 GREEN：加入普通框架 `HttpException` 状态/key/code 安全映射和资源后，同一组 51/51 通过。
- 回归：完整 `npm test` 为 19 files / 104 tests 全部通过；相对阶段 4 原报告的 18 files / 60 tests，增加 1 个测试文件和 44 个测试。

## A. 全量稳定错误迁移

以下客户端可见固定业务错误全部改为 `LocalizedHttpException(errors.*, args, status)`，响应 code 继续由 status 的稳定映射生成：

- `auth.guard.ts`：缺 token、无效 token payload、过期/验签失败；
- `auth.service.ts`：用户名冲突、登录失败、账号失效；
- `roles.guard.ts`：角色无权限；
- `rooms.service.ts`：空 patch、not found、被计划引用冲突；
- `check-items.service.ts`：空 patch、更新/删除 not found；
- `check-templates.service.ts`：查询/更新/删除 not found、空 patch；
- `check-plans.service.ts`：非法 Cron、空 `roomIds`、空 patch、更新/删除 not found；
- `check-tasks.service.ts`：非法状态/机房/日期筛选、任务/计划 not found、计划无机房、重复提交、快照不一致和三个动态点检项错误；
- `exception-orders.service.ts`：非法筛选、not found、dispatch/handle/accept 状态冲突和并发状态变更；
- `files.controller.ts`：缺文件、非图片、下载路径非法、文件不存在；
- `photos.controller.ts`：照片 view 地址非法。

`GlobalExceptionFilter` 已删除 `FALLBACK_KEYS` 和完整中文句子反向选 key 的生产路径。普通框架 `HttpException` 不再返回 raw message：validation 保留结构化 `fieldErrors`，其他 4xx/5xx 按明确 status 映射为稳定 `errors.*` key 和 response code，未知状态按 4xx=`errors.badRequest`、5xx=`errors.internal` 安全回退；404 使用 `errors.routeNotFound`，不会泄露 `Cannot METHOD /path`。Multer 原始错误与 Nest 转换后的 `PAYLOAD_TOO_LARGE` 仍作为精确框架特殊分支处理；未知 500 仅记录服务端日志，不向响应泄露 stack/cause。

新增 `errors.invalidExceptionStatus`、`errors.routeNotFound`、`errors.badRequest` 中泰资源。当前 `nestjs-i18n@10.8.5` 默认 formatter 的参数语法是 `{name}`；`{{name}}` 会转义成字面量 `{name}`，本次真实 HTTP RED/GREEN 已证明并锁定实际插值行为。

## 源码契约扫描

`server/i18n-source-contract.spec.ts` 使用 TypeScript AST 扫描全部 `server/**/*.ts` 生产源码（递归排除 `*.spec.ts`）：

1. 禁止除 `LocalizedHttpException` 外任意以 `Exception` 结尾的普通项目异常构造；唯一白名单是 `server/common/validation.ts` 中参数必须精确为 `errors` 的 `new BadRequestException(errors)` ValidationPipe factory；
2. 禁止直接 `throw new Error('中文/泰文')` 的客户端展示文本，同时不扫描普通日志字符串，因此中文日志和内部非客户端文本不会误报；
3. 所有 `LocalizedHttpException` 第一参数必须是字面量稳定 `errors.*` key，动态 key 会失败；
4. 明确断言生产 filter 不含 `FALLBACK_KEYS`；
5. 收集全部 `LocalizedHttpException` key，以及 filter 内所有字面量 `errors.*` runtime key（包含 `t()`、状态映射、fallback 和特殊框架分支）；
6. 断言中泰 `errors.json` key 集合对称、全部值为非空字符串、每个运行时 key 在两种资源中存在。

## B. 真实 HTTP 测试矩阵

所有用例均通过 `NestFactory.create(AppModule)` + supertest 发起真实 HTTP 请求，使用独立临时 `DCINSPECT_DATA_DIR`、真实 SQLite、默认账号登录 JWT；任务和异常单通过同一临时数据库写入真实记录。未直接调用 filter/helper 冒充 HTTP。

### 语言协商与内部错误

- 缺 token：无 header、`zh`、`zh-CN`、`th-TH`、q 列表、无效语言；
- wildcard 优先回退中文；`zh/th;q=0` 排除后回退中文；
- 普通框架 404 不存在路由：`zh`/`th-TH` 均断言 404、`NOT_FOUND`、`errors.routeNotFound`，且不含 `Cannot`、method 或 URL；
- malformed JSON 普通框架 400：泰语断言 400、`BAD_REQUEST`、`errors.badRequest`，且不含 JSON/parser 原文；
- unknown 500 泰语响应，断言 `INTERNAL_ERROR` 且无 stack/cause/敏感文本。

### 动态任务错误

特殊字符名称 `温度「A&B」/ห้อง#1` 在中文和泰语下分别触发并断言完整实际插值：

- `errors.resultRequired`；
- `errors.photoRequired`；
- `errors.abnormalDescriptionRequired`。

每个响应同时断言不含 `{{` 和未替换的 `{name}`。

### 异常状态机与计划

- 泰语 dispatch：非 open 冲突；
- 泰语 handle：非 processing 冲突；
- 泰语 accept：非 checking 冲突；
- 泰语计划 PATCH 空 `roomIds`：业务 `errors.roomsRequired`。

### Multipart、照片与文件

- multipart 缺文件；
- multipart 非图片；
- 超过 10 MB 的 `LIMIT_FILE_SIZE`；
- photos view 地址错误；
- files 下载地址格式错误；
- files 下载文件不存在；
- 小 PNG 写入测试临时 uploads 目录并经受保护下载接口成功读取。

### Validation fieldErrors

真实 HTTP 分别覆盖并断言 `property`、`constraint`、`message`：

- `isUuid`；
- `maxLength`，消息含实际 `100`；
- `arrayMinSize`，消息含实际 `1`；
- `isBoolean`；
- `isInt`；
- `isIn`；
- `isArray`；
- nested `items.0.name / isString`。

全部消息断言无 `undefined`、无未替换花括号。

### 固定错误代表矩阵

以下每类均以中文 `zh` 和泰语 `th-TH` 真实触发，并断言 HTTP status、response code、message：

- auth 登录失败；
- roles 无权限；
- rooms not found；
- items not found；
- templates not found；
- plans not found；
- tasks not found；
- exceptions not found。

## C. 质量验证

- `npm test`：19 files / 104 tests passed。
- `npm run type:check`：server/client 均通过。
- `npm run eslint`：通过。
- `npm run build:server`：通过。
- `dist/server/locales/{zh,th}/{common,errors,ui,validation}.json`：8 个构建资源存在。
- `git diff --check`：通过。

## Concerns

- 无。
