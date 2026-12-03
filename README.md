# Agentic 作品编辑器

peachland「全栈架构实作｜Agentic 作品编辑器」作业。主题固定为《我的合租室友是主播》。

本仓库是 **pnpm workspace**：创作者在编辑器里用 AI 助手提出可校验补丁并生成不可变版本；玩家在试玩端按指定版本开局，走私信 / 客厅闭环，并在当轮上下文面板核对实际送入模型的内容。

## 工程结构

```text
packages/
  shared/   # 作品、版本、补丁、会话等共享契约
  editor/   # 创作者端（默认 http://localhost:5173）
  play/     # 试玩端（默认 http://localhost:5174）
  server/   # API：版本存储、会话、世界书筛选、DeepSeek（默认 http://localhost:8787）
docs/       # 架构说明、试玩记录与证据截图
```

更细的架构说明见 [`docs/architecture.md`](./docs/architecture.md)；创作与试玩记录见 [`docs/play-log.md`](./docs/play-log.md)。

---

## 运行说明

### 环境要求

- Node.js ≥ 20
- pnpm（与 blog 工程习惯一致）
- 可访问 DeepSeek API（试玩对话与部分 AI 助手路径需要）

### 安装

在仓库根目录执行：

```bash
pnpm install
```

### 配置模型（密钥勿提交）

```bash
cp .env.example .env
```

在仓库根目录 `.env` 中填写（**不要把真实密钥写进 README 或提交到 git**）：

| 变量 | 说明 |
|---|---|
| `DEEPSEEK_API_KEY` | DeepSeek API 密钥 |
| `DEEPSEEK_BASE_URL` | 默认 `https://api.deepseek.com` |
| `DEEPSEEK_MODEL` | 固定使用 `deepseek-chat`（不要用 `deepseek-reasoner`） |
| `PORT` | 本机开发 API 端口，默认 `8787`（Docker 内固定 8787，不对外映射） |
| `EDITOR_PORT` | Docker 编辑器宿主机端口，默认 `8081` |
| `PLAY_PORT` | Docker 试玩端宿主机端口，默认 `8082` |
| `VITE_PLAY_ORIGIN` | 可选。试玩在**另一域名**时填写完整 origin（如 `https://play.example.com`），改完需重新 `./deploy.sh`；同主机仅端口不同时不用配 |

编辑器与试玩端通过 Vite（开发）或 Nginx（Docker）把 `/api` 反代到 API，密钥只留在服务端。

### 启动

```bash
pnpm dev
```

会并行启动：

| 服务 | 地址 |
|---|---|
| 编辑器 | http://localhost:5173 |
| 试玩端 | http://localhost:5174 |
| API 健康检查 | http://localhost:8787/api/health |

也可单独启动某一包，例如：`pnpm --filter server dev`。

### 验证是否起来

1. 打开编辑器，应能看到作品列表（或点「创建初始作品」）。
2. 打开试玩端并带上某个 `versionId`（见下），应出现私信开场。
3. 发一条消息：密钥正确时应有阿柚回复，右侧「当轮上下文」可见模型名与本轮输入；未配置密钥时应看到明确错误提示（不会空白失败）。

---

## 分别试玩三个版本

演示主作品 id（步骤 3–6 闭环）：`a26cbd48-f6d3-45ca-8730-135ffee3e31f`  
**请用下列版本 id**；不要用误点应用产生的双客厅版 `faffa48a-4609-42f9-91eb-77ad98d1f55c`。

### 1. 初始版

- versionId：`4823ccda-6fa3-44c6-ae75-8160bc3ffd9b`
- 试玩：http://localhost:5174/?versionId=4823ccda-6fa3-44c6-ae75-8160bc3ffd9b
- 预期：仅私信，无「去客厅」；可与阿柚多轮对话；上下文面板可见世界书「未命中 / 无条目」。

### 2. 界面修改版（客厅 + 入口 + 按钮「放下夜宵」）

- versionId：`ad349403-09b4-4204-842a-f7775594ebf8`
- 试玩：http://localhost:5174/?versionId=ad349403-09b4-4204-842a-f7775594ebf8
- 预期：私信有「去客厅」；客厅为手机宽独立布局；底部按钮「放下夜宵」写入 `snackPlaced`；返回原私信后对话能体现夜宵结果。

