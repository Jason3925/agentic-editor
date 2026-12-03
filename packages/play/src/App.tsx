import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type {
  Page,
  PageElement,
  PlaySession,
  TurnContext,
  Work,
  WorkVersion,
} from "@agentic-editor/shared";
import { DEMO_FINAL_VERSION_ID, THEME } from "@agentic-editor/shared";
import {
  getSession,
  navigateSession,
  runSessionAction,
  sendMessage,
  startSession,
} from "./api";
import { ContextPanel } from "./ContextPanel";

export function App() {
  const { versionId, sessionIdFromQuery } = useMemo(() => {
    const q = new URLSearchParams(window.location.search);
    return {
      // 无 versionId 时默认最终版（热区 + 世界书），避免落到仅按钮的界面修改版
      versionId: q.get("versionId")?.trim() || DEMO_FINAL_VERSION_ID,
      sessionIdFromQuery: q.get("sessionId")?.trim() || "",
    };
  }, []);

  const [work, setWork] = useState<Work | null>(null);
  const [version, setVersion] = useState<WorkVersion | null>(null);
  const [session, setSession] = useState<PlaySession | null>(null);
  const [turnContext, setTurnContext] = useState<TurnContext | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [booting, setBooting] = useState(true);
  const [actionNote, setActionNote] = useState<string | null>(null);

  function syncUrl(next: PlaySession) {
    const url = new URL(window.location.href);
    url.searchParams.set("versionId", next.versionId);
    url.searchParams.set("sessionId", next.id);
    window.history.replaceState({}, "", url);
  }

  async function boot(opts?: { fresh?: boolean }) {
    setBooting(true);
    setError(null);
    setTurnContext(null);
    setActionNote(null);
    try {
      if (!opts?.fresh && sessionIdFromQuery) {
        const data = await getSession(sessionIdFromQuery);
        setWork(data.work);
        setVersion(data.version);
        setSession(data.session);
        setTurnContext(data.turnContext);
        return;
      }
      const data = await startSession(versionId);
      setWork(data.work);
      setVersion(data.version);
      setSession(data.session);
      syncUrl(data.session);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "开局失败");
      setWork(null);
      setVersion(null);
      setSession(null);
    } finally {
      setBooting(false);
    }
  }

  useEffect(() => {
    void boot();
  }, [versionId, sessionIdFromQuery]);

  async function onSend(event: FormEvent) {
    event.preventDefault();
    if (!session || busy) return;
    const text = input.trim();
    if (!text) return;

    setBusy(true);
    setError(null);
    setInput("");
    try {
      const data = await sendMessage(session.id, text);
      setSession(data.session);
      setTurnContext(data.turnContext);
      syncUrl(data.session);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "发送失败");
      setInput(text);
    } finally {
      setBusy(false);
    }
  }

  async function onEntrance(elementId: string) {
    if (!session || busy) return;
    setBusy(true);
    setError(null);
    setActionNote(null);
    try {
      const data = await navigateSession(session.id, { entranceElementId: elementId });
      setSession(data.session);
      setVersion(data.version);
      setWork(data.work);
      syncUrl(data.session);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "进入失败");
    } finally {
      setBusy(false);
    }
  }

  async function onBackToDm() {
    if (!session || !version || busy) return;
    const dmPage =
      version.pages.find((p) => p.id === version.opening.pageId) ??
      version.pages.find((p) => p.kind === "dm");
    if (!dmPage) {
      setError("找不到私信页");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await navigateSession(session.id, { pageId: dmPage.id });
      setSession(data.session);
      syncUrl(data.session);
      setActionNote("已回到原私信会话（同一 session）。");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "返回失败");
    } finally {
      setBusy(false);
    }
  }

  async function onActionElement(elementId: string) {
    if (!session || busy) return;
    setBusy(true);
    setError(null);
    try {
      const data = await runSessionAction(session.id, { elementId });
      setSession(data.session);
      syncUrl(data.session);
      setActionNote(`已执行「${data.action.name}」，会话状态已更新。`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "动作失败");
    } finally {
      setBusy(false);
    }
  }

  if (booting) {
    return (
      <div className="play-layout">
        <main className="phone-shell">
          <h1>试玩端</h1>
          <p className="muted">正在按版本开局…</p>
          <code>{versionId}</code>
        </main>
      </div>
    );
  }

  if (!work || !version || !session) {
    return (
      <div className="play-layout">
        <main className="phone-shell">
          <h1>试玩端</h1>
          <p className="muted">主题：{THEME}</p>
          {error ? <p className="error">{error}</p> : null}
          <button type="button" className="btn" onClick={() => void boot({ fresh: true })}>
            重新开局
          </button>
        </main>
      </div>
    );
  }

  const page =
    version.pages.find((p) => p.id === session.currentPageId) ??
    version.pages.find((p) => p.id === version.opening.pageId);
  const isStage = page?.kind === "room" || page?.kind === "scene";
  const isDm = page?.kind === "dm";

  return (
    <div className="play-layout">
      <main className={`phone-shell ${isStage ? "room" : "dm"}`}>
        <header className="play-header">
          <div>
            <h1>{page?.title ?? work.title}</h1>
            <p className="muted">
              {version.character.name} · {version.label} · kind=
              <code>{page?.kind ?? "?"}</code>
            </p>
          </div>
          <button
            type="button"
            className="btn ghost"
            disabled={busy}
            onClick={() => void boot({ fresh: true })}
          >
            再开一局
          </button>
        </header>

        <p className="meta-line">
          versionId=<code>{session.versionId}</code>
        </p>
        <p className="meta-line">
          sessionId=<code>{session.id}</code>
        </p>
        <p className="meta-line">
          flags=<code>{JSON.stringify(session.flags)}</code>
        </p>

        {isStage ? (
          <RoomView
            page={page}
            busy={busy}
            snackPlaced={session.flags.snackPlaced === true}
            onAction={(el) => void onActionElement(el.id)}
            onBack={() => void onBackToDm()}
          />
        ) : (
          <DmView
            page={page}
            messages={session.messages}
            characterName={version.character.name}
            busy={busy}
            input={input}
            onInput={setInput}
            onSend={onSend}
            onEntrance={(el) => void onEntrance(el.id)}
          />
        )}

        {actionNote || error || (!isDm && !isStage) ? (
          <div className="shell-alerts">
            {actionNote ? <p className="info">{actionNote}</p> : null}
            {error ? <p className="error">{error}</p> : null}
            {!isDm && !isStage ? <p className="error">未知页面类型</p> : null}
          </div>
        ) : null}
      </main>

      <ContextPanel
        turnContext={turnContext}
        sessionFlags={session.flags}
        currentPageId={session.currentPageId}
      />
    </div>
  );
}

