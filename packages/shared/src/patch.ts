import type { Action, Page, PageElement, WorkVersion, WorldBookEntry } from "./types";

export type PatchOp =
  | { op: "addPage"; page: Page }
  | { op: "addAction"; action: Action }
  | { op: "addElement"; pageId: string; element: PageElement }
  | {
      op: "replaceElement";
      pageId: string;
      elementId: string;
      element: PageElement;
    }
  | { op: "upsertWorldBook"; entry: WorldBookEntry }
  | { op: "setLabel"; label: string };

/** AI 助手提出的可校验补丁；必须基于某个 baseVersionId。 */
export type WorkPatch = {
  id: string;
  baseVersionId: string;
  summary: string;
  instruction: string;
  ops: PatchOp[];
};

export type PatchPreview = {
  patch: WorkPatch;
  addedPages: { id: string; kind: string; title: string }[];
  addedActions: { id: string; name: string }[];
  addedElements: {
    pageId: string;
    elementId: string;
    type: string;
    label: string;
    actionId?: string;
    targetPageId?: string;
  }[];
  notes: string[];
};

export type ApplyPatchSuccess = {
  ok: true;
  version: WorkVersion;
};

export type ApplyPatchFailure = {
  ok: false;
  errors: string[];
};

function elementActionId(el: PageElement): string | undefined {
  if (el.type === "button" || el.type === "hotspot") return el.actionId;
  return el.actionId;
}

function assertUniquePage(version: WorkVersion, page: Page, errors: string[]) {
  if (version.pages.some((p) => p.id === page.id)) {
    errors.push(`页面 id 已存在：${page.id}`);
  }
}

function assertUniqueAction(version: WorkVersion, action: Action, errors: string[]) {
  if (version.actions.some((a) => a.id === action.id)) {
    errors.push(`动作 id 已存在：${action.id}`);
  }
}

function findPage(version: WorkVersion, pageId: string) {
  return version.pages.find((p) => p.id === pageId);
}

/** 只做预览摘要，不写盘。 */
export function previewPatch(base: WorkVersion, patch: WorkPatch): PatchPreview {
  const addedPages: PatchPreview["addedPages"] = [];
  const addedActions: PatchPreview["addedActions"] = [];
  const addedElements: PatchPreview["addedElements"] = [];
  const notes: string[] = [];

  if (patch.baseVersionId !== base.id) {
    notes.push(
      `警告：补丁基准 ${patch.baseVersionId} 与预览版本 ${base.id} 不一致`,
    );
  }

  for (const op of patch.ops) {
    if (op.op === "addPage") {
      addedPages.push({ id: op.page.id, kind: op.page.kind, title: op.page.title });
    } else if (op.op === "addAction") {
      addedActions.push({
        id: op.action.id,
        name:
          ("name" in op.action && op.action.name) ||
          ("type" in op.action ? String(op.action.type) : op.action.id),
      });
    } else if (op.op === "addElement") {
      addedElements.push({
        pageId: op.pageId,
        elementId: op.element.id,
        type: op.element.type,
        label: op.element.label,
        actionId: elementActionId(op.element),
        targetPageId: op.element.type === "entrance" ? op.element.targetPageId : undefined,
      });
    } else if (op.op === "replaceElement") {
      const actionId = elementActionId(op.element);
      notes.push(
        `替换元素 ${op.elementId} → ${op.element.type}:${op.element.label}` +
          (actionId ? ` · actionId=${actionId}` : ""),
      );
    } else if (op.op === "upsertWorldBook") {
      notes.push(`世界书：${op.entry.title}`);
    } else if (op.op === "setLabel") {
      notes.push(`版本标签 → ${op.label}`);
    }
  }

  return { patch, addedPages, addedActions, addedElements, notes };
}

/**
 * 在内存中应用补丁，生成新的不可变快照内容（调用方再赋新 id / parent）。
 * 校验：引用的页面、动作必须存在。
 */
