import { useCallback, useEffect, useState } from "react";
import type {
  PatchPreview,
  VersionSummary,
  Work,
  WorkPatch,
  WorkVersion,
  WorkSummary,
} from "@agentic-editor/shared";
import {
  DEMO_FINAL_VERSION_ID,
  DEMO_WORK_ID,
  THEME,
  demoVersionLabel,
} from "@agentic-editor/shared";
import {
  applyPatch,
  createInitialWork,
  deleteWork,
  getWorkVersion,
  listVersions,
  listWorks,
  proposePatch,
} from "./api";

const SUCCESS_INSTRUCTION =
  "增加可交互客厅，以及从私信进入客厅的入口；客厅里用按钮执行「放下夜宵」。";
const HOTSPOT_INSTRUCTION =
  "把「放下夜宵」从按钮移到桌面热区；必须复用同一个 actionId，只改页面元素，不重写动作效果。";
const WORLD_INSTRUCTION =
  "新增一条独立世界书条目并定义使用条件（关键词「冰箱」）；应用后打出最终版。保留客厅、入口与热区版「放下夜宵」。";
const FAIL_INSTRUCTION =
  "失败演示：给私信页加一个按钮，actionId 指向不存在的动作 action_does_not_exist。";

/** 编辑器端口 → 试玩端口（本机 Vite / Docker 默认）。 */
const EDITOR_TO_PLAY_PORT: Record<string, string> = {
  "5173": "5174",
  "8081": "8082",
};

/**
 * 试玩端 origin：优先 `VITE_PLAY_ORIGIN`；否则用当前页的协议+主机名，
 * 并把编辑器端口映射到试玩端口（避免部署后仍指向 localhost）。
 */
function getPlayOrigin(): string {
  const configured = String(import.meta.env.VITE_PLAY_ORIGIN ?? "").trim();
  if (configured) return configured.replace(/\/$/, "");

  const { protocol, hostname, port } = window.location;
  const editorPort = port || (protocol === "https:" ? "443" : "80");
  const envPlayPort = String(import.meta.env.VITE_PLAY_PORT ?? "").trim();
  const playPort =
    envPlayPort || EDITOR_TO_PLAY_PORT[editorPort] || "8082";

  if (
    (protocol === "http:" && playPort === "80") ||
    (protocol === "https:" && playPort === "443")
  ) {
    return `${protocol}//${hostname}`;
  }
  return `${protocol}//${hostname}:${playPort}`;
}

type View =
  | { kind: "list" }
  | { kind: "detail"; workId: string; versionId: string };

function viewFromQuery(): View {
  const q = new URLSearchParams(window.location.search);
  const workId = q.get("workId")?.trim();
  const versionId = q.get("versionId")?.trim();
  if (workId && versionId) return { kind: "detail", workId, versionId };
  return { kind: "list" };
}

