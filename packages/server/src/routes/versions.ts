import { Hono } from "hono";
import { getVersion, getWork } from "../store";

export const versionsRoute = new Hono();

/** 试玩端按 versionId 只读打开指定快照。 */
versionsRoute.get("/:versionId", (c) => {
  const version = getVersion(c.req.param("versionId"));
  if (!version) return c.json({ error: "版本不存在" }, 404);
  const work = getWork(version.workId);
  if (!work) return c.json({ error: "作品不存在" }, 404);
  return c.json({ work, version });
});
