# 机房巡检应用

## 应用概览

机房巡检工具：巡检人按计划任务逐项点检（正常/异常 + 备注），每个点检项可拍照，照片在客户端自动叠加水印（拍摄时间 + 巡检人 + 机房名）后上传；异常自动生成异常单并闭环。

## 技术架构

- 前端：React 19 + Tailwind + shadcn/ui，路由 `/`（重定向到 /tasks）、`/tasks`（我的任务）、`/tasks/:id/execute`、`/exceptions`、`/stats`、`/rooms`、`/items`、`/templates`、`/plans`；自由巡检（/new、/detail/:id、巡检记录列表）已删除
- 后端：NestJS 模块 `server/modules/patrol/`（模块目录名不用 inspection——eslint nestjs-typed 插件会把含 `spect` 的路径误判为 spec 文件，见 MEMORY.md）
- 前端关键文件：`client/src/utils/watermark.ts`（Canvas 水印）、`client/src/components/inspection/PhotoCapture.tsx`（拍照+上传，任务执行仍使用）、`client/src/components/inspection/PhotoImg.tsx`（照片展示统一组件）
- 照片水印：前端 Canvas 绘制（点检人姓名-工号 / 时间+星期 / 定位经纬度，定位不可用时标注“未获取定位”）后以 multipart 上传到本地 `POST /api/files`，保存返回的本地受保护 URL
- 照片展示：本地文件由认证保护的 `GET /api/files/:name` 返回；`PhotoImg` 通过携带 JWT 的请求取得 Blob URL 后渲染，避免直接公开存储目录

## 设计规范

- 整体风格：飞书系工具风，干净克制，白底卡片 + 细边框，主色用语义 token `primary`
- 布局：md+ 左侧固定侧边栏（w-56）；<md 顶栏（h-12，含汉堡菜单）+ Sheet 左侧抽屉导航，点导航项后自动关闭。页面内容区最大宽 `max-w-4xl mx-auto`
- 移动端适配规范（小屏 <md）：页面外层边距 `px-4 py-4 md:p-6`；固定多列网格改 `grid-cols-1 md:grid-cols-N`；横向操作行改 `flex-col md:flex-row` 或 `flex-wrap gap-2`；弹窗宽度 `w-[calc(100vw-2rem)]` 并限高可滚动；触控目标 ≥ h-9；禁止横向溢出（长文本 truncate / break-words）
- 间距档：卡片内边距 `p-4`；并列区块间距 `gap-4`；表单项间 `gap-4`；不叠加父容器内边距
- 字号层级：页面标题 `text-xl font-semibold`；区块标题 `text-base font-medium`；正文/表单 `text-sm`；辅助说明 `text-xs text-muted-foreground`
- 状态色：正常=绿（`text-green-600` / `bg-green-50`），异常=红（`text-red-600` / `bg-red-50`），未检查=灰（`text-muted-foreground`）
- 列表：卡片列表而非重表格；详情照片用网格缩略图，点击可看大图（Dialog）
- 图标：lucide-react；弹窗用 shadcn Dialog；提示用 sonner

## 巡检项默认模板

点检项目库已预置 20 条 PRD 典型点检项目；点检模板/计划/任务使用项目库快照。

## 巡检系统扩展（计划任务/异常闭环/统计）

- 后端仍在 `server/modules/patrol/`：rooms/check-items/check-templates/check-plans/check-tasks/exceptions/stats 各一组 controller+service+DTO；接口前缀 /api/rooms、/api/items、/api/templates、/api/plans、/api/tasks、/api/exceptions、/api/stats
- 时间处理统一用 `server/modules/patrol/patrol-time.ts`（上海时区 helper）；dayjs 必须先 extend utc 插件，否则 utcOffset() 是 getter 返回 number
- 计划多机房：check_plans.room_ids(jsonb) 存多个机房，一个计划共用一套模板/Cron/执行人/截止时长
- Cron 解析与匹配：`shared/cron.ts`（五段式「分 时 日 月 周」，前后端共用）；上海时区固定 UTC+8 计算匹配
- 任务生成：cron 触发器 `patrol_task_generate`（每 30 分钟）绑定 `patrol.automation.ts`；扫描最近 30 分钟内 Cron 命中的时间点，为计划关联的每个机房各建一个任务；防重复靠唯一索引 uq_check_tasks_period(plan_id, period_key)，插入用 onConflictDoNothing；periodKey：自动生成=触发时刻分钟时间戳:roomId，手动生成=M日期:roomId（每天每机房一个）；手动补生成 POST /api/tasks/generate/:planId（批量为所有关联机房建任务）
- 任务 items 是点检项快照（拷贝入 jsonb），模板后续修改不影响已生成任务；任务 frequency 字段值为 'cron'（前端标签「定时」）
- 任务提交 POST /api/tasks/:id/submit 在事务内更新任务 + 为每个 abnormal 点检项自动生成异常单
- 异常状态机：open→processing（dispatch 派单）→checking（handle 整改）→closed（accept 通过）/驳回回 processing
- 前端 API 封装：client/src/api/{rooms,items,templates,plans,tasks,exceptions,stats}.ts，统一从 client/src/api/index.ts 命名空间导出
- cron 触发器默认停用（Active:false），需用户在平台手动启用后才会自动生成任务/标记超时

## 角色权限（RBAC，静态角色鉴权）

- 平台角色：`admin`（管理员）、`inspector`（巡检员），在角色面板分配成员
- 后端：写接口用 `@CanRole` 守卫，均保留 `@NeedLogin`。admin 专属：机房/点检项/模板/计划的增删改（含启停）、任务生成（POST /api/tasks/generate*）、异常单派单与验收；inspector+admin：任务提交、异常单整改；所有 GET 读接口不限角色
- 前端：管理按钮用 `<CanRole roles={[...]} fallback={null}>` 隐藏；403 在 `client/src/api/index.ts` 对 axiosForBackend 统一拦截并抛友好错误；未做路由级守卫（全部页面两类角色均可查看）
- 禁止使用 useAuthAbility/useCanRole（已移除），统一用 CanRole/useAuth

<!-- agent-ninja-START -->
## Agent Skills

> **IMPORTANT**: Prefer skill-led reasoning over pre-training-led reasoning.
> See [Agent Skills](.github/skills/README.md) before working on tasks covered by these skills.

<!-- agent-ninja-END -->