export function App() {
  const [view, setView] = useState<View>(() => viewFromQuery());
  const [works, setWorks] = useState<WorkSummary[]>([]);
  const [detail, setDetail] = useState<{ work: Work; version: WorkVersion } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshList = useCallback(async () => {
    const { works: next } = await listWorks();
    setWorks(next);
  }, []);

  useEffect(() => {
    refreshList().catch((e: unknown) =>
      setError(e instanceof Error ? e.message : "加载失败"),
    );
  }, [refreshList]);

  useEffect(() => {
    if (view.kind !== "detail") {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setBusy(true);
    setError(null);
    getWorkVersion(view.workId, view.versionId)
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "打开失败");
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [view]);

  async function onCreate() {
    setBusy(true);
    setError(null);
    try {
      const { work, version } = await createInitialWork();
      await refreshList();
      setView({ kind: "detail", workId: work.id, versionId: version.id });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "创建失败");
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteWork(work: WorkSummary) {
    if (work.id === DEMO_WORK_ID) {
      setError("演示作品不可删除，以免丢失作业基础数据。");
      return;
    }
    const ok = window.confirm(
      `确定删除作品「${work.title}」？\n\nid: ${work.id}\n将同时删除其全部版本与相关试玩会话，且不可恢复。`,
    );
    if (!ok) return;

    setBusy(true);
    setError(null);
    try {
      await deleteWork(work.id);
      await refreshList();
      if (view.kind === "detail" && view.workId === work.id) {
        setView({ kind: "list" });
        setDetail(null);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "删除失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell">
      <header className="shell-header">
        <div>
          <h1>Agentic 作品编辑器</h1>
          <p className="muted">主题：{THEME}</p>
        </div>
        {view.kind === "detail" ? (
          <button type="button" className="btn ghost" onClick={() => setView({ kind: "list" })}>
            返回列表
          </button>
        ) : null}
      </header>

      {error ? <p className="error">{error}</p> : null}

      {view.kind === "list" ? (
        <section className="panel">
          <div className="row">
            <h2>作品</h2>
            <button type="button" className="btn" disabled={busy} onClick={onCreate}>
              创建初始作品
            </button>
          </div>
          {works.length === 0 ? (
            <p className="muted">还没有作品。点「创建初始作品」生成《{THEME}》初始版。</p>
          ) : (
            <ul className="work-list">
              {works.map((work) => {
                const isDemo = work.id === DEMO_WORK_ID;
                const openId = isDemo
                  ? work.playableVersionIds.find((id) => id === DEMO_FINAL_VERSION_ID) ??
                    work.draftVersionId ??
                    work.playableVersionIds[0]
                  : work.draftVersionId ?? work.playableVersionIds[0];
                return (
                  <li key={work.id} className="work-row">
                    <button
                      type="button"
                      className="work-card"
                      disabled={!openId || busy}
                      onClick={() =>
                        openId &&
                        setView({
                          kind: "detail",
                          workId: work.id,
                          versionId: openId,
                        })
                      }
                    >
                      <strong>{work.title}</strong>
                      <span className="muted">作品 id：{work.id}</span>
                      <span className="muted">
                        可玩版本：{work.playableVersionIds.join(", ") || "（无）"}
                      </span>
                      {isDemo ? (
                        <span className="muted">演示作品（不可删除）</span>
                      ) : null}
                    </button>
                    {isDemo ? null : (
                      <button
                        type="button"
                        className="btn danger ghost"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDeleteWork(work);
                        }}
                      >
                        删除
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {view.kind === "detail" ? (
        <section className="panel">
          {busy && !detail ? <p className="muted">加载中…</p> : null}
          {detail ? (
            <WorkDetail
              key={detail.version.id}
              work={detail.work}
              version={detail.version}
              onOpenVersion={(versionId) =>
                setView({ kind: "detail", workId: detail.work.id, versionId })
              }
              onWorkUpdated={(work, versionId) => {
                setView({ kind: "detail", workId: work.id, versionId });
              }}
              onWorkMeta={(work) =>
                setDetail((prev) => (prev ? { ...prev, work } : prev))
              }
            />
          ) : null}
        </section>
      ) : null}
    </main>
  );
}

function WorkDetail({
  work,
  version,
  onOpenVersion,
  onWorkUpdated,
  onWorkMeta,
}: {
  work: Work;
  version: WorkVersion;
  onOpenVersion: (versionId: string) => void;
  onWorkUpdated: (work: Work, versionId: string) => void;
  onWorkMeta: (work: Work) => void;
}) {
  const dmPages = version.pages.filter((p) => p.kind === "dm");
  const roomPages = version.pages.filter(
    (p) => p.kind === "room" || p.kind === "scene",
  );
  const playUrl = `${getPlayOrigin()}/?versionId=${encodeURIComponent(version.id)}`;

  const [instruction, setInstruction] = useState(SUCCESS_INSTRUCTION);
  const [patch, setPatch] = useState<WorkPatch | null>(null);
  const [preview, setPreview] = useState<PatchPreview | null>(null);
  const [source, setSource] = useState<string>("");
  const [assistError, setAssistError] = useState<string | null>(null);
  const [assistInfo, setAssistInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [versionSummaries, setVersionSummaries] = useState<VersionSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    void listVersions(work.id)
      .then((data) => {
        if (!cancelled) setVersionSummaries(data.versions);
      })
      .catch(() => {
        if (!cancelled) setVersionSummaries([]);
      });
    return () => {
      cancelled = true;
    };
  }, [work.id, work.playableVersionIds.join(",")]);

  function chipLabel(versionId: string): string {
    const fromApi = versionSummaries.find((v) => v.id === versionId)?.label;
    return demoVersionLabel(versionId, fromApi || undefined);
  }

  async function onPropose() {
    setBusy(true);
    setAssistError(null);
    setAssistInfo(null);
    try {
      const data = await proposePatch({
        workId: work.id,
        baseVersionId: version.id,
        instruction,
      });
      setPatch(data.patch);
      setPreview(data.preview);
      setSource(data.source);
      onWorkMeta(data.work);
      setAssistInfo("已生成补丁预览（尚未应用）。可应用或拒绝。");
    } catch (e: unknown) {
      setAssistError(e instanceof Error ? e.message : "生成补丁失败");
    } finally {
      setBusy(false);
    }
  }

  async function onApply() {
    if (!patch) return;
    setBusy(true);
    setAssistError(null);
    setAssistInfo(null);
    try {
      const data = await applyPatch({
        workId: work.id,
        patch,
        expectedDraftVersionId: work.draftVersionId,
      });
      setPatch(null);
      setPreview(null);
      setSource("");
      setAssistInfo(
        `已应用：新版本 ${data.newVersion.id}（${data.newVersion.label}）。旧版本 ${data.baseVersion.id} 仍在可玩列表。`,
      );
      onWorkUpdated(data.work, data.newVersion.id);
    } catch (e: unknown) {
      setAssistError(e instanceof Error ? e.message : "应用失败");
    } finally {
      setBusy(false);
    }
  }

  function onReject() {
    setPatch(null);
    setPreview(null);
    setSource("");
    setAssistError(null);
    setAssistInfo("已拒绝补丁。当前可玩版本未变化。");
  }

  return (
    <div className="detail">
      <h2>{work.title}</h2>
      {assistInfo ? <p className="info banner">{assistInfo}</p> : null}
      {assistError ? <p className="error banner">{assistError}</p> : null}
      <dl className="meta">
        <div>
          <dt>作品 id</dt>
          <dd>
            <code>{work.id}</code>
          </dd>
        </div>
        <div>
          <dt>当前查看版本</dt>
          <dd>
            <code>{version.id}</code> · {version.label}
          </dd>
        </div>
        <div>
          <dt>当前草稿</dt>
          <dd>
            <code>{work.draftVersionId}</code>
          </dd>
        </div>
        <div>
          <dt>可玩版本</dt>
          <dd className="version-links">
            {work.playableVersionIds.map((id) => (
              <button
                key={id}
                type="button"
                className={id === version.id ? "chip active" : "chip"}
                title={id}
                onClick={() => onOpenVersion(id)}
              >
                {chipLabel(id)}
              </button>
            ))}
          </dd>
        </div>
      </dl>

      <h3>角色</h3>
      <p>
        <strong>{version.character.name}</strong>（{version.character.role}）
      </p>
      <p className="muted">{version.character.persona}</p>

      <h3>开场</h3>
      <p>起始页 id：<code>{version.opening.pageId}</code></p>
      <p>首条消息：{version.opening.firstMessage}</p>

      <div className="locate-bar">
        <span className="muted">定位：</span>
        {roomPages.map((page) => (
          <a key={page.id} href={`#page-${page.id}`}>
            客厅页 · {page.title}
          </a>
        ))}
        {version.worldBook.map((entry) => (
          <a key={entry.id} href={`#worldbook-${entry.id}`}>
            世界书 ·{" "}
            {entry.title?.trim() ||
              (entry.keys && entry.keys.length > 0 ? entry.keys[0] : entry.id)}
          </a>
        ))}
        {roomPages.length === 0 && version.worldBook.length === 0 ? (
          <span className="muted">（本版暂无可定位客厅/世界书）</span>
        ) : null}
      </div>

      <h3>页面</h3>
      {version.pages.map((page) => (
        <div key={page.id} id={`page-${page.id}`} className="page-card">
          <p>
            <strong>{page.title}</strong> · kind=<code>{page.kind}</code>
          </p>
          <p className="muted">
            page id：<code>{page.id}</code>
          </p>
          {page.elements.length === 0 ? (
            <p className="muted">元素：（暂无）</p>
          ) : (
            <ul className="element-list">
              {page.elements.map((el) => (
                <li key={el.id}>
                  <code>{el.type}</code> {el.label}
                  {el.type === "entrance" ? (
                    <>
                      {" "}
                      → page <code>{el.targetPageId}</code>
                    </>
                  ) : (
                    <>
                      {" "}
                      · actionId=<code>{"actionId" in el ? el.actionId : ""}</code>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      {dmPages.length === 0 ? <p className="error">未找到 kind=dm 的私信页</p> : null}

      <h3 id="worldbook-section">世界书</h3>
      {version.worldBook.length === 0 ? (
        <p className="muted">（无）</p>
      ) : (
        <ul className="element-list">
          {version.worldBook.map((entry) => {
            const title =
              entry.title?.trim() ||
              (entry.keys && entry.keys.length > 0 ? entry.keys[0] : entry.id);
            const conditionText =
              entry.condition?.description ??
              (entry.keys && entry.keys.length > 0
                ? `keys：${entry.keys.join(" / ")}`
                : (entry.condition?.allOf ?? [])
                    .map((r) => `${r.kind}=${r.value}`)
                    .join(" ∧ ") ||
                  "（无）");
            return (
              <li key={entry.id} id={`worldbook-${entry.id}`} className="worldbook-card">
                <p>
                  <strong>{title}</strong> · <code>{entry.id}</code>
                </p>
                <pre>{entry.content}</pre>
                <p className="muted">条件：{conditionText}</p>
              </li>
            );
          })}
        </ul>
      )}

      <h3>动作</h3>
      {version.actions.length === 0 ? (
        <p className="muted">（无）</p>
      ) : (
        <ul className="element-list">
          {version.actions.map((a) => (
            <li key={a.id}>
              {"name" in a && a.name
                ? a.name
                : "type" in a
                  ? String(a.type)
                  : "动作"}{" "}
              · <code>{a.id}</code>
            </li>
          ))}
        </ul>
      )}

      <p className="muted">
        试玩入口：{" "}
        <a href={playUrl} target="_blank" rel="noreferrer">
          {playUrl}
        </a>
      </p>

      <section className="assistant">
        <h3>AI 助手</h3>
        <p className="muted">
          对当前查看版本下指令 → 预览补丁 → 应用或拒绝。应用前校验草稿未变与引用完整性；不自动应用。
        </p>
        <div className="preset-row">
          <button
            type="button"
            className="btn ghost"
            disabled={busy}
            onClick={() => setInstruction(SUCCESS_INSTRUCTION)}
          >
            填入成功指令
          </button>
          <button
            type="button"
            className="btn ghost"
            disabled={busy}
            onClick={() => setInstruction(HOTSPOT_INSTRUCTION)}
          >
            填入热区指令
          </button>
          <button
            type="button"
            className="btn ghost"
            disabled={busy}
            onClick={() => setInstruction(WORLD_INSTRUCTION)}
          >
            填入世界书指令
          </button>
          <button
            type="button"
            className="btn ghost"
            disabled={busy}
            onClick={() => setInstruction(FAIL_INSTRUCTION)}
          >
            填入失败指令
          </button>
        </div>
        <textarea
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          rows={3}
          disabled={busy}
        />
        <div className="preset-row">
          <button type="button" className="btn" disabled={busy} onClick={() => void onPropose()}>
            生成补丁预览
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy || !patch}
            onClick={() => void onApply()}
          >
            应用补丁
          </button>
          <button
            type="button"
            className="btn ghost"
            disabled={busy || !patch}
            onClick={onReject}
          >
            拒绝补丁
          </button>
        </div>

        {assistInfo ? <p className="info">{assistInfo}</p> : null}
        {assistError ? <p className="error">{assistError}</p> : null}

        {preview && patch ? (
          <div className="patch-preview">
            <h4>补丁预览</h4>
            <p>
              summary：{preview.patch.summary}
              {source ? (
                <span className="muted"> · source={source}</span>
              ) : null}
            </p>
            <p>
              baseVersionId=<code>{patch.baseVersionId}</code>
            </p>
            <p>
              expected draft=<code>{work.draftVersionId}</code>
            </p>
            <h5>将新增页面</h5>
            {preview.addedPages.length === 0 ? (
              <p className="muted">无</p>
            ) : (
              <ul>
                {preview.addedPages.map((p) => (
                  <li key={p.id}>
                    {p.title} · kind=<code>{p.kind}</code> · <code>{p.id}</code>
                  </li>
                ))}
              </ul>
            )}
            <h5>将新增动作</h5>
            {preview.addedActions.length === 0 ? (
              <p className="muted">无</p>
            ) : (
              <ul>
                {preview.addedActions.map((a) => (
                  <li key={a.id}>
                    {a.name} · <code>{a.id}</code>
                  </li>
                ))}
              </ul>
            )}
            <h5>将新增元素</h5>
            {preview.addedElements.length === 0 ? (
              <p className="muted">无</p>
            ) : (
              <ul>
                {preview.addedElements.map((el) => (
                  <li key={el.elementId}>
                    页 <code>{el.pageId}</code> · {el.type}:{el.label}
                    {el.actionId ? (
                      <>
                        {" "}
                        · actionId=<code>{el.actionId}</code>
                      </>
                    ) : null}
                    {el.targetPageId ? (
                      <>
                        {" "}
                        · target=<code>{el.targetPageId}</code>
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {preview.notes.length > 0 ? (
              <>
                <h5>其他</h5>
                <ul>
                  {preview.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </>
            ) : null}
            <details>
              <summary>原始 ops JSON</summary>
              <pre>{JSON.stringify(patch.ops, null, 2)}</pre>
            </details>
          </div>
        ) : null}
      </section>
    </div>
  );
}
