import {
  buildFinalWorldBookPatch,
  buildMissingActionPatch,
  buildRoomSnackPatch,
  buildSnackButtonToHotspotPatch,
  type WorkPatch,
  type WorkVersion,
} from "@agentic-editor/shared";
import { chatCompletion, DeepSeekError } from "./deepseek";

const ROOM_HINT = /客厅|入口/;
const HOTSPOT_HINT = /热区|按钮.*(改|移|换).*热区|从按钮/;
const WORLD_HINT = /世界书|最终版/;
const FAIL_HINT = /不存在的动作|action_does_not_exist|注定失败|失败演示/;

/**
 * 根据作者指令提出结构化补丁。
 * 对步骤 3/5/6 演示指令走确定性生成（仍由服务端助手提出，不自动应用）；
 * 其他指令走 DeepSeek JSON。
 */
export async function proposePatch(
  base: WorkVersion,
  instruction: string,
): Promise<
  {
    patch: WorkPatch;
    source:
      | "preset-success"
      | "preset-hotspot"
      | "preset-worldbook"
      | "preset-fail"
      | "ai";
  }
> {
  const text = instruction.trim();
  if (!text) throw new DeepSeekError("指令不能为空");

  if (FAIL_HINT.test(text)) {
    return {
      patch: buildMissingActionPatch(base, text),
      source: "preset-fail",
    };
  }

  // 世界书/最终版优先于热区：指令里常会复述「热区版放下夜宵」。
  if (WORLD_HINT.test(text)) {
    return {
      patch: buildFinalWorldBookPatch(base, text),
      source: "preset-worldbook",
    };
  }

  if (HOTSPOT_HINT.test(text) && text.includes("放下夜宵")) {
    return {
      patch: buildSnackButtonToHotspotPatch(base, text),
      source: "preset-hotspot",
    };
  }

  if (ROOM_HINT.test(text) && text.includes("放下夜宵")) {
    return {
      patch: buildRoomSnackPatch(base, text),
      source: "preset-success",
    };
  }

  const patch = await proposePatchWithAi(base, text);
  return { patch, source: "ai" };
}

async function proposePatchWithAi(
  base: WorkVersion,
  instruction: string,
): Promise<WorkPatch> {
  const { content } = await chatCompletion(
    [
      {
        role: "system",
        content: [
          "你是作品编辑器的 AI 助手。根据当前版本 JSON 与作者指令，输出一个可校验的补丁 JSON。",
          "只输出 JSON，不要 markdown。字段：summary(string), ops(array)。",
          "ops 允许：addPage, addAction, addElement, replaceElement, upsertWorldBook, setLabel。",
          "不要改写已有可玩版本本身；补丁将基于 baseVersionId 生成新版本。",
          "元素若是 button/hotspot 必须带 actionId；入口用 type=entrance 与 targetPageId。",
          "新增 id 请用 UUID 字符串。",
        ].join("\n"),
      },
      {
        role: "user",
        content: JSON.stringify(
          {
            instruction,
            baseVersionId: base.id,
            version: base,
          },
          null,
          2,
        ),
      },
    ],
    { temperature: 0.2 },
  );

  const jsonText = extractJson(content);
  let parsed: { summary?: string; ops?: WorkPatch["ops"] };
  try {
    parsed = JSON.parse(jsonText) as { summary?: string; ops?: WorkPatch["ops"] };
  } catch {
    throw new DeepSeekError("AI 返回的补丁不是合法 JSON");
  }
  if (!Array.isArray(parsed.ops) || parsed.ops.length === 0) {
    throw new DeepSeekError("AI 补丁缺少 ops");
  }

  return {
    id: crypto.randomUUID(),
    baseVersionId: base.id,
    summary: parsed.summary?.trim() || "AI 提出的补丁",
    instruction,
    ops: parsed.ops,
  };
}

function extractJson(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return trimmed;
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fence?.[1]) return fence[1].trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}
