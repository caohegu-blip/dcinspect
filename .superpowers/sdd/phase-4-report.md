# 双语计划阶段4报告

## RED / GREEN

- RED：新增 `server/i18n-http.spec.ts` 后首次运行，缺 token 中文测试通过但 `th-TH`、带 q 的 Accept-Language、泰语错误登录均返回中文，证明请求语言解析和错误翻译尚未实现。
- GREEN：配置 `nestjs-i18n`、自定义 Accept-Language resolver、全局异常过滤器翻译和资源加载后，HTTP 测试通过；覆盖缺 token、无角色、错误登录、资源不存在、状态冲突、非法 query、DTO 空值和文件错误。

## 资源与实现

- 共享资源仍位于 `shared/locales/{zh,th}/{common,ui,validation,errors}.json`，errors namespace 扩充了认证、权限、资源、冲突、上传、日期/Cron、任务业务校验和内部错误 key；中泰 key 对称且非空。
- `nestjs-i18n` 在 `server/app.module.ts` 正式配置，默认语言 `zh`；`server/common/i18n.ts` 实现只允许 `zh/th` 的 Accept-Language 解析，支持区域标签、q 值列表和不支持语言回退中文。
- `nest-cli.json` 配置 `../shared/locales/**/*.json` 复制到 `dist/server/locales`；`localePath()` 优先使用生产复制资源，开发环境回退共享目录。`npm run build:server` 已确认八个 JSON 资源出现在 `dist/server/locales`。
- `GlobalExceptionFilter` 保持现有响应 envelope/code/status，并对手写异常、动态点检项参数及 class-validator 错误做本地化；日志/stack/cause 保持内部信息，不受展示语言影响。

## 验证

- `npm test`：59 tests passed / 18 files。
- `npm run type:check`：server/client 均通过。
- `npm run build:server`：通过，资源已复制。
- `git diff --check`：通过。

## Concerns

- 动态业务异常仍通过全局 filter 的中文固定消息映射翻译，新增固定异常必须同步加入 `MESSAGE_KEYS` 与两个 errors JSON；自由文本不翻译。
- 当前项目的 DTO 主要由业务模块使用，认证登录接口仍使用内联 body 类型；验证错误由全局 filter 统一兜底为 validation namespace。
