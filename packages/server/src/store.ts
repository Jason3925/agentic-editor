import fs from "node:fs";
import path from "node:path";
import type { PlaySession, Work, WorkVersion } from "@agentic-editor/shared";
import { SERVER_DIR, ensureDir } from "./env";

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(SERVER_DIR, "data");

const paths = {
  dataDir,
  worksDir: path.join(dataDir, "works"),
  versionsDir: path.join(dataDir, "versions"),
  sessionsDir: path.join(dataDir, "sessions"),
};

function ensureStore() {
  ensureDir(paths.worksDir);
  ensureDir(paths.versionsDir);
  ensureDir(paths.sessionsDir);
}

function workPath(id: string) {
  return path.join(paths.worksDir, `${id}.json`);
}

function versionPath(id: string) {
  return path.join(paths.versionsDir, `${id}.json`);
}

function sessionPath(id: string) {
  return path.join(paths.sessionsDir, `${id}.json`);
}

function readJson<T>(file: string): T | null {
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

function writeJson(file: string, value: unknown) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export function listWorks(): Work[] {
  ensureStore();
  return fs
    .readdirSync(paths.worksDir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => readJson<Work>(path.join(paths.worksDir, name)))
    .filter((w): w is Work => Boolean(w));
}

export function getWork(id: string): Work | null {
  ensureStore();
  return readJson<Work>(workPath(id));
}

export function saveWork(work: Work) {
  ensureStore();
  writeJson(workPath(work.id), work);
}

/** 版本一经写入不可覆盖。 */
export function saveVersion(version: WorkVersion) {
  ensureStore();
  const file = versionPath(version.id);
  if (fs.existsSync(file)) {
    throw new Error(`版本 ${version.id} 不可变，禁止覆盖`);
  }
  writeJson(file, version);
}

export function getVersion(id: string): WorkVersion | null {
  ensureStore();
  return readJson<WorkVersion>(versionPath(id));
}

export function listVersionsByWork(workId: string): WorkVersion[] {
  ensureStore();
  return fs
    .readdirSync(paths.versionsDir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => readJson<WorkVersion>(path.join(paths.versionsDir, name)))
    .filter((v): v is WorkVersion => v != null && v.workId === workId);
}

/** 会话与作品定义分开放；开局钉死 versionId。 */
export function getSession(id: string): PlaySession | null {
  ensureStore();
  return readJson<PlaySession>(sessionPath(id));
}

export function saveSession(session: PlaySession) {
  ensureStore();
  writeJson(sessionPath(session.id), session);
}

export function createWorkWithInitialVersion(work: Work, version: WorkVersion) {
  if (work.id !== version.workId) {
    throw new Error("work.id 与 version.workId 不一致");
  }
  if (work.draftVersionId !== version.id) {
    throw new Error("draftVersionId 必须指向初始版本");
  }
  if (!work.playableVersionIds.includes(version.id)) {
    throw new Error("初始版本必须列入 playableVersionIds");
  }
  if (getWork(work.id)) {
    throw new Error(`作品 ${work.id} 已存在`);
  }
  saveVersion(version);
  saveWork(work);
  return { work, version };
}

/**
 * 删除作品及其版本、相关试玩会话。
 * 用于测试清理；不可变版本在删除作品时一并移除。
 */
export function deleteWork(workId: string): {
  ok: true;
  deletedVersions: number;
  deletedSessions: number;
} | null {
  ensureStore();
  const work = getWork(workId);
  if (!work) return null;

  const versions = listVersionsByWork(workId);
  for (const version of versions) {
    const file = versionPath(version.id);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }

  let deletedSessions = 0;
  for (const name of fs.readdirSync(paths.sessionsDir)) {
    if (!name.endsWith(".json")) continue;
    const file = path.join(paths.sessionsDir, name);
    const session = readJson<PlaySession>(file);
    if (session?.workId === workId) {
      fs.unlinkSync(file);
      deletedSessions += 1;
    }
  }

  const workFile = workPath(workId);
  if (fs.existsSync(workFile)) fs.unlinkSync(workFile);

  return {
    ok: true,
    deletedVersions: versions.length,
    deletedSessions,
  };
}
