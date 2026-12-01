# 阶段 5+6 实施报告

## 状态

DONE：阶段 5 全前端中泰翻译与阶段 6 双语维护表单全部完成，自动化验证全部通过。阶段 7 的真实浏览器与 HTTP 验收仍按实施计划独立保留为 pending。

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

- 针对性 localization 测试：通过（5 files / 23 tests）；
- 完整 `npm test`：通过（23 files / 120 tests）；
- `npm run type:check`：通过（server + client）；
- `npm run eslint`：通过；
- `npm run stylelint`：通过；
- `npm run build:client`：通过；仅保留既有 Vite 大 chunk 提示；
- `git diff --check`：通过；仅 Windows LF/CRLF 提示。

## Concerns

1. 阶段 7 的真实 HTTP `Accept-Language` 冒烟、admin/inspector 双语权限回归、桌面与 375px 浏览器截图尚未执行；这些不属于本次阶段 5+6 交付范围。
2. Vite 构建仍提示主 chunk 超过 500 kB；本次未做无关的代码分割重构。
