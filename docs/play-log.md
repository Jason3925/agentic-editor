# 创作与试玩记录

主作品：`a26cbd48-f6d3-45ca-8730-135ffee3e31f`（《我的合租室友是主播》）。  
**最终可玩版本**：`0bf9753d-0536-4aed-b028-a60daebb8cf0`（勿用双客厅版 `faffa48a-4609-42f9-91eb-77ad98d1f55c`）。

证据截图与 JSON 均在 [`evidence/`](./evidence/)。

---

## 1. 版本谱系（两项修改）

| 标签 | versionId | 相对父版改动 |
|---|---|---|
| 初始版 | `4823ccda-6fa3-44c6-ae75-8160bc3ffd9b` | 角色阿柚 + 私信开场，无客厅 |
| 界面修改版 | `ad349403-09b4-4204-842a-f7775594ebf8` | **修改一**：加客厅页、私信「去客厅」、按钮「放下夜宵」→ `snackPlaced` |
| 热区版 | `b21d9745-5594-4b8f-b098-831ec5da4e19` | 客厅按钮改为桌面热区（同一 `actionId`） |
| **最终版** | `0bf9753d-0536-4aed-b028-a60daebb8cf0` | **修改二**：世界书「阿柚的夜宵习惯」，关键词「冰箱」 |

---

## 2. 修改一：界面（客厅 + 夜宵闭环）

创作者在编辑器对初始版提出补丁并应用，得到界面修改版。

- 私信增加「去客厅」导航；客厅为独立手机宽页面。
- 「放下夜宵」写入 session flag `snackPlaced`；返回私信后多轮对话能吃到该结果。

试玩摘录：

![初始版无客厅](./evidence/step4-initial-no-room.png)

![客厅放下夜宵](./evidence/step4-room-snack.png)

![返回私信夜宵闭环](./evidence/step4-snack-loop.png)

版本对比摘要：[`step5-version-compare.json`](./evidence/step5-version-compare.json)（含后续热区相对界面版的元素差异）。

---

## 3. 按钮改热区（步骤 5）

在界面修改版之上再提补丁：去掉底部按钮，在客厅桌面区域放 **hotspot**，仍绑定原「放下夜宵」动作。

- 热区版试玩：热区可点，flag 与私信闭环与按钮版一致。
- 旧界面修改版仍可玩（按钮仍在）；初始版仍无客厅。

![热区已放置](./evidence/step5-room-hotspot-placed.png)

![热区版私信闭环](./evidence/step5-hotspot-dm-loop.png)

![旧 UI 按钮版仍可玩](./evidence/step5-old-ui-button-still.png)

![初始版仍可玩](./evidence/step5-initial-still-playable.png)

---

## 4. 修改二：世界书（步骤 6）

在热区版之上应用世界书补丁 → **最终版** `0bf9753d-…`。

- 条目「阿柚的夜宵习惯」；条件关键词「冰箱」。
- 编辑器可定位到客厅页与该世界书条目。

![编辑器定位客厅](./evidence/step6-editor-locate-room.png)

![编辑器定位世界书](./evidence/step6-editor-locate-worldbook.png)

最终版元数据：[`step6-final-version.json`](./evidence/step6-final-version.json)。

---

## 5. 一次失败与恢复（步骤 3）

演示「可校验补丁」而非静默坏数据：

1. 提出补丁后**拒绝**：版本列表不变，草稿停留在安全状态。  
   ![拒绝补丁](./evidence/step3-reject-patch.png)
2. 故意制造非法补丁 / 应用失败：服务端返回明确错误，**不**写入半残可玩版本。  
   ![应用失败提示](./evidence/step3-fail-apply.png)
3. 恢复后重新提出合法补丁并应用；初始版 `4823ccda-…` 始终可开玩。  
   ![失败后初始版仍可玩](./evidence/step3-initial-still-playable.png)

另：误点应用曾生成双客厅版 `faffa48a-…`，**不作为演示与提交版本**；正式链路停在最终版 `0bf9753d-…`。

---

## 6. 实际试玩（最终版）

打开：`http://localhost:5174/?versionId=0bf9753d-0536-4aed-b028-a60daebb8cf0`

1. 私信开场 →「去客厅」→ 见桌面热区（非按钮条）。  
   ![最终版客厅热区](./evidence/step6-final-room-hotspot.png)
2. 点热区放下夜宵 → 回私信，对话体现夜宵结果。
3. 输入含「冰箱」：当轮上下文显示世界书 **命中**，并列条目。  
   ![命中](./evidence/step6-hit-context.png)  
   对应 turn：[`step6-hit-turn.json`](./evidence/step6-hit-turn.json)
4. 输入不含「冰箱」：上下文为 **本轮未命中**。  
   ![未命中](./evidence/step6-miss-context.png)  
   对应 turn：[`step6-miss-turn.json`](./evidence/step6-miss-turn.json)
5. 对照：初始版 / 界面修改版链接仍可独立试玩（见根目录 README）。

密钥与模型仅出现在本机 `.env` 与当轮上下文的模型名展示中；本记录不收录任何 API Key。
