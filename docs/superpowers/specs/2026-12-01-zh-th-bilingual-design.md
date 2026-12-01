# 中泰双语模块设计

## 目标

将机房巡检系统改造为仅支持中文与泰语的双语系统。界面固定文案、验证消息和后端业务错误全部支持语言切换；可维护的业务基础数据增加泰语字段；任务与异常单同时保存中文和泰语快照。

系统不提供英文界面。技术代号、编号、用户名、员工号、IP、Cron、UPS、JWT、经纬度和数值单位可保留原文。

## 方案

采用完整双语模型：

- 固定文案由文件化翻译资源维护；
- 业务基础数据使用明确的中文字段与泰语字段；
- API 返回两种字段，前端根据当前语言选择；
- 后端错误根据 `Accept-Language` 返回中文或泰语；
- 任务和异常生成时同时复制中泰快照；
- 泰语字段为空时回退中文，保证已有数据升级后页面不空白。

不使用自动机器翻译，也不使用通用 translations JSON 字段。

## 支持语言

- `zh`：中文，默认语言；
- `th`：泰语。

语言选择保存到：

1. `localStorage`，用于前端启动时立即恢复；
2. `lang` Cookie，供前后端共享；
3. `Accept-Language` 请求头，供后端选择错误与验证消息。

登录页、桌面侧栏和移动导航均提供 `中文 / ไทย` 切换。切换立即生效，不刷新页面。

## 文件化翻译资源

统一存放：

```text
shared/locales/
  zh/
    common.json
    ui.json
    validation.json
    errors.json
  th/
    common.json
    ui.json
    validation.json
    errors.json
```

命名空间：

- `common`：保存、取消、删除、启用、状态、语言等通用文案；
- `ui`：登录、导航、任务、巡检执行、异常、统计和四个管理页面；
- `validation`：前端表单与后端 DTO 校验消息；
- `errors`：认证、权限、资源不存在、状态冲突、上传和内部错误。

中文和泰语文件必须有完全相同的 key。自动测试检查 key 对称、值非空，并扫描当前活跃页面，阻止重新硬编码中泰界面文案。

## 技术实现

### 前端

使用 `i18next`、`react-i18next` 和 `i18next-browser-languagedetector`：

- 启动时在 React 渲染前完成初始化；
- 默认语言为中文；
- 只允许 `zh` 和 `th`；
- 语言切换同步 localStorage、Cookie 和 Axios `Accept-Language`；
- 日期、星期、数字和相对时间按当前语言格式化；
- 中文使用现有字体栈，泰语增加 `Noto Sans Thai`、Tahoma 等本地字体回退。

### 后端

使用共享语言文件和 `Accept-Language` 解析：

- `zh-CN`、`zh` 归一化为 `zh`；
- `th-TH`、`th` 归一化为 `th`；
- 其他语言回退 `zh`；
- 认证、权限、参数错误、资源不存在、冲突和文件错误使用翻译 key；
- 日志继续使用稳定的内部信息，不依赖展示语言。

## 数据库字段

SQLite 使用 snake_case；TypeScript/API 使用 camelCase。

### users

```text
name
name_th
```

姓名属于专有名称，不自动翻译。默认账号提供正式泰语显示名；后续本地用户若无泰语名则回退 `name`。

### rooms

```text
name / name_th
address / address_th
owner_name / owner_name_th
```

`code`、经纬度不翻译。

### check_items

```text
name / name_th
category / category_th
standard / standard_th
method / method_th
```

编号、结果类型、单位、范围、拍照模式和异常级别由代码/翻译文件表达，不增加语言字段。

### check_templates

```text
name / name_th
description / description_th
```

### check_plans

```text
name / name_th
executor_name / executor_name_th
```

Cron 和截止时长不翻译。

### check_tasks 快照

```text
plan_name / plan_name_th
room_name / room_name_th
executor_name / executor_name_th

items[].name / items[].nameTh
items[].category / items[].categoryTh
items[].standard / items[].standardTh
items[].method / items[].methodTh
```

### exception_orders 快照

```text
room_name / room_name_th
item_name / item_name_th
reporter_name / reporter_name_th
handler_name / handler_name_th
acceptor_name / acceptor_name_th
```

