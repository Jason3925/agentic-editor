import type { PlaySession, TurnContext, WorkVersion } from "@agentic-editor/shared";
import {
  chatCompletion,
  DEEPSEEK_CHAT_MODEL,
  type DeepSeekChatMessage,
} from "./deepseek";
import { matchWorldBook, worldBookEntryTitle } from "./worldbook";

const HISTORY_LIMIT = 12;

function buildSystemPrompt(
  version: WorkVersion,
  session: PlaySession,
  worldBookBlock: string,
): string {
  const flagLines = Object.entries(session.flags)
    .map(([k, v]) => `- ${k}: ${JSON.stringify(v)}`)
    .join("\n");

  const snackHint =
    session.flags.snackPlaced === true
      ? "重要：玩家已经在客厅把夜宵放下了。你知道这件事，回复里要自然体现出来（例如道谢、要去客厅吃、提到夜宵），不要装作不知道。"
      : "";

  return [
    `你正在扮演「${version.character.name}」（${version.character.role}）。`,
    version.character.persona,
    "用中文、像微信私信一样简短自然地回复。不要输出旁白、舞台提示或思考过程。",
    worldBookBlock,
    flagLines
      ? `当前会话状态：\n${flagLines}`
      : "当前会话状态：暂无特殊标记。",
    snackHint,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function buildTurnRequest(
  version: WorkVersion,
  session: PlaySession,
  userInput: string,
): { requestMessages: DeepSeekChatMessage[]; turnContext: TurnContext } {
  const world = matchWorldBook(version, session, userInput);
  const worldBookBlock =
    world.matched.length > 0
      ? [
          "本轮命中的世界书：",
          ...world.matched.map(
            (e) => `### ${worldBookEntryTitle(e)}\n${e.content}`,
          ),
        ].join("\n")
      : world.totalEntries > 0
        ? "本轮世界书：本轮未命中。"
        : "本轮世界书：未命中 / 无条目。";

  const system = buildSystemPrompt(version, session, worldBookBlock);

  const recentHistory = session.messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(-HISTORY_LIMIT);

  const requestMessages: DeepSeekChatMessage[] = [
    { role: "system", content: system },
    ...recentHistory.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: userInput },
  ];

  const turnContext: TurnContext = {
    model: DEEPSEEK_CHAT_MODEL,
    versionId: session.versionId,
    sessionId: session.id,
    character: {
      name: version.character.name,
      role: version.character.role,
      persona: version.character.persona,
    },
    userInput,
    recentHistory,
    worldBook: {
      status: world.status,
      matched: world.matched.map((e) => ({
        id: e.id,
        title: worldBookEntryTitle(e),
        content: e.content,
      })),
      totalEntries: world.totalEntries,
    },
    flags: { ...session.flags },
    requestMessages,
  };

  return { requestMessages, turnContext };
}

export async function runPlayerTurn(
  version: WorkVersion,
  session: PlaySession,
  userInput: string,
) {
  const { requestMessages, turnContext } = buildTurnRequest(
    version,
    session,
    userInput,
  );
  const { content, model } = await chatCompletion(requestMessages);
  return {
    reply: content,
    model,
    turnContext: { ...turnContext, model },
  };
}

/** 根据会话里最近一次用户输入，重建当时送入模型的上下文（不重新调模型）。 */
export function reconstructLastTurnContext(
  version: WorkVersion,
  session: PlaySession,
): TurnContext | null {
  let userIdx = -1;
  for (let i = session.messages.length - 1; i >= 0; i -= 1) {
    if (session.messages[i]?.role === "user") {
      userIdx = i;
      break;
    }
  }
  if (userIdx < 0) return null;

  const prior: PlaySession = {
    ...session,
    messages: session.messages.slice(0, userIdx),
  };
  const userInput = session.messages[userIdx]?.content ?? "";
  if (!userInput) return null;
  return buildTurnRequest(version, prior, userInput).turnContext;
}
