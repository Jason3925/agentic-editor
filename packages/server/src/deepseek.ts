import { env } from "./env";

/** 作业固定模型；禁止使用 deepseek-reasoner。 */
export const DEEPSEEK_CHAT_MODEL = "deepseek-chat";

export type DeepSeekChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export class DeepSeekError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeepSeekError";
  }
}

function requireApiKey() {
  if (!env.deepseekApiKey.trim()) {
    throw new DeepSeekError(
      "未配置 DEEPSEEK_API_KEY。请在仓库根目录 .env 填写密钥后重启 server（密钥不会下发到前端）。",
    );
  }
}

/** 薄适配层：只负责把 messages 发给 DeepSeek Chat Completions。 */
export async function chatCompletion(
  messages: DeepSeekChatMessage[],
  options?: { temperature?: number },
): Promise<{
  model: string;
  content: string;
}> {
  requireApiKey();

  if (env.deepseekModel && env.deepseekModel !== DEEPSEEK_CHAT_MODEL) {
    console.warn(
      `[deepseek] 忽略 DEEPSEEK_MODEL=${env.deepseekModel}，固定使用 ${DEEPSEEK_CHAT_MODEL}`,
    );
  }

  const base = env.deepseekBaseUrl.replace(/\/$/, "");
  const url = `${base}/chat/completions`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.deepseekApiKey}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_CHAT_MODEL,
      messages,
      temperature: options?.temperature ?? 0.7,
    }),
  });

  const raw = (await res.json()) as {
    error?: { message?: string };
    choices?: { message?: { content?: string } }[];
    model?: string;
  };

  if (!res.ok) {
    throw new DeepSeekError(
      raw.error?.message || `DeepSeek 请求失败 (HTTP ${res.status})`,
    );
  }

  const content = raw.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new DeepSeekError("DeepSeek 返回空内容");
  }

  return { model: DEEPSEEK_CHAT_MODEL, content };
}
