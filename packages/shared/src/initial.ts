import { THEME } from "./theme";
import type { Work, WorkVersion } from "./types";

function id(): string {
  return crypto.randomUUID();
}

/** 创建《我的合租室友是主播》初始稿：角色 + 开场 + 私信页，标签「初始版」。 */
export function createInitialWork(): { work: Work; version: WorkVersion } {
  const workId = id();
  const versionId = id();
  const pageId = id();
  const characterId = id();

  const version: WorkVersion = {
    id: versionId,
    workId,
    parentVersionId: null,
    label: "初始版",
    character: {
      id: characterId,
      name: "阿柚",
      role: "主播室友",
      persona:
        "你是玩家的合租室友阿柚，兼职游戏/生活向主播。性格活泼、嘴上不饶人但其实很照顾人。下播后常在客厅或私信里找玩家聊天。回复简洁自然，像微信私信，不要写成旁白或剧本。",
      greeting: "我刚下播～有点饿了，你在干嘛？",
    },
    opening: {
      pageId,
      firstMessage: "我刚下播～有点饿了，你在干嘛？",
    },
    pages: [
      {
        id: pageId,
        kind: "dm",
        title: "与阿柚的私信",
        layout: { width: "phone" },
        elements: [],
      },
    ],
    actions: [],
    worldBook: [],
  };

  const work: Work = {
    id: workId,
    title: THEME,
    theme: THEME,
    draftVersionId: versionId,
    playableVersionIds: [versionId],
  };

  return { work, version };
}
