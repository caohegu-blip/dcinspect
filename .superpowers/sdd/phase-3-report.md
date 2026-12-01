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

初始实现针对性测试：7 tests passed。

审查修复后新增并通过：

- `npm test -- server/modules/patrol/local-sqlite.services.spec.ts`：10 tests passed。
- RED 期间新增并确认失败：并发重复提交、额外/缺失 itemId、真实 SQLite trigger 回滚三项；失败分别暴露无状态条件更新、未校验 itemId 集合、异常插入不触发/不验证回滚。
- 任务提交现在以数据库 task.items 静态快照为权威，仅合并 result/value/description/photos/remark；异常名称、泰语名称和 level 来自权威任务快照。
- 并发 `Promise.allSettled` 测试确认同一任务只有一个成功提交和一组异常单。
- 真实 SQLite trigger 使异常插入失败，测试确认任务仍 pending 且无异常单。
- 生成任务后修改 master，提交生成异常，再修改 task/master，测试确认异常中泰 room/item/reporter 快照不变；派单/验收 Thai 人员及自由文本原样测试仍通过。

- `npm test`：17 test files / 53 tests passed。
- `npm run type:check`：server/client 均通过。
- `git diff --check`：修复提交前再次通过。

## Concerns

- Vitest/Vite 每次运行都会输出现有 `configLoader: native` 的弃用警告；不影响测试结果，未在本阶段处理。
