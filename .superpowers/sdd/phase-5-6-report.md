# 阶段 5+6 实施报告

## 状态

DONE：阶段 5 全前端中泰翻译与阶段 6 双语维护表单全部完成，自动化验证全部通过。阶段 7 的真实浏览器与 HTTP 验收已完成，证据见 `.superpowers/sdd/phase-7-report.md`。

## 页面与字段矩阵

| 页面/组件 | 固定文案 | 双语业务字段 | 状态/格式化 | 维护字段 |
| --- | --- | --- | --- | --- |
| Login / RequireLogin / ErrorBoundary | 中文、ไทย即时切换 | 当前用户姓名回退 | 本地化错误、加载 | 不适用 |
| Layout / Modal / LanguageSwitcher | 导航、角色、在线、aria、关闭、退出 | 用户 `name/nameTh` | 角色 key | 不适用 |
| Tasks | 标题、KPI、筛选、空态、错误、操作 | plan/room/executor 快照 | status/frequency、Bangkok 日期时间、数字 | 不适用 |
| TaskExecute | 控制台、校验、toast、结果、备注、照片 | item name/category/standard/method；room/plan/executor | result/level/photo mode、Bangkok 截止时间 | 不适用 |
| Exceptions | tab、派单、整改、验收、空态、toast | room/item/reporter/handler/acceptor | status/level、Bangkok 时间 | 人员选择保留中泰姓名快照 |
| Stats | KPI、趋势、机房分布、空态 | roomName/roomNameTh 快照 | zh-CN/th-TH 日期、数字、百分比 | 不适用 |
| Rooms | 列表、状态、确认、空态、错误 | name/address/ownerName | enabled 状态、坐标 | `name/nameTh`、`address/addressTh`、负责人中泰快照 |
| CheckItems | 列表、筛选、确认、空态、错误 | name/category/standard/method | resultType/photoMode/level/enabled | 四组中泰字段，主名称双语必填 |
| Templates | 列表、确认、空态、错误 | name/description；候选 item/category/standard | enabled、日期 | `name/nameTh`、`description/descriptionTh` |
| Plans | 列表、确认、生成反馈、空态、错误 | name、roomNames、template、executor | enabled、日期、数字 | `name/nameTh`；执行人两种姓名快照 |
| PhotoCapture / PhotoImg / PhotoZoom | 按钮、aria、alt、toast、错误 | 当前语言巡检人和机房名 | 中泰标签、泰语星期、Bangkok 时间 | 不适用 |

Thai 业务字段为空时统一通过 `useLocalizedField` / `localizedField` 回退中文；页面不直接判断语言选择业务字段。

## RED / GREEN

### RED

新增测试后首次运行确认失败：

- `format-locale.spec.ts`：集中格式化模块不存在；
- `watermark.spec.ts`：旧水印仅中文且无 Thai 星期；
- `form-payloads.spec.ts`：四表单双语 payload builder 不存在；
- `localization-source-contract.spec.ts`：扫描发现大量活跃 UI 中文硬编码；
- 失败总览还覆盖旧 API 前端兼容类型与页面分散固定标签。

### GREEN

实现并通过：

- 业务字段中文/泰语切换与双向回退；
- zh-CN/th-TH 日期、星期、数字与 Asia/Bangkok 时区；
- 中泰水印标签、Thai 星期、定位回退；
- Rooms / Items / Templates / Plans 双语必填、payload 与人员双语快照；
- task/exception/photoMode/level/resultType/frequency 翻译 key；
- 独立代码审查发现并修复真实 API error envelope、定位水印、历史 Thai 空值编辑、双语字段高亮、辅助字段回退提示、统计错误态与移动日期标签问题；
- API 后端 message 优先、网络/403 前端本地化；
- 翻译资源 key 对称、非空、无重复；
- 活跃前端源码硬编码契约。

## 硬编码扫描例外

源码契约扫描 `client/src` 活跃 `.ts/.tsx`，排除测试文件，并允许：

- 精确业务默认值 `环境`、`目视`（不是 UI key）；
- 注释行；
- `console.*` 内部诊断文本；
- 技术标识、编号、Cron、URL、CSS、文件名等非翻译内容。

