import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { THEME } from "@agentic-editor/shared";
import { env } from "./env";
import { patchesRoute } from "./routes/patches";
import { sessionsRoute } from "./routes/sessions";
import { versionsRoute } from "./routes/versions";
import { worksRoute } from "./routes/works";

const app = new Hono();

app.use(
  "/api/*",
  cors({
    origin: ["http://localhost:5173", "http://localhost:5174"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type"],
  }),
);

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    theme: THEME,
    model: env.deepseekModel,
    hasDeepseekKey: Boolean(env.deepseekApiKey),
  }),
);

app.route("/api/works", worksRoute);
app.route("/api/versions", versionsRoute);
app.route("/api/sessions", sessionsRoute);
app.route("/api/patches", patchesRoute);

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: err.message || "服务器错误" }, 500);
});

serve({ fetch: app.fetch, hostname: "0.0.0.0", port: env.port }, (info) => {
  console.log(`server listening on http://localhost:${info.port}`);
});