function DmView({
  page,
  messages,
  characterName,
  busy,
  input,
  onInput,
  onSend,
  onEntrance,
}: {
  page: Page | undefined;
  messages: PlaySession["messages"];
  characterName: string;
  busy: boolean;
  input: string;
  onInput: (v: string) => void;
  onSend: (event: FormEvent) => void;
  onEntrance: (el: Extract<PageElement, { type: "entrance" }>) => void;
}) {
  const entrances =
    page?.elements.filter(
      (el): el is Extract<PageElement, { type: "entrance" }> => el.type === "entrance",
    ) ?? [];

  const chatRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // 新消息 / 等待回复：始终滚到最新（正式聊天窗行为）
  useLayoutEffect(() => {
    const el = chatRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  // 发送后 / 回复完成后把焦点留在输入框，方便连续聊天
  useEffect(() => {
    inputRef.current?.focus();
  }, [busy, messages.length]);

  function handleSend(event: FormEvent) {
    onSend(event);
    // 提交按钮点击也会失焦；下一帧拉回
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  return (
    <div className="dm-panel">
      <section ref={chatRef} className="chat" aria-live="polite">
        {messages.length === 0 ? (
          <p className="chat-empty muted">还没有消息。开场白会出现在这里。</p>
        ) : null}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={msg.role === "user" ? "bubble me" : "bubble them"}
          >
            <span className="who">{msg.role === "user" ? "我" : characterName}</span>
            <p>{msg.content}</p>
          </div>
        ))}
        {busy ? (
          <div className="bubble them typing" aria-hidden="true">
            <span className="who">{characterName}</span>
            <p>正在输入…</p>
          </div>
        ) : null}
        <div className="chat-end" aria-hidden="true" />
      </section>

      <div className="dm-footer">
        {entrances.length > 0 ? (
          <div className="page-actions">
            {entrances.map((el) => (
              <button
                key={el.id}
                type="button"
                className="btn ghost wide"
                disabled={busy}
                onClick={() => onEntrance(el)}
              >
                {el.label}
              </button>
            ))}
          </div>
        ) : null}

        <form className="composer" onSubmit={handleSend}>
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => onInput(e.target.value)}
            placeholder="说点什么…"
            autoComplete="off"
          />
          <button type="submit" className="btn" disabled={busy || !input.trim()}>
            {busy ? "…" : "发送"}
          </button>
        </form>
      </div>
    </div>
  );
}

