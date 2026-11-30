import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, extname } from "node:path";
import express from "express";
import { registerApiRoutes } from "./api-handler.mjs";

// 独立 mock 服务：同时提供 /api/finance/payment-items 与 dist/ 静态页面。
// 端口由 MOCK_API_PORT 指定，默认 5188。
const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = join(HERE, "..", "dist");
const PORT = Number(process.env.MOCK_API_PORT || 5188);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png"
};

const app = express();
app.use(express.json({ limit: "1mb" }));
registerApiRoutes(app);

app.use(express.static(DIST, { index: false, fallthrough: true }));
app.get("*", (req, res) => {
  if (req.path.startsWith("/api/")) {
    res.status(404).json({ code: "NOT_FOUND", message: "接口不存在" });
    return;
  }
  try {
    const html = readFileSync(join(DIST, "index.html"), "utf8");
    res.type("html").send(html);
  } catch {
    res.status(503).type("text/plain").send("dist 尚未构建，请先运行 npm run build");
  }
});

app.listen(PORT, () => {
  process.stdout.write("mock api listening on port " + PORT + "\n");
});

export { MIME };
