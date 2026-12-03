import { Hono } from "hono";
import type { PlaySession } from "@agentic-editor/shared";
import { actionDisplayName, applyActionEffects, findAction } from "../actions";
import { DeepSeekError } from "../deepseek";
import { reconstructLastTurnContext, runPlayerTurn } from "../dialogue";
import { getSession, getVersion, getWork, saveSession } from "../store";

export const sessionsRoute = new Hono();

function newId() {
  return crypto.randomUUID();
}

/** 开一局：钉死 versionId，写入开场私信，会话与作品分存。 */
sessionsRoute.post("/", async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    versionId?: string;
  } | null;
  const versionId = body?.versionId?.trim();
  if (!versionId) return c.json({ error: "缺少 versionId" }, 400);

  const version = getVersion(versionId);
  if (!version) return c.json({ error: "版本不存在" }, 404);
  const work = getWork(version.workId);
  if (!work) return c.json({ error: "作品不存在" }, 404);
  if (!work.playableVersionIds.includes(versionId)) {
    return c.json({ error: "该版本未列入可玩列表" }, 400);
  }

  const openingPage =
    version.pages.find((p) => p.id === version.opening.pageId) ?? version.pages[0];
  if (!openingPage || openingPage.kind !== "dm") {
    return c.json({ error: "初始版需要 kind=dm 的开场私信页" }, 400);
  }

  const session: PlaySession = {
    id: newId(),
    workId: work.id,
    versionId: version.id,
    currentPageId: openingPage.id,
    flags: {},
    messages: [
      {
        id: newId(),
        role: "assistant",
        content: version.opening.firstMessage,
      },
    ],
  };
  saveSession(session);

  return c.json({ work, version, session, turnContext: null }, 201);
});

sessionsRoute.get("/:sessionId", (c) => {
  const session = getSession(c.req.param("sessionId"));
  if (!session) return c.json({ error: "会话不存在" }, 404);
  const version = getVersion(session.versionId);
  const work = getWork(session.workId);
  if (!version || !work) return c.json({ error: "会话关联的作品/版本缺失" }, 404);
  const turnContext = reconstructLastTurnContext(version, session);
  return c.json({ work, version, session, turnContext });
});

sessionsRoute.post("/:sessionId/messages", async (c) => {
  const session = getSession(c.req.param("sessionId"));
  if (!session) return c.json({ error: "会话不存在" }, 404);

  const version = getVersion(session.versionId);
  if (!version) return c.json({ error: "会话钉死的版本不存在" }, 404);

  const body = (await c.req.json().catch(() => null)) as {
    content?: string;
  } | null;
  const content = body?.content?.trim();
  if (!content) return c.json({ error: "消息不能为空" }, 400);

  try {
    const { reply, turnContext } = await runPlayerTurn(version, session, content);

    const userMsg = { id: newId(), role: "user" as const, content };
    const assistantMsg = { id: newId(), role: "assistant" as const, content: reply };
    const next: PlaySession = {
      ...session,
      messages: [...session.messages, userMsg, assistantMsg],
    };
    saveSession(next);

    return c.json({
      session: next,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      turnContext,
    });
  } catch (err) {
    if (err instanceof DeepSeekError) {
      return c.json({ error: err.message }, 400);
    }
    throw err;
  }
});

/** 同一会话内切换页面（入口 / 返回私信），不新开一局。 */
sessionsRoute.post("/:sessionId/navigate", async (c) => {
  const session = getSession(c.req.param("sessionId"));
  if (!session) return c.json({ error: "会话不存在" }, 404);
  const version = getVersion(session.versionId);
  if (!version) return c.json({ error: "会话钉死的版本不存在" }, 404);
  const work = getWork(session.workId);
  if (!work) return c.json({ error: "作品不存在" }, 404);

  const body = (await c.req.json().catch(() => null)) as {
    pageId?: string;
    entranceElementId?: string;
  } | null;

  let targetPageId = body?.pageId?.trim() || "";

  if (body?.entranceElementId) {
    const currentPage = version.pages.find((p) => p.id === session.currentPageId);
    const entrance = currentPage?.elements.find(
      (el) => el.id === body.entranceElementId && el.type === "entrance",
    );
    if (!entrance || entrance.type !== "entrance") {
      return c.json({ error: "当前页没有该入口元素" }, 400);
    }
    targetPageId = entrance.targetPageId;
  }

  if (!targetPageId) return c.json({ error: "缺少 pageId 或 entranceElementId" }, 400);
  const page = version.pages.find((p) => p.id === targetPageId);
  if (!page) return c.json({ error: `页面不存在：${targetPageId}` }, 404);

  const next: PlaySession = { ...session, currentPageId: page.id };
  saveSession(next);
  return c.json({ work, version, session: next });
});

/** 执行页面元素绑定的动作；效果写入会话 flags。 */
sessionsRoute.post("/:sessionId/actions", async (c) => {
  const session = getSession(c.req.param("sessionId"));
  if (!session) return c.json({ error: "会话不存在" }, 404);
  const version = getVersion(session.versionId);
  if (!version) return c.json({ error: "会话钉死的版本不存在" }, 404);
  const work = getWork(session.workId);
  if (!work) return c.json({ error: "作品不存在" }, 404);

  const body = (await c.req.json().catch(() => null)) as {
    actionId?: string;
    elementId?: string;
  } | null;

  let actionId = body?.actionId?.trim() || "";

  if (body?.elementId) {
    const currentPage = version.pages.find((p) => p.id === session.currentPageId);
    const el = currentPage?.elements.find((item) => item.id === body.elementId);
    if (!el) return c.json({ error: "当前页没有该元素" }, 400);
    if (el.type !== "button" && el.type !== "hotspot") {
      return c.json({ error: "该元素不能触发动作" }, 400);
    }
    actionId = el.actionId;
  }

  if (!actionId) return c.json({ error: "缺少 actionId 或 elementId" }, 400);
  const action = findAction(version, actionId);
  if (!action) return c.json({ error: `动作不存在：${actionId}` }, 404);

  const next = applyActionEffects(session, action);
  saveSession(next);

  return c.json({
    work,
    version,
    session: next,
    action: { id: action.id, name: actionDisplayName(action) },
  });
});
