import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const here = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_DIR = path.resolve(here, "..");
export const REPO_ROOT = path.resolve(SERVER_DIR, "../..");

dotenv.config({ path: path.join(REPO_ROOT, ".env") });

export const env = {
  port: Number(process.env.PORT ?? 8787),
  deepseekApiKey: process.env.DEEPSEEK_API_KEY ?? "",
  deepseekBaseUrl: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com",
  deepseekModel: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
};

export function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}
