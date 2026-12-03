import type { Action, PlaySession, WorkVersion } from "@agentic-editor/shared";

export function findAction(version: WorkVersion, actionId: string): Action | null {
  return version.actions.find((a) => a.id === actionId) ?? null;
}

export function actionDisplayName(action: Action): string {
  if ("name" in action && action.name) return action.name;
  if ("type" in action && action.type === "message") return "消息动作";
  return action.id;
}

/** 执行动作效果，只改会话状态（或追加消息），不改作品定义。 */
export function applyActionEffects(
  session: PlaySession,
  action: Action,
): PlaySession {
  if ("type" in action && action.type === "message") {
    const text = action.payload?.text?.trim();
    if (!text) return session;
    return {
      ...session,
      messages: [
        ...session.messages,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: text,
        },
      ],
      flags: {
        ...session.flags,
        [`acted:${action.id}`]: true,
      },
    };
  }

  const effects = "effects" in action && Array.isArray(action.effects) ? action.effects : [];
  const flags = { ...session.flags };
  for (const effect of effects) {
    if (effect.type === "setFlag" || effect.type === "setState") {
      flags[effect.key] = effect.value;
    }
  }
  return { ...session, flags };
}