### 3. 最终版（热区 + 世界书）

- versionId：`0bf9753d-0536-4aed-b028-a60daebb8cf0`（parent 为热区版 `b21d9745-…`）
- 试玩：http://localhost:5174/?versionId=0bf9753d-0536-4aed-b028-a60daebb8cf0
- 编辑器打开并定位：  
  http://localhost:5173/?workId=a26cbd48-f6d3-45ca-8730-135ffee3e31f&versionId=0bf9753d-0536-4aed-b028-a60daebb8cf0  
  可用「定位」跳到客厅页与世界书「阿柚的夜宵习惯」。
- 预期：
  - 客厅用**桌面热区**执行「放下夜宵」（与界面修改版同一 `actionId`）；
  - 世界书条件为关键词「冰箱」：本轮输入含「冰箱」→ 上下文显示「命中」并列条目；不含则「本轮未命中」；
  - 手机宽度布局不变。

中间热区版（可选对照）：`b21d9745-5594-4b8f-b098-831ec5da4e19`。

Docker 部署后把上面链接里的 `5173` / `5174` 换成 `.env` 中的 `EDITOR_PORT` / `PLAY_PORT`（默认 `8081` / `8082`）。

---

## Docker 部署

服务器安装 Docker 与 Docker Compose。拉取本仓库后，在仓库根目录：

```bash
cp .env.example .env   # 填好 DEEPSEEK_API_KEY，按需改 EDITOR_PORT / PLAY_PORT
./deploy.sh
```

脚本会构建镜像并启动三个容器（与 blog 一样：`docker compose up -d --build --wait`）。**对外只暴露编辑器与试玩端端口**；API 仅在容器网络内监听 `8787`，由两端 Nginx 把 `/api` 反代过去，**不要把后端端口映射到公网**。

| 入口 | 默认地址 |
|---|---|
| 编辑器 | http://localhost:8081 |
| 试玩端 | http://localhost:8082 |
| 最终版试玩 | http://localhost:8082/?versionId=0bf9753d-0536-4aed-b028-a60daebb8cf0 |
| 最终版编辑定位 | http://localhost:8081/?workId=a26cbd48-f6d3-45ca-8730-135ffee3e31f&versionId=0bf9753d-0536-4aed-b028-a60daebb8cf0 |

作品数据在仓库下的 `data/`（首次启动若为空，会从 `deploy/seed/` 写入演示作品与上述版本）。改代码、依赖或端口后，再执行一次 `./deploy.sh`。

### 在线地址

公网体验（请按**带 versionId 的链接**进入；直接打开试玩根地址也会默认进最终版，但评审对照三版时请用下列链接）：

- 编辑器：https://agentic.editor.lovexy.today/
- 最终版编辑定位：https://agentic.editor.lovexy.today/?workId=a26cbd48-f6d3-45ca-8730-135ffee3e31f&versionId=0bf9753d-0536-4aed-b028-a60daebb8cf0
- 初始版试玩：https://agentic.lovexy.today/?versionId=4823ccda-6fa3-44c6-ae75-8160bc3ffd9b
- 界面修改版试玩：https://agentic.lovexy.today/?versionId=ad349403-09b4-4204-842a-f7775594ebf8
- 最终版试玩：https://agentic.lovexy.today/?versionId=0bf9753d-0536-4aed-b028-a60daebb8cf0

本机 Docker 默认仍是 `http://localhost:8081` / `8082`。编辑器与试玩若拆成两个域名，请在 `.env` 设置 `VITE_PLAY_ORIGIN=https://agentic.lovexy.today` 后重新 `./deploy.sh`。演示期间请勿随意点「创建初始作品」或删除非演示作品（演示主作品已禁止删除）。

---

## 文档索引

| 文档 | 内容 |
|---|---|
| [`docs/`](./docs/) | 文档索引 |
| [`docs/architecture.md`](./docs/architecture.md) | 架构说明 + 流程图 |
| [`docs/play-log.md`](./docs/play-log.md) | 创作与试玩记录 |
| [`docs/evidence/`](./docs/evidence/) | 截图与对比 JSON |