扫描同时覆盖 quoted JSX 属性/字符串和直接 JSX 可见中文/泰文，并禁止页面出现 `language === 'th'` 业务字段选择。

## 验证结果

- 针对性 localization 测试：通过（5 files / 25 tests）；
- 完整 `npm test`：通过（23 files / 120 tests）；
- `npm run type:check`：通过（server + client）；
- `npm run eslint`：通过；
- `npm run stylelint`：通过；
- `npm run build:client`：通过；仅保留既有 Vite 大 chunk 提示；
- `git diff --check`：通过；仅 Windows LF/CRLF 提示。

## Concerns

1. 阶段 7 已完成真实 HTTP、admin/inspector 双语权限、桌面与 375px 浏览器验收；详见 `.superpowers/sdd/phase-7-report.md`。
2. Vite 构建仍提示主 chunk 超过 500 kB；这是非阻塞性能提示，本次未做无关的代码分割重构。

## 独立审查修复闭环

| 编号 | 原失败场景 | 修复提交/实现 | 自动化证据 |
| --- | --- | --- | --- |
| I1 | 编辑清空被序列化为 `undefined`，旧 Thai/负责人/描述仍保留 | `60f82e1`：create/update payload 分型，更新以 `null` 明确清空，DTO/Service 支持 nullable | `form-payloads.spec.ts`；`local-sqlite.services.spec.ts` 四类真实写入再读回 |
| I2 | 管理页失败伪装为空数据，TaskExecute 失败伪装 404，无全局 404 | `86401b8`：loading/error/empty/retry，TaskExecute 状态区分，本地化 NotFound | `localization-source-contract.spec.ts` 状态契约；HTTP error helper 测试 |
| I3 | 源码契约漏共享组件、可见属性、别名、英文和伪 helper | `e8c0a3f` + `8289b32`：全活跃 TSX AST 扫描、helper 绑定来源、别名传播、description/数组字段和失败 fixture | `localization-source-contract.spec.ts` 10 tests |
| I4 | 品牌副标题、登录页 footer、小时单位硬编码 | `e8c0a3f`：全部进入中泰资源 | 资源对称/重复 key 测试与可见文案 AST 契约 |
| I5 | 缺少相对截止时间，计数/序号未统一本地化 | `e8c0a3f`：Bangkok 相对时间与 `formatNumber` 全面接入 | `format-locale.spec.ts`；数字出口 AST 契约 |
| I6 | 已提交任务和异常照片无法打开大图 | `e350ef5`：共享 `PhotoGallery` + `PhotoZoomDialog` | `PhotoGallery.spec.ts` 4 tests |
| I7 | 空/HTML/未知响应和原生 Error 直出技术消息；feature fallback 覆盖 network/403 | `86401b8`：可信 envelope、当前请求语言校验、network/403 优先 | `http.spec.ts` 覆盖旧语言、网络、403、未知响应；PhotoCapture fallback 契约 |
| I8 | 错误 state 保存已翻译字符串，切换语言仍显示旧语言 | `86401b8`：state 保存结构化错误/translation key，渲染时求值 | error-state AST 契约与 HTTP language tests |
| I9 | Stats 按中文房间名合并，Thai 身份任意 | `e350ef5` + `8289b32`：按 roomId 聚合并在 API 返回稳定 roomId，legacy 使用复合策略 | 同名不同 roomId、Thai 名变更、完全同名测试 |
| M1 | 死状态/error helper 与页面平行映射 | `e8c0a3f`：删除旧 helper，页面使用统一格式化/翻译契约 | typecheck + source contract |
| M2 | <768 双语表单仍双列，部分触控目标不足 36px | `e350ef5`：断点与触控尺寸修复 | `responsive-layout.spec.ts` |
| M3 | 报告无法逐项审计 | 本节逐项列出失败、修复和测试 | 本报告 + 独立复审 |
| 附加 | overdue 并发提交缺专用回归 | `e350ef5`：pending/overdue 参数化 | `local-sqlite.services.spec.ts` 并发用例 |

审查后最新定向验证：`localization-source-contract.spec.ts` 与 `local-sqlite.services.spec.ts` 共 27 tests 通过；完整验证由阶段 7 重新执行并记录。
