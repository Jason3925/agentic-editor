import type { PlaySession, WorldBookEntry, WorkVersion } from "@agentic-editor/shared";

export type WorldBookMatchResult = {
  status: "命中" | "本轮未命中" | "未命中 / 无条目";
  matched: WorldBookEntry[];
  totalEntries: number;
};

export function worldBookEntryTitle(entry: WorldBookEntry): string {
  if (entry.title?.trim()) return entry.title.trim();
  if (entry.keys && entry.keys.length > 0) return entry.keys[0]!;
  return entry.id;
}

function conditionHolds(
  entry: WorldBookEntry,
  input: string,
  session: PlaySession,
): boolean {
  // 扩展格式：keys 任一命中即可（常见 lorebook 行为）。
  if (Array.isArray(entry.keys) && entry.keys.length > 0) {
    return entry.keys.some((key) => key && input.includes(key));
  }

  const condition = entry.condition;
  if (!condition) return true;

  const allOf = condition.allOf;
  if (!allOf || allOf.length === 0) return true;

  return allOf.every((rule) => {
    if (rule.kind === "keyword") {
      return input.includes(rule.value);
    }
    if (rule.kind === "flag") {
      return Boolean(session.flags[rule.value]);
    }
    if (rule.kind === "page") {
      return session.currentPageId === rule.value;
    }
    return false;
  });
}

/** 按条件筛选世界书；条目为空时也返回明确的未命中状态。 */
export function matchWorldBook(
  version: WorkVersion,
  session: PlaySession,
  userInput: string,
): WorldBookMatchResult {
  const totalEntries = version.worldBook.length;
  if (totalEntries === 0) {
    return { status: "未命中 / 无条目", matched: [], totalEntries: 0 };
  }

  const matched = version.worldBook.filter((entry) =>
    conditionHolds(entry, userInput, session),
  );

  return {
    status: matched.length > 0 ? "命中" : "本轮未命中",
    matched,
    totalEntries,
  };
}
