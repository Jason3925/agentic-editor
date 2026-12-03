import type { TurnContext } from "@agentic-editor/shared";

export function ContextPanel({
  turnContext,
  sessionFlags,
  currentPageId,
}: {
  turnContext: TurnContext | null;
  sessionFlags: Record<string, unknown>;
  currentPageId: string;
}) {
  return (
    <aside className="context-panel">
      <h2>当轮上下文</h2>

      <div className="context-block">
        <h3>会话状态（实时）</h3>
        <p>
          currentPageId=<code>{currentPageId}</code>
        </p>
        <pre>{JSON.stringify(sessionFlags, null, 2)}</pre>
      </div>

      {!turnContext ? (
        <>
          <p className="muted">发送一条消息后，这里展示实际送入模型的内容。</p>
          <div className="context-block">
            <h3>世界书</h3>
            <p>未命中 / 无条目（尚无本轮请求）</p>
          </div>
        </>
      ) : (
        <>
          <dl className="context-meta">
            <div>
              <dt>模型</dt>
              <dd>
                <code>{turnContext.model}</code>
              </dd>
            </div>
            <div>
              <dt>versionId</dt>
              <dd>
                <code>{turnContext.versionId}</code>
              </dd>
            </div>
            <div>
              <dt>本轮输入</dt>
              <dd>{turnContext.userInput}</dd>
            </div>
          </dl>

          <div className="context-block">
            <h3>送入模型的 flags</h3>
            <pre>{JSON.stringify(turnContext.flags, null, 2)}</pre>
          </div>

          <div className="context-block">
            <h3>角色设定</h3>
            <p>
              <strong>{turnContext.character.name}</strong>（{turnContext.character.role}）
            </p>
            <pre>{turnContext.character.persona}</pre>
          </div>

          <div className="context-block" data-testid="worldbook-panel">
            <h3>世界书</h3>
            <p>
              状态：<strong>{turnContext.worldBook.status}</strong>
              <span className="muted">
                {" "}
                （条目总数 {turnContext.worldBook.totalEntries}）
              </span>
            </p>
            {turnContext.worldBook.status === "本轮未命中" ? (
              <p className="worldbook-miss">
                本轮未命中：有世界书条目，但未进入本轮模型上下文。
              </p>
            ) : null}
            {turnContext.worldBook.matched.length === 0 ? (
              turnContext.worldBook.status === "命中" ? null : (
                <p className="muted">本轮未把任何世界书条目送入模型。</p>
              )
            ) : (
              <ul className="worldbook-matched">
                {turnContext.worldBook.matched.map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.title}</strong>
                    <span className="muted"> · id=<code>{entry.id}</code></span>
                    <pre>{entry.content}</pre>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="context-block">
            <h3>近期历史（送入前）</h3>
            {turnContext.recentHistory.length === 0 ? (
              <p className="muted">无</p>
            ) : (
              <ol>
                {turnContext.recentHistory.map((m, i) => (
                  <li key={`${m.role}-${i}`}>
                    <code>{m.role}</code>：{m.content}
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="context-block">
            <h3>实际请求 messages</h3>
            <ol>
              {turnContext.requestMessages.map((m, i) => (
                <li key={`${m.role}-${i}`}>
                  <code>{m.role}</code>
                  <pre>{m.content}</pre>
                </li>
              ))}
            </ol>
          </div>
        </>
      )}
    </aside>
  );
}