export function applyPatchToVersion(
  base: WorkVersion,
  patch: WorkPatch,
): ApplyPatchSuccess | ApplyPatchFailure {
  if (patch.baseVersionId !== base.id) {
    return {
      ok: false,
      errors: [
        `补丁基准版本不匹配：补丁基于 ${patch.baseVersionId}，当前版本是 ${base.id}`,
      ],
    };
  }

  const next: WorkVersion = structuredClone(base);
  const errors: string[] = [];

  for (const op of patch.ops) {
    if (op.op === "addPage") {
      assertUniquePage(next, op.page, errors);
      next.pages.push(structuredClone(op.page));
      continue;
    }

    if (op.op === "addAction") {
      assertUniqueAction(next, op.action, errors);
      next.actions.push(structuredClone(op.action));
      continue;
    }

    if (op.op === "addElement") {
      const page = findPage(next, op.pageId);
      if (!page) {
        errors.push(`引用了不存在的页面：${op.pageId}`);
        continue;
      }
      if (page.elements.some((el) => el.id === op.element.id)) {
        errors.push(`页面 ${op.pageId} 上元素 id 已存在：${op.element.id}`);
        continue;
      }
      const actionId = elementActionId(op.element);
      if (actionId && !next.actions.some((a) => a.id === actionId)) {
        errors.push(`引用了不存在的动作：${actionId}`);
        continue;
      }
      if (op.element.type === "entrance") {
        const targetPageId = op.element.targetPageId;
        if (!next.pages.some((p) => p.id === targetPageId)) {
          errors.push(`入口目标页面不存在：${targetPageId}`);
          continue;
        }
      }
      page.elements.push(structuredClone(op.element));
      continue;
    }

    if (op.op === "replaceElement") {
      const page = findPage(next, op.pageId);
      if (!page) {
        errors.push(`引用了不存在的页面：${op.pageId}`);
        continue;
      }
      const idx = page.elements.findIndex((el) => el.id === op.elementId);
      if (idx < 0) {
        errors.push(`页面 ${op.pageId} 上找不到元素：${op.elementId}`);
        continue;
      }
      const actionId = elementActionId(op.element);
      if (actionId && !next.actions.some((a) => a.id === actionId)) {
        errors.push(`引用了不存在的动作：${actionId}`);
        continue;
      }
      page.elements[idx] = structuredClone(op.element);
      continue;
    }

    if (op.op === "upsertWorldBook") {
      const idx = next.worldBook.findIndex((e) => e.id === op.entry.id);
      if (idx >= 0) next.worldBook[idx] = structuredClone(op.entry);
      else next.worldBook.push(structuredClone(op.entry));
      continue;
    }

    if (op.op === "setLabel") {
      next.label = op.label;
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, version: next };
}

/** 步骤 3 成功演示：客厅 + 私信入口 + 放下夜宵按钮。 */
export function buildRoomSnackPatch(
  base: WorkVersion,
  instruction: string,
): WorkPatch {
  const roomPageId = crypto.randomUUID();
  const actionId = crypto.randomUUID();
  const entranceId = crypto.randomUUID();
  const buttonId = crypto.randomUUID();
  const dmPage =
    base.pages.find((p) => p.id === base.opening.pageId) ??
    base.pages.find((p) => p.kind === "dm");
  if (!dmPage) {
    throw new Error("基准版本缺少私信页，无法生成客厅补丁");
  }

  return {
    id: crypto.randomUUID(),
    baseVersionId: base.id,
    summary: "新增客厅页、私信入口，以及「放下夜宵」动作（按钮）",
    instruction,
    ops: [
      {
        op: "addAction",
        action: {
          id: actionId,
          name: "放下夜宵",
          effects: [{ type: "setFlag", key: "snackPlaced", value: true }],
        },
      },
      {
        op: "addPage",
        page: {
          id: roomPageId,
          kind: "room",
          title: "合租客厅",
          layout: { width: "phone", scene: "living-room" },
          elements: [
            {
              id: buttonId,
              type: "button",
              label: "放下夜宵",
              actionId,
            },
          ],
        },
      },
      {
        op: "addElement",
        pageId: dmPage.id,
        element: {
          id: entranceId,
          type: "entrance",
          label: "去客厅",
          targetPageId: roomPageId,
        },
      },
      { op: "setLabel", label: "界面修改版" },
    ],
  };
}

/**
 * 步骤 6：在热区版基础上新增一条带条件的世界书，并打成最终版。
 * 不改页面/动作，只 upsert 世界书 + setLabel。
 */
export function buildFinalWorldBookPatch(
  base: WorkVersion,
  instruction: string,
): WorkPatch {
  const hasRoom = base.pages.some((p) => p.kind === "room");
  const hasEntrance = base.pages.some((p) =>
    p.elements.some((el) => el.type === "entrance"),
  );
  const hasHotspotSnack = base.pages.some((p) =>
    p.elements.some(
      (el) =>
        el.type === "hotspot" &&
        (el.label.includes("夜宵") || el.label === "放下夜宵"),
    ),
  );
  if (!hasRoom || !hasEntrance || !hasHotspotSnack) {
    throw new Error(
      "基准版本缺少客厅 / 入口 / 热区「放下夜宵」，不能打最终版世界书补丁",
    );
  }

  return {
    id: crypto.randomUUID(),
    baseVersionId: base.id,
    summary: "新增带条件的世界书条目，并标记为最终版",
    instruction,
    ops: [
      {
        op: "upsertWorldBook",
        entry: {
          id: crypto.randomUUID(),
          title: "阿柚的夜宵习惯",
          content:
            "阿柚下播后特别馋夜宵，尤其喜欢冰箱里的麻辣小食。如果玩家提到冰箱或夜宵，她会很兴奋地接话，还可能让玩家帮忙拿。",
          condition: {
            allOf: [{ kind: "keyword", value: "冰箱" }],
            description: "玩家本轮输入包含「冰箱」时命中",
          },
        },
      },
      { op: "setLabel", label: "最终版" },
    ],
  };
}

/**
 * 步骤 5：把「放下夜宵」按钮换成桌面热区。
 * 复用同一 actionId，不新增/改写动作效果。
 */
export function buildSnackButtonToHotspotPatch(
  base: WorkVersion,
  instruction: string,
): WorkPatch {
  const roomPage =
    base.pages.find((p) => p.kind === "room") ??
    base.pages.find((p) =>
      p.elements.some((el) => el.type === "button" && el.label.includes("夜宵")),
    );
  if (!roomPage) {
    throw new Error("基准版本缺少客厅页，无法把按钮改成热区");
  }

  const button = roomPage.elements.find(
    (el): el is Extract<PageElement, { type: "button" }> =>
      el.type === "button" && (el.label.includes("夜宵") || el.label === "放下夜宵"),
  );
  if (!button) {
    throw new Error("客厅页上找不到「放下夜宵」按钮");
  }

  const action = base.actions.find((a) => a.id === button.actionId);
  if (!action) {
    throw new Error(`找不到按钮复用的动作：${button.actionId}`);
  }

  return {
    id: crypto.randomUUID(),
    baseVersionId: base.id,
    summary: "将「放下夜宵」从按钮改为桌面热区（复用同一动作）",
    instruction,
    ops: [
      {
        op: "replaceElement",
        pageId: roomPage.id,
        elementId: button.id,
        element: {
          id: button.id,
          type: "hotspot",
          label: button.label,
          area: { x: 0.12, y: 0.28, w: 0.76, h: 0.48 },
          actionId: button.actionId,
        },
      },
      { op: "setLabel", label: "热区版" },
    ],
  };
}

/** 注定失败：按钮引用不存在的动作。 */
export function buildMissingActionPatch(
  base: WorkVersion,
  instruction: string,
): WorkPatch {
  const dmPage =
    base.pages.find((p) => p.id === base.opening.pageId) ??
    base.pages.find((p) => p.kind === "dm");
  if (!dmPage) {
    throw new Error("基准版本缺少私信页，无法生成失败补丁");
  }

  return {
    id: crypto.randomUUID(),
    baseVersionId: base.id,
    summary: "失败演示：引用不存在的动作 action_does_not_exist",
    instruction,
    ops: [
      {
        op: "addElement",
        pageId: dmPage.id,
        element: {
          id: crypto.randomUUID(),
          type: "button",
          label: "幽灵按钮",
          actionId: "action_does_not_exist",
        },
      },
    ],
  };
}
