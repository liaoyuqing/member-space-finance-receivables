// 用无头 Chromium 对三个快捷筛选逐个截图，并抓取表格首行与合计条数值。
// 前置：npm run build；脚本内起 vite preview（构建产物静态服务），截完即关闭。
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";
import { preview } from "vite";
import { previewConfig, SHOT_HOST, SHOT_PORT } from "../playwright.config.ts";
// 用 tsx 加载 TypeScript 源码，取与页面完全同一份「上海自然日」函数
import { tsImport } from "tsx/esm/api";
const { todayInShanghai } = await tsImport("../src/pages/finance/receivables/quickFilters.ts", import.meta.url);

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, "..");
const DOCS = resolve(APP, "..", "docs");
const SHOTS = join(DOCS, "screenshots");
const CHECKS = join(DOCS, "checks");
mkdirSync(SHOTS, { recursive: true });
mkdirSync(CHECKS, { recursive: true });

const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");

const SHOTS_META = [
  { key: "due_this_week", label: "本周到期", file: "quick-due-this-week.png" },
  { key: "overdue", label: "已逾期", file: "quick-overdue.png" },
  { key: "paid_uninvoiced", label: "已到账未开票", file: "quick-paid-uninvoiced.png" }
];

function findChromium() {
  if (process.env.CHROMIUM_EXECUTABLE) return process.env.CHROMIUM_EXECUTABLE;
  const roots = [
    join(process.env.LOCALAPPDATA ?? "", "ms-playwright"),
    join(process.env.USERPROFILE ?? "", "AppData", "Local", "ms-playwright")
  ];
  const rel = [
    ["chromium_headless_shell-1255", "chrome-headless-shell-win64", "chrome-headless-shell.exe"],
    ["chromium-1255", "chrome-win64", "chrome.exe"],
    ["chromium_headless_shell-1248", "chrome-headless-shell-win64", "chrome-headless-shell.exe"],
    ["chromium-1248", "chrome-win64", "chrome.exe"]
  ];
  for (const root of roots) {
    for (const parts of rel) {
      const candidate = join(root, ...parts);
      try {
        readFileSync(candidate);
        return candidate;
      } catch {
        continue;
      }
    }
  }
  // 找不到浏览器时不做任何降级：给出可照做的安装步骤后直接失败，绝不产出空截图或跳过。
  const searched = roots.map((r) => "  " + join(r, "chromium-*", "chrome-win64", "chrome.exe")).join("\n");
  throw new Error(
    [
      "未找到可用的 Chromium，截图步骤无法进行（不会跳过、不会用空图代替）。",
      "已查找的位置：",
      searched,
      "解决办法二选一：",
      "  1) 在本机安装浏览器：npx playwright install chromium",
      "  2) 已有浏览器时直接指定路径：设置环境变量 CHROMIUM_EXECUTABLE 指向 chrome.exe 或 chrome-headless-shell.exe",
      "安装完成后再执行：npm run shot:quick"
    ].join("\n")
  );
}

async function readState(page) {
  return page.evaluate(() => {
    const text = (el) => (el ? (el.textContent || "").trim() : "");
    const rows = Array.from(document.querySelectorAll(".receivable-table tbody tr"));
    const firstCells = rows[0] ? Array.from(rows[0].querySelectorAll("td")).map((td) => text(td)) : [];
    const summary = (key) => text(document.querySelector('[data-summary="' + key + '"]'));
    return {
      renderedRows: rows.length,
      total: Number(document.querySelector('[data-testid="receivable-table"]')?.getAttribute("data-total") ?? "0"),
      firstRow: firstCells,
      summary: {
        item_count: summary("item_count"),
        receivable_amount: summary("receivable_amount"),
        received_amount: summary("received_amount"),
        outstanding_amount: summary("outstanding_amount")
      },
      activeQuick: document.querySelector("[data-active-quick]")?.getAttribute("data-active-quick") ?? "",
      today: document.querySelector("[data-today]")?.getAttribute("data-today") ?? ""
    };
  });
}

const server = await preview({ ...previewConfig, configFile: false, root: APP, logLevel: "silent" });
const url = "http://" + SHOT_HOST + ":" + String(SHOT_PORT) + "/finance/receivables";
const executablePath = findChromium();
const today = todayInShanghai();
const browser = await chromium.launch({ executablePath, headless: true });
const page = await browser.newPage({ viewport: { width: 1680, height: 980 }, locale: "zh-CN", timezoneId: "Asia/Shanghai" });
const result = [];
try {
  for (const meta of SHOTS_META) {
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="receivable-table"] tbody tr');
    await page.click('[data-quick-filter="' + meta.key + '"]');
    await page.waitForFunction(
      (k) => document.querySelector("[data-active-quick]")?.getAttribute("data-active-quick") === k,
      meta.key
    );
    await page.waitForSelector('[data-testid="receivable-table"][data-total]');
    // 等页面的 data-today 与脚本侧算出的自然日一致，保证「已逾期」用的是同一天
    await page.waitForFunction((t) => document.querySelector("[data-today]")?.getAttribute("data-today") === t, today);
    await page.waitForTimeout(150);
    const state = await readState(page);
    await page.screenshot({ path: join(SHOTS, meta.file), fullPage: true });
    result.push({ ...meta, ...state, previewUrlPath: "/finance/receivables" });
  }
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
writeFileSync(join(CHECKS, "shot-raw.json"), "\uFEFF" + JSON.stringify({ today, shots: result }, null, 2) + "\n", "utf8");
process.stdout.write("screenshots done\n");
process.stdout.write("today " + today + "\n");
process.stdout.write(JSON.stringify(result.map((r) => ({ key: r.key, total: r.total, rows: r.renderedRows })), null, 0) + "\n");