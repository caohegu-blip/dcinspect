# 双语计划阶段4报告

## RED / GREEN

- RED：新增 `server/i18n-http.spec.ts` 后首次运行，缺 token 中文测试通过但 `th-TH`、带 q 的 Accept-Language、泰语错误登录均返回中文，证明请求语言解析和错误翻译尚未实现。
- GREEN：配置 `nestjs-i18n`、自定义 Accept-Language resolver、全局异常过滤器翻译和资源加载后，HTTP 测试通过；覆盖缺 token、无角色、错误登录、资源不存在、状态冲突、非法 query、DTO 空值和文件错误。

## 资源与实现

- 共享资源仍位于 `shared/locales/{zh,th}/{common,ui,validation,errors}.json`，errors namespace 扩充了认证、权限、资源、冲突、上传、日期/Cron、任务业务校验和内部错误 key；中泰 key 对称且非空。
- `nestjs-i18n` 在 `server/app.module.ts` 正式配置，默认语言 `zh`；`server/common/i18n.ts` 实现只允许 `zh/th` 的 Accept-Language 解析，支持区域标签、q 值列表和不支持语言回退中文。
- `nest-cli.json` 配置 `../shared/locales/**/*.json` 复制到 `dist/server/locales`；`localePath()` 优先使用生产复制资源，开发环境回退共享目录。`npm run build:server` 已确认八个 JSON 资源出现在 `dist/server/locales`。
- `GlobalExceptionFilter` 保持现有 response envelope/status/code；未知 500 只返回稳定 INTERNAL_ERROR、本地化 message 和 timestamp，服务端以固定事件记录已清洗 stack；ValidationPipe 保留 ValidationError[] 并返回结构化 fieldErrors。
- 任务动态错误、异常状态特定冲突、上传缺文件/MIME/大小限制均已接入结构化 key+args 异常；过滤器保留旧异常的兼容映射以支持尚未迁移的历史调用点。

## 验证

- `npm test`：60 tests passed / 18 files。
- `npm run type:check`：server/client 均通过。
- `npm run build:server`：通过，资源已复制。
- `git diff --check`：通过。

## Concerns

- 过滤器仍保留旧中文异常的兼容映射，便于尚未逐一迁移的历史固定异常继续工作；新代码应优先使用 `LocalizedHttpException`，避免新增中文反向映射。
- 尚未增加从项目外 cwd 直接启动 dist/server 的独立进程测试，但 `localePath()` 已改为基于 `__dirname` 的候选路径，并由 build 产物路径验证覆盖。
