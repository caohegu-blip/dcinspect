# 阶段 3 双语计划报告

## 状态

DONE_WITH_CONCERNS

## RED 证据

先新增任务生成双语快照、提交异常单双语快照/旧任务兼容测试，再运行：

```text
npm test -- server/modules/patrol/local-sqlite.services.spec.ts
Test Files 1 failed
Tests 6 passed | 2 failed
```

失败原因分别是任务响应缺少 planNameTh/roomNameTh/executorNameTh 与 items 双语字段，以及旧任务提交链路尚未支持 userNameTh/异常快照字段。

## 改动

- 任务生成复制计划、机房、执行人及点检项的中泰快照；任务响应返回全部双语字段。
- `TaskCheckItemDto` 增加可选 `nameTh/categoryTh/standardTh/methodTh`，并通过 whitelist 验证测试。
- 任务提交生成异常单时复制机房、点检项、报告人的中泰快照；旧 JSON 缺少泰语字段仍可读取和提交。
- 异常单映射返回全部双语字段；派单保存 `handlerNameTh`，验收保存 `acceptorNameTh`。
- JWT 登录 payload 增加 `nameTh`；请求上下文仍由当前用户查询填充，旧 token 不含该字段时兼容。
- 修复 SQLite 事务回调使用异步函数导致事务未执行的问题，保持提交任务与异常单写入在同一事务内。
- 自由文本（异常描述、整改说明、验收意见）保持原文。

## GREEN/验证证据

- `npm test -- server/modules/patrol/local-sqlite.services.spec.ts`：7 tests passed。
- `npm test`：17 test files / 50 tests passed。
- `npm run type:check`：server/client 均通过。
- `git diff --check`：通过；仅有 Git 的 LF/CRLF 提示。

新增测试覆盖生成后修改计划/机房/点检项 master 不影响历史任务、旧任务缺 Thai 字段可读取/提交、异常快照与自由文本、派单/验收人员 Thai 快照、DTO whitelist 保留 Thai 字段，以及 SQLite 事务路径。

## Concerns

- Vitest/Vite 每次运行都会输出现有 `configLoader: native` 的弃用警告；不影响测试结果，未在本阶段处理。
- 用户要求的提交消息 attribution 指定 Opus 5，将在提交时使用该 attribution。