function RoomView({
  page,
  busy,
  snackPlaced,
  onAction,
  onBack,
}: {
  page: Page | undefined;
  busy: boolean;
  snackPlaced: boolean;
  onAction: (el: Extract<PageElement, { type: "button" | "hotspot" }>) => void;
  onBack: () => void;
}) {
  const buttons =
    page?.elements.filter(
      (el): el is Extract<PageElement, { type: "button" }> => el.type === "button",
    ) ?? [];
  const hotspots =
    page?.elements.filter(
      (el): el is Extract<PageElement, { type: "hotspot" }> => el.type === "hotspot",
    ) ?? [];

  const title = page?.title ?? "场景";
  const showSnackTable = page?.kind === "room" || hotspots.some((el) => el.label.includes("夜宵"));

  return (
    <section className="room-stage">
      <div className="room-scene">
        <p className="room-title">{title}</p>
        <p className="muted">独立布局 · 手机宽度</p>
        {showSnackTable ? (
          <div className={`table ${snackPlaced ? "has-snack" : ""}`}>
            {/* 状态文案与热区标签错开：未放下时只显示热区；已放下时只显示状态。 */}
            {snackPlaced || hotspots.length === 0 ? (
              <span className="table-status">
                {snackPlaced ? "桌上已有夜宵" : "空桌面"}
              </span>
            ) : null}
            {hotspots.map((el) => {
              const disabled = busy || (el.label.includes("夜宵") && snackPlaced);
              return (
                <button
                  key={el.id}
                  type="button"
                  className={`hotspot${disabled ? " is-disabled" : ""}`}
                  style={{
                    left: `${el.area.x * 100}%`,
                    top: `${el.area.y * 100}%`,
                    width: `${el.area.w * 100}%`,
                    height: `${el.area.h * 100}%`,
                  }}
                  disabled={disabled}
                  aria-label={el.label}
                  title={el.label}
                  onClick={() => onAction(el)}
                >
                  {!disabled ? (
                    <span className="hotspot-label">{el.label}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="scene-stage">
            <p className="muted">场景可交互元素见下方按钮</p>
          </div>
        )}
      </div>

      <div className="page-actions">
        {buttons.map((el) => (
          <button
            key={el.id}
            type="button"
            className="btn wide"
            disabled={busy || (el.label === "放下夜宵" && snackPlaced)}
            onClick={() => onAction(el)}
          >
            {el.label}
          </button>
        ))}
        {!showSnackTable
          ? hotspots.map((el) => (
              <button
                key={el.id}
                type="button"
                className="btn wide"
                disabled={busy}
                onClick={() => onAction(el)}
              >
                热区：{el.label}
              </button>
            ))
          : null}
        <button type="button" className="btn ghost wide" disabled={busy} onClick={onBack}>
          返回私信
        </button>
      </div>
    </section>
  );
}
