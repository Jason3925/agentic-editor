import { THEME } from "./theme";

export type Theme = typeof THEME;

export type Work = {
  id: string;
  title: string;
  theme: Theme;
  draftVersionId: string;
  playableVersionIds: string[];
};

export type Character = {
  id: string;
  name: string;
  role: string;
  persona: string;
  greeting?: string;
};

export type Opening = {
  pageId: string;
  firstMessage: string;
};

export type PageElement =
  | { id: string; type: "button"; label: string; actionId: string }
  | {
      id: string;
      type: "hotspot";
      label: string;
      area: { x: number; y: number; w: number; h: number };
      actionId: string;
    }
  | { id: string; type: "entrance"; label: string; targetPageId: string; actionId?: string };

export type Page = {
  id: string;
  /** scene 为扩展场景页，试玩端按独立布局处理（与 room 类似）。 */
  kind: "dm" | "room" | "scene";
  title: string;
  layout: Record<string, unknown>;
  elements: PageElement[];
};

/** 标准动作：通过 effects 写会话状态。 */
export type FlagAction = {
  id: string;
  name: string;
  effects: { type: "setFlag" | "setState"; key: string; value: unknown }[];
};

/** 扩展动作：点击后往会话追加一条助手消息（部分 AI 补丁会生成这种结构）。 */
export type MessageAction = {
  id: string;
  name?: string;
  type: "message";
  payload: { text: string };
};

export type Action = FlagAction | MessageAction;

export type WorldBookEntry = {
  id: string;
  title?: string;
  content: string;
  /** 标准条件：全部满足才命中。 */
  condition?: {
    allOf?: { kind: "keyword" | "flag" | "page"; value: string }[];
    description?: string;
  };
  /** 扩展条件：任一关键词出现在本轮输入即命中。 */
  keys?: string[];
};

/** 不可变快照：应用补丁后只新增，不改写已有可玩版本。 */
export type WorkVersion = {
  id: string;
  workId: string;
  parentVersionId: string | null;
  label: string;
  character: Character;
  opening: Opening;
  pages: Page[];
  actions: Action[];
  worldBook: WorldBookEntry[];
};

/** 与作品定义分开存储；开局钉死 versionId。 */
export type PlaySession = {
  id: string;
  workId: string;
  versionId: string;
  currentPageId: string;
  flags: Record<string, unknown>;
  messages: { id: string; role: "user" | "assistant" | "system"; content: string }[];
};

export type WorkSummary = Pick<Work, "id" | "title" | "theme" | "draftVersionId" | "playableVersionIds">;

export type VersionSummary = Pick<
  WorkVersion,
  "id" | "workId" | "parentVersionId" | "label"
>;