异常描述、巡检备注、整改说明和验收意见属于交易型自由文本，保存操作者实际输入的原文，不进行机器翻译，也不自动复制成伪翻译。

## SQLite 迁移

现有数据库不能仅依赖 `CREATE TABLE IF NOT EXISTS`。增加版本化、幂等迁移：

1. 使用 `PRAGMA user_version` 记录版本；
2. 对已有表执行 `ALTER TABLE ADD COLUMN`；
3. 迁移不覆盖现有中文数据；
4. 新泰语字段初始为空；
5. 默认种子数据补充正式泰语内容；
6. 任务 JSON 快照读取兼容旧记录中不存在泰语字段的情况；
7. 普通重启不覆盖用户维护的中泰数据。

迁移测试使用旧版临时数据库，验证升级后原数据、约束和任务去重仍然存在。

## API 与 DTO

基础数据的请求和响应增加：

- `nameTh`、`addressTh`、`categoryTh`、`standardTh`、`methodTh`、`descriptionTh`；
- 人员快照按实体增加对应 `*NameTh`；
- 创建/编辑表单提交中泰字段；
- 主要名称的中文和泰语均为新建记录必填项；
- 辅助字段遵循配对规则：中文辅助字段有值时，表单提示补充泰语，但历史数据允许保存和回退；
- GET API 返回两种字段，管理表单始终能同时维护中泰内容。

## 业务字段显示规则

集中提供 `localizedField(zh, th, language, emptyKey)`：

1. 中文模式优先中文；
2. 泰语模式优先泰语；
3. 泰语为空时回退中文；
4. 中文为空时回退泰语；
5. 两者都为空时显示本地化的“未填写”；
6. 页面不得自行分散编写语言判断。

## 页面翻译范围

所有现有功能页均纳入：

- 登录页：品牌说明、表单、账号提示、错误；
- 应用壳：导航、在线状态、角色、退出、语言切换；
- 任务中心：KPI、状态、筛选、任务卡、截止时间、空状态；
- 巡检控制台：进度、正常/异常、标准、方法、数值、备注、照片、提交校验；
- 异常中心：状态、等级、派单、整改、验收、驳回和提示；
- 运行概览：指标、图表标题、机房分布、时间；
- 机房资产：列表、状态、删除确认和双语表单；
- 点检项目：列表、分类、标准和双语表单；
- 检查模板：列表、项目选择和双语表单；
- 巡检计划：列表、机房、模板、执行人、Cron 说明和双语表单；
- 加载、空状态、网络错误、权限错误、404 和全局错误边界。

语言切换不改变路由，不重复维护两套组件。

## 双语维护表单

管理表单采用清晰的双语分组：

- 中文字段标记 `中文`；
- 泰语字段标记 `ไทย`；
- 名称字段左右并列，移动端上下排列；
- 描述/标准等长文本分别显示；
- 当前语言对应的输入组视觉优先，但另一语言始终可编辑；
- 删除、启停和权限规则保持不变。

## 错误与回退

- 翻译 key 缺失时开发环境显示 key 并记录警告，生产环境回退中文；
- API 错误优先使用后端本地化消息；
- 网络错误由前端语言文件处理；
- 业务泰语字段缺失只回退中文，不阻断历史记录显示；
- 语言切换失败时保持当前语言，不写入无效值。

## 验收与测试

1. 中泰四个 namespace 的 key 完全一致且值非空；
2. 活跃界面没有未纳入语言文件的固定中泰文案；
3. Axios 请求携带正确 `Accept-Language`；
4. 登录前后切换语言立即生效并持久化；
5. 管理员可同时维护中文和泰语基础数据；
6. 泰语字段为空时按规则回退中文；
7. 新任务和异常单保存中泰快照，修改基础数据不改变历史记录；
8. 旧 SQLite 数据库自动迁移且数据不丢失；
9. 桌面和 375px 移动端完整检查全部页面；
10. 管理员与巡检员权限在两种语言下保持一致；
11. 类型检查、测试、ESLint、Stylelint、生产构建和真实 HTTP 冒烟均通过。

## 非目标

- 不提供英文或第三种语言；
- 不自动翻译用户输入的异常描述、备注、整改或验收意见；
- 不翻译代码、编号、员工号、IP、Cron、UPS 等技术标识；
- 不改变现有巡检、权限、异常闭环和照片水印业务规则。
