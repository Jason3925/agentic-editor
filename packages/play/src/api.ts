import type { PlaySession, TurnContext, Work, WorkVersion } from "@agentic-editor/shared";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const text = await res.text();
  let data: (T & { error?: string }) | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as T & { error?: string };
    } catch {
      throw new Error(`接口返回非 JSON（HTTP ${res.status}）`);
    }
  }
  if (!res.ok) {
    throw new Error(data?.error || `请求失败 (${res.status})`);
  }
  if (!data) throw new Error(`接口返回空响应 (${res.status})`);
  return data;
}

export function startSession(versionId: string) {
  return request<{
    work: Work;
    version: WorkVersion;
    session: PlaySession;
  }>("/api/sessions", {
    method: "POST",
    body: JSON.stringify({ versionId }),
  });
}

export function getSession(sessionId: string) {
  return request<{
    work: Work;
    version: WorkVersion;
    session: PlaySession;
    turnContext: TurnContext | null;
  }>(`/api/sessions/${encodeURIComponent(sessionId)}`);
}

export function sendMessage(sessionId: string, content: string) {
  return request<{
    session: PlaySession;
    userMessage: PlaySession["messages"][number];
    assistantMessage: PlaySession["messages"][number];
    turnContext: TurnContext;
  }>(`/api/sessions/${encodeURIComponent(sessionId)}/messages`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
}

export function navigateSession(
  sessionId: string,
  body: { pageId?: string; entranceElementId?: string },
) {
  return request<{
    work: Work;
    version: WorkVersion;
    session: PlaySession;
  }>(`/api/sessions/${encodeURIComponent(sessionId)}/navigate`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function runSessionAction(
  sessionId: string,
  body: { actionId?: string; elementId?: string },
) {
  return request<{
    work: Work;
    version: WorkVersion;
    session: PlaySession;
    action: { id: string; name: string };
  }>(`/api/sessions/${encodeURIComponent(sessionId)}/actions`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}
