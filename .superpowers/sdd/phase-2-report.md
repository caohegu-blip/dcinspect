# 阶段 2 实施报告

## RED

先新增旧版 SQLite 文件升级测试，然后运行：

```text
npm test -- --run server/database/database.spec.ts
```

结果：1 个测试失败，`users.name_th` 不存在（预期 RED）。

## GREEN

实现版本化 SQLite 迁移、schema/SQL 双语列、master-data DTO/service 映射、认证用户泰语姓名和默认泰语种子后，运行：

```text
npm test -- --run server/database/database.spec.ts
```

结果：1 个测试文件、2 个测试通过。

同时新增 master-data 双语服务测试：

```text
npm test -- --run server/modules/patrol/local-sqlite.services.spec.ts
```

结果：1 个测试文件、3 个测试通过。

## 改动

- `server/database/database.ts` 使用 `PRAGMA user_version`，当前 schema 版本为 2；新库直接建最新字段，旧表通过 `PRAGMA table_info` + `ALTER TABLE ADD COLUMN` 补齐泰语列，迁移可重复执行且不触碰既有唯一约束或数据。
- `server/database/schema.ts` 和建表 SQL 增加用户、机房、点检项目、模板、计划、任务、异常单泰语字段。
- `server/modules/patrol/dto/` 的 rooms/items/templates/plans create/update DTO 增加泰语字段和主要泰语名称校验。
- rooms/items/templates/plans service 在 create/update/read 中持久化并返回泰语字段；计划返回 `roomNamesTh` 与 `templateNameTh`。
- `AuthService` / `LocalUser` 对接 `nameTh`，默认管理员、巡检员、20 条默认点检项目、默认机房、模板和计划提供泰语显示值；默认账号只在泰语字段为空时补种，不覆盖自定义值。
- `shared/api.interface.ts` 补充计划泰语关联字段。
- 未修改前端页面、任务/异常快照生成逻辑。

## 验证

```text
npm test
```

结果：17 个测试文件、45 个测试通过。

```text
npm run type:check
```

结果：server/client 均通过。

`git diff --check` 通过。

## Concerns

- ESLint 命令在 120 秒后转入后台，最终输出需要以后台任务结果为准；未修改前端。
- 对从更早版本已存在的默认点检项，启动时仅按默认 UUID 前缀补齐缺失的泰语名称；不会覆盖非空自定义泰语值。辅助字段的完整历史补种未扩展到任意用户自定义记录，符合不覆盖原则。
- 迁移测试覆盖所有要求的新增列、中文数据保留、`user_version`、唯一约束和二次打开幂等；快照双语逻辑留待阶段 3。
