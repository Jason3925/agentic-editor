import { Hono } from "hono";
import { DEMO_WORK_ID, createInitialWork } from "@agentic-editor/shared";
import {
  createWorkWithInitialVersion,
  deleteWork,
  getVersion,
  getWork,
  listVersionsByWork,
  listWorks,
} from "../store";

export const worksRoute = new Hono();

worksRoute.get("/", (c) => {
  const works = listWorks().map((work) => ({
    id: work.id,
    title: work.title,
    theme: work.theme,
    draftVersionId: work.draftVersionId,
    playableVersionIds: work.playableVersionIds,
  }));
  return c.json({ works });
});

worksRoute.post("/", (c) => {
  const { work, version } = createInitialWork();
  const created = createWorkWithInitialVersion(work, version);
  return c.json(created, 201);
});

worksRoute.delete("/:workId", (c) => {
  const workId = c.req.param("workId");
  if (workId === DEMO_WORK_ID) {
    return c.json({ error: "演示作品不可删除" }, 403);
  }
  const result = deleteWork(workId);
  if (!result) return c.json({ error: "作品不存在" }, 404);
  return c.json({
    ok: true,
    workId,
    deletedVersions: result.deletedVersions,
    deletedSessions: result.deletedSessions,
  });
});

worksRoute.get("/:workId", (c) => {
  const work = getWork(c.req.param("workId"));
  if (!work) return c.json({ error: "作品不存在" }, 404);
  return c.json({ work });
});

worksRoute.get("/:workId/versions", (c) => {
  const work = getWork(c.req.param("workId"));
  if (!work) return c.json({ error: "作品不存在" }, 404);
  const versions = listVersionsByWork(work.id).map((v) => ({
    id: v.id,
    workId: v.workId,
    parentVersionId: v.parentVersionId,
    label: v.label,
  }));
  return c.json({ versions });
});

worksRoute.get("/:workId/versions/:versionId", (c) => {
  const work = getWork(c.req.param("workId"));
  if (!work) return c.json({ error: "作品不存在" }, 404);
  const version = getVersion(c.req.param("versionId"));
  if (!version || version.workId !== work.id) {
    return c.json({ error: "版本不存在" }, 404);
  }
  return c.json({ work, version });
});
