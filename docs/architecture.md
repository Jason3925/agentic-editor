# 架构说明

说明核心数据模型与包边界、一次 AI 修改如何进入试玩，以及两个关键设计取舍与扩展点。篇幅控制在 1～2 页量级。

## 1. 包边界与职责

| 包 | 职责 | 不做什么 |
|---|---|---|
| `shared` | Work / WorkVersion / Patch / PlaySession 等契约与校验形状 | 不碰 IO、不调模型 |
| `editor` | 作品列表、版本对比、AI 助手（提出 / 预览 / 应用或拒绝补丁）、定位到页或世界书条目 | 不直接改已发布版本内容；不持有 API Key |
| `play` | 按 `versionId` 开局；私信 / 客厅渲染；动作触发；展示当轮上下文 | 不编辑作品；不自行筛世界书（只展示服务端结果） |
| `server` | 不可变版本存储、会话与 flags、世界书命中、DeepSeek 调用、补丁校验与落盘 | 不写死某一页 UI；密钥只读环境变量 |

创作者与玩家走同一套版本快照：编辑器应用补丁 → 新 `WorkVersion` → 试玩端用该 `versionId` 读取。

## 2. 核心数据模型（边界）

- **Work**：作品壳，持有 `draftVersionId` 与 `playableVersionIds`；不含页面细节。
- **WorkVersion**：不可变快照（角色、开场、`pages`、`actions`、`worldBook`）。应用补丁只新增版本，不改写旧可玩版本。
- **Action**：可复用行为；效果为 `effects: [{ type: "setFlag", key, value }]`（写会话 flags，如 `snackPlaced`）。`button` / `hotspot` 通过 **`actionId`** 引用 Action，不把逻辑写进文案。
- **Page / Element**：页面 `kind` 为 `dm` 或 `room`。翻页不靠 Action：元素类型 **`entrance`** 带 **`targetPageId`**，试玩端走导航接口切页。
- **WorldBookEntry**：条件（如关键词）+ 内容；**仅本轮**由服务端根据玩家输入筛选，命中结果写入当轮上下文供核对。
- **PlaySession**：绑定某个 `versionId` + 可变 `flags` 与对话历史；换版本 = 新会话，旧版本仍可独立开玩。

```mermaid
flowchart LR
  subgraph editor["editor"]
    A[创作者指令] --> B[AI 提出 Patch]
    B --> C{校验 / 预览}
    C -->|拒绝| D[保留原版本]
    C -->|应用| E[写入新 WorkVersion]
  end

  subgraph server["server"]
    E --> F[(版本存储)]
    S1[POST /api/sessions] --> H[按 versionId 取快照]
    S2[POST /api/sessions/:id/messages] --> I[世界书筛选]
    I --> J[拼装 messages]
    J --> K[DeepSeek]
    K --> L[回复 + 当轮上下文]
    S3[POST .../navigate] --> N1[按 entrance.targetPageId 切页]
    S4[POST .../actions] --> N2[执行 Action.setFlag]
  end

  subgraph play["play"]
    M[打开 ?versionId=…] --> S1
    S1 --> O[私信 / 客厅 UI]
    O -->|发私信| S2
    L --> O
    O -->|点 entrance| S3
    O -->|点 button/hotspot| S4
  end

  F --> H
  H --> S2
```

## 3. 一次 AI 修改如何进入试玩

以「客厅 + 放下夜宵」为例的时序：

```mermaid
sequenceDiagram
  participant Creator as 创作者
  participant Editor as editor
  participant API as server
  participant Store as 版本存储
  participant Player as 试玩端
  participant LLM as DeepSeek

  Creator->>Editor: 描述目标（加客厅 / 热区 / 世界书）
  Editor->>API: POST /api/patches/propose
  API->>LLM: 生成结构化补丁
  API-->>Editor: Patch 预览（增删改页、动作、世界书）
  Creator->>Editor: 确认应用 / 或拒绝
  Editor->>API: POST /api/patches/apply
  API->>API: 校验 actionId、entrance.targetPageId 等
  API->>Store: 追加不可变 WorkVersion
  API-->>Editor: 新 versionId

  Player->>API: POST /api/sessions（body: versionId）
  Player->>API: POST /api/sessions/:id/navigate（entrance → targetPageId）
  Player->>API: POST /api/sessions/:id/actions（actionId → setFlag）
  Player->>API: POST /api/sessions/:id/messages
  API->>Store: 读该版本快照
  API->>API: 更新 flags / 筛世界书
  API->>LLM: 本轮 messages（含命中条目或「未命中」）
  LLM-->>API: 角色回复
  API-->>Player: 文本 + 当轮上下文面板
```

要点：补丁在应用前可拒绝；应用后旧 `versionId` 仍指向旧快照，试玩链接不漂移。

## 4. 两个关键设计取舍

### 4.1 不可变版本 + 可校验补丁

- **取舍**：不原地改「当前稿」，而是「提出补丁 → 校验 → 新版本」。代价是版本列表变长；收益是可回放、可对比、可并行试玩初始版 / 界面修改版 / 最终版，且误操作（如误点应用）不会毁掉已演示过的 id。
- **校验**：服务端检查 `button`/`hotspot` 的 `actionId` 是否存在、`entrance.targetPageId` 是否指向真实页面等；失败时明确报错并可拒绝，而不是生成半残版本（见 [`play-log.md`](./play-log.md) 中的失败恢复记录）。

### 4.2 页面元素通过 `actionId` 指向动作；翻页用 `entrance.targetPageId`

- **取舍**：按钮与热区不各自内嵌一套「放下夜宵」逻辑，而是共享同一 `Action`（`effects: [{ type: "setFlag", key: "snackPlaced", value: true }]`）。把按钮换成热区时，**动作 id 不变**，只换元素类型与命中区域——试玩语义与私信闭环保持一致。进客厅则靠 `entrance` 的 `targetPageId`，与 Action 解耦。
- **扩展点（未来再新增一个场景）**：若要加「阳台」页，按现有模型即可，主要是加数据、不必新开接口：① 新增一个 `Page`，`kind` 写成 **`room`**（复用现有客厅渲染）；② 在私信（或已有客厅）上加 `entrance`，`targetPageId` 指向阳台页；③ 阳台若需要可操作结果，再**复用**已有 Action，或**新增**一条带 `setFlag` 的 Action，用 `button`/`hotspot` 的 `actionId` 引用；④ 如需设定，追加 `WorldBookEntry`。切页与动作仍走现有的 `POST /api/sessions/:id/navigate` 与 `POST /api/sessions/:id/actions`。不必发明单独的「导航 Action」——翻页已有 entrance，状态写入仍走 `setFlag`。

## 5. 相关文档

- 安装、启动、三版本试玩与 Docker 部署：[`README.md`](../README.md)
- 创作与试玩记录（含截图）：[`play-log.md`](./play-log.md)
- 证据目录：[`evidence/`](./evidence/)
