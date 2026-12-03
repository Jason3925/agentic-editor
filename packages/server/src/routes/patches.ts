import { Hono } from "hono";
import {
  applyPatchToVersion,
  previewPatch,
  type WorkPatch,
} from "@agentic-editor/shared";
import { proposePatch } from "../aiPatch";
import { DeepSeekError } from "../deepseek";
import { getVersion, getWork, saveVersion, saveWork } from "../store";

export const patchesRoute = new Hono();

function readPatch(body: unknown): WorkPatch | null {
  if (!body || typeof body !== "object") return null;
  const patch = (body as { patch?: WorkPatch }).patch;
  if (!patch || typeof patch !== "object") return null;
  if (!patch.baseVersionId || !Array.isArray(patch.ops)) return null;
  return patch;
}

/** 对当前版本下指令，由助手提出补丁（不写盘）。 */
patchesRoute.post("/propose", async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    workId?: string;
    baseVersionId?: string;
    instruction?: string;
  } | null;

  const workId = body?.workId?.trim();
  const baseVersionId = body?.baseVersionId?.trim();
  const instruction = body?.instruction?.trim();
  if (!workId || !baseVersionId || !instruction) {
    return c.json({ error: "缺少 workId / baseVersionId / instruction" }, 400);
  }

  const work = getWork(workId);
  if (!work) return c.json({ error: "作品不存在" }, 404);
  const base = getVersion(baseVersionId);
  if (!base || base.workId !== work.id) {
    return c.json({ error: "基准版本不存在" }, 404);
  }

  try {
    const { patch, source } = await proposePatch(base, instruction);
    const preview = previewPatch(base, patch);
    return c.json({
      work,
      baseVersion: base,
      patch,
      preview,
      source,
      draftVersionId: work.draftVersionId,
    });
  } catch (err) {
    if (err instanceof DeepSeekError) {
      return c.json({ error: err.message }, 400);
    }
    throw err;
  }
});

/** 仅预览已有补丁，不写盘。 */
patchesRoute.post("/preview", async (c) => {
  const body = await c.req.json().catch(() => null);
  const patch = readPatch(body);
  if (!patch) return c.json({ error: "缺少合法 patch" }, 400);

  const base = getVersion(patch.baseVersionId);
  if (!base) return c.json({ error: "基准版本不存在" }, 404);
  const preview = previewPatch(base, patch);
  const dryRun = applyPatchToVersion(base, patch);
  return c.json({
    preview,
    validation: dryRun.ok
      ? { ok: true as const }
      : { ok: false as const, errors: dryRun.errors },
  });
});

/**
 * 应用补丁：校验草稿未变 + 引用完整 → 写入新不可变版本。
 * 失败不写盘。
 */
patchesRoute.post("/apply", async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    workId?: string;
    patch?: WorkPatch;
    expectedDraftVersionId?: string;
  } | null;

  const workId = body?.workId?.trim();
  const patch = body?.patch;
  const expectedDraft =
    body?.expectedDraftVersionId?.trim() || patch?.baseVersionId;

  if (!workId || !patch || !expectedDraft) {
    return c.json({ error: "缺少 workId / patch / expectedDraftVersionId" }, 400);
  }

  const work = getWork(workId);
  if (!work) return c.json({ error: "作品不存在" }, 404);

  if (work.draftVersionId !== expectedDraft) {
    return c.json(
      {
        error: `草稿已变：当前草稿基于 ${work.draftVersionId}，补丁期望 ${expectedDraft}。未写入任何新版本。`,
        work,
      },
      409,
    );
  }

  if (!work.playableVersionIds.includes(patch.baseVersionId)) {
    return c.json(
      {
        error: `补丁基准不在可玩列表：${patch.baseVersionId}。未写入任何新版本。`,
        work,
      },
      400,
    );
  }

  const base = getVersion(patch.baseVersionId);
  if (!base || base.workId !== work.id) {
    return c.json({ error: "基准版本不存在" }, 404);
  }

  const applied = applyPatchToVersion(base, patch);
  if (!applied.ok) {
    return c.json(
      {
        error: `补丁校验失败：${applied.errors.join("；")}`,
        errors: applied.errors,
        work,
      },
      400,
    );
  }

  const newVersion = {
    ...applied.version,
    id: crypto.randomUUID(),
    workId: work.id,
    parentVersionId: base.id,
  };

  // 先写不可变版本，再更新作品指针；任一步失败都不应留下半应用坏版本指针
  saveVersion(newVersion);
  const nextWork = {
    ...work,
    draftVersionId: newVersion.id,
    playableVersionIds: work.playableVersionIds.includes(newVersion.id)
      ? work.playableVersionIds
      : [...work.playableVersionIds, newVersion.id],
  };
  saveWork(nextWork);

  return c.json({
    work: nextWork,
    baseVersion: base,
    newVersion,
    preview: previewPatch(base, patch),
  });
});
