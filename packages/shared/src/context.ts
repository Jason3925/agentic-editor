/** 当轮实际送入模型的上下文，供试玩界面展示。 */
export type TurnContext = {
  model: string;
  versionId: string;
  sessionId: string;
  character: {
    name: string;
    role: string;
    persona: string;
  };
  userInput: string;
  recentHistory: { role: "user" | "assistant" | "system"; content: string }[];
  worldBook: {
    /**
     * 步骤 2 起必须可见。
     * - 命中：本轮有条目进入模型
     * - 本轮未命中：有条目但条件未满足
     * - 未命中 / 无条目：版本尚无世界书
     */
    status: "命中" | "本轮未命中" | "未命中 / 无条目";
    matched: { id: string; title: string; content: string }[];
    totalEntries: number;
  };
  flags: Record<string, unknown>;
  /** 实际请求体中的 messages。 */
  requestMessages: { role: "system" | "user" | "assistant"; content: string }[];
};
