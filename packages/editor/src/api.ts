import type {
  PatchPreview,
  Work,
  WorkPatch,
  WorkVersion,
  WorkSummary,
  VersionSummary,
} from "@agentic-editor/shared";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const text = await res.text();
  let data: (T & { error?: string; errors?: string[] }) | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as T & { error?: string; errors?: string[] };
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

export function listWorks() {
  return request<{ works: WorkSummary[] }>("/api/works");
}

export function createInitialWork() {
  return request<{ work: Work; version: WorkVersion }>("/api/works", {
    method: "POST",
  });
}

export function deleteWork(workId: string) {
  return request<{
    ok: true;
    workId: string;
    deletedVersions: number;
    deletedSessions: number;
  }>(`/api/works/${encodeURIComponent(workId)}`, {
    method: "DELETE",
  });
}

export function getWork(workId: string) {
  return request<{ work: Work }>(`/api/works/${workId}`);
}

export function listVersions(workId: string) {
  return request<{ versions: VersionSummary[] }>(`/api/works/${workId}/versions`);
}

export function getWorkVersion(workId: string, versionId: string) {
  return request<{ work: Work; version: WorkVersion }>(
    `/api/works/${workId}/versions/${versionId}`,
  );
}

export function proposePatch(input: {
  workId: string;
  baseVersionId: string;
  instruction: string;
}) {
  return request<{
    work: Work;
    baseVersion: WorkVersion;
    patch: WorkPatch;
    preview: PatchPreview;
    source: string;
    draftVersionId: string;
  }>("/api/patches/propose", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function applyPatch(input: {
  workId: string;
  patch: WorkPatch;
  expectedDraftVersionId: string;
}) {
  return request<{
    work: Work;
    baseVersion: WorkVersion;
    newVersion: WorkVersion;
    preview: PatchPreview;
  }>("/api/patches/apply", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
