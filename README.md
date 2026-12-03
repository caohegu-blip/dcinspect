# dcinspect
IT机房巡检系统

## 本地数据目录与迁移

从项目根目录启动时，数据库、JWT 签名密钥和受保护照片默认位于代码目录**同级**的 `localdata/`：分别为 `dcinspect.sqlite`、`jwt-secret`、`uploads/`。不要把该目录加入 Git，也不要公开其文件；旧数据仍保留在 Windows 的 `%LOCALAPPDATA%\dcinspect`。

首次从旧版迁移（Windows PowerShell，在项目根目录执行）：

```powershell
# 先停止正在运行的旧服务，确保没有进程继续写入旧数据库
npm run migrate:localdata
npm run build
npm start
```

迁移脚本以 SQLite 备份接口包含 WAL 中的记录，复制并核对签名密钥和照片；目标 `../localdata` 已存在时会拒绝覆盖，失败不会删除旧目录。迁移后不要同时运行指向新旧目录的服务。若旧目录不在默认位置，可在迁移命令前设置 `$env:DCINSPECT_LEGACY_DATA_DIR = '<旧数据目录>'`。

在 Linux 容器内，将数据目录挂载为持久卷，并将 `DCINSPECT_DATA_DIR` 设置为容器内的**挂载路径**（例如 `/data`）。例如容器运行参数为 `-v <主机数据目录>:/data -e DCINSPECT_DATA_DIR=/data`；服务和 `npm run bootstrap:admin` 须使用相同环境变量。挂载目录必须归服务用户所有且权限为 `0700`，照片和密钥限所属用户读取。已有权限过宽的目录会被拒绝，需在部署前调整卷的所有者和权限；不要依赖容器当前工作目录来定位持久数据。若需改用其他本机目录，同样设置 `DCINSPECT_DATA_DIR`（允许绝对路径或相对于启动工作目录的路径；不得为空）。

## 飞书群点检任务提醒（可选）

管理员登录后在左侧“飞书提醒配置”（`/reminder-settings`）填写群机器人 webhook、同事可访问的应用根地址并启用；保存后可手动点击“发送测试卡片”验证群消息。测试卡片不 @ 同事、不创建任务；**点击测试按钮会真的向配置的群发送消息**。仅管理员可访问配置接口，页面和读取接口不回显完整 webhook；更换时输入新地址，留空则保留旧值。页面配置保存在受保护的本地 SQLite 中（数据库及备份应按密钥管理），无需重启即生效。管理员在页面选择停用后，即使部署环境中仍有 webhook，也不会自动推送；手动测试仍可用。未在页面保存过配置时，才使用下面的环境变量作为默认值。

配置生效后，自动生成及管理员手动生成的每个**新任务**会单独推送一张卡片。点检提交产生异常时，同一任务的异常项合并为一张卡片，提醒所有启用管理员到异常处置中心派单；任务首次逾期未提交时也会单独提醒管理员督促巡检员。两种管理员卡片逐一 @ 启用的管理员（不使用 @所有人）；已经派完的异常或已完成的逾期任务在发出前会跳过过时提醒。工号被用作飞书 `user_id` 来 @ 执行人和管理员；请先确认飞书通讯录中的 `user_id` 确实等于此工号，且机器人已加入目标群。外部群聊可能只允许通过 `open_id` @ 个人，此时需要先调整身份映射，不能假定成功。卡片按钮打开相应的任务或管理页面，未登录时会先要求登录；强制修改密码仍优先。

在启动服务的**同一进程环境**中注入两个变量作为备用部署配置（不要写进 Git、compose 文件或提交 `.env`；以下仅为占位符）：

```powershell
$env:FEISHU_TASK_WEBHOOK_URL = '<从飞书群机器人配置中取得的 webhook>'
$env:DCINSPECT_PUBLIC_URL = 'https://inspection.example.com'
npm start
```

Docker Compose 会读取启动 `docker compose up -d` 的终端环境中的这两个变量并传给容器；修改后重新创建容器以应用新环境变量。页面未保存配置且变量均未配置时功能禁用，期间创建的任务不会补发；没有页面配置且只配置一项或 URL 不合法则拒绝启动。不要在群内公开 webhook，也不要在终端记录、截图或日志里展示实际值；若 URL 已泄露，在飞书中重新生成机器人密钥。不要将公网应用 URL 指向 `localhost`，群成员无法访问。通知记录存放于原 SQLite 数据库：新任务提醒在 `task_reminders`，异常/逾期管理员提醒在 `admin_alerts`。管理员提醒失败后固定间隔 1 分钟重试，含首次共最多尝试 8 次；失败不影响点检提交或任务状态更新，可查询状态和非敏感错误类别排查，无须展示密钥。自动测试不会向飞书发送消息；真实群投递及 @ 效果需由管理员主动验证。

## Docker 部署（全新实例）

需要独立部署包时，在源码仓库根目录执行 `npm run package:docker`，它会以当前工作区源码重新生成 `docker-deploy/` 和 `dcinspect-docker.zip`。两者内容一致；ZIP 解压后进入 `docker-deploy/` 执行下述 Docker Compose 命令。每次源码更新后重新运行打包命令；提交前可执行 `node scripts/package-docker.mjs --check` 只读核对源码、目录与 ZIP 是否一致。生成器只替换这两个部署产物，不复制测试文件、本机数据库、上传照片、密钥或 `.env`。不要将真实 webhook 写入打包文件。




需要 Docker Engine / Docker Desktop 和 Compose v2。在项目根目录的交互式终端依次运行：

```powershell
docker compose build
# 首次创建命名卷后，将卷根目录交给容器内的 node 用户并收紧权限
docker compose run --rm --user root app sh -c "chown node:node /data && chmod 700 /data"
# 交互式创建首位管理员；密码只在终端输入，不要写入 compose 文件或 shell 历史
docker compose run --rm app node dist/server/bootstrap-admin-cli.js
docker compose up -d
docker compose logs --tail 100 app
```

在宿主机打开 `http://localhost:12000`；同一内网的其他设备打开 `http://<宿主机内网IP>:12000`（将占位符替换成实际 IP，不要把 `0.0.0.0` 填进浏览器）。Compose 将宿主机 `0.0.0.0:12000` 映射至容器的 `3000` 端口；请只允许可信内网访问宿主机 TCP 12000，并在 Windows 防火墙中按需为专用网络放行。若需公网访问，应另行配置 HTTPS 反向代理和访问控制，不要直接暴露此端口、数据库、照片或 JWT 密钥。数据库、上传照片和签名密钥保存在 Docker 命名卷 `dcinspect_data`，容器重新构建或 `docker compose down` 后仍然存在；不要在保留数据时运行 `docker compose down -v`。容器以非 root 用户运行，服务监听容器内 `0.0.0.0:3000`。

全新本地安装若不使用 Docker：停止服务后移走或清空项目同级的 `../localdata/`，执行 `npm run build` 和 `node dist/server/bootstrap-admin-cli.js`（需要交互式终端），然后 `npm start`。首次启动会自动创建数据库结构和点检项目库，管理员账号需要手动创建。Docker 命名卷与本地 `../localdata/` **不共享数据**；切换部署方式前如需保留数据，请先备份并另行迁移。本文的清空步骤不涉及旧版 `%LOCALAPPDATA%\dcinspect`。
