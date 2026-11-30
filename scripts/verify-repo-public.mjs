// 仓库公开可读性自证：对仓库地址与其关键文件做匿名 GET（不带任何令牌），打印每个 URL 的
// 状态码与判定，供复核人一键复测。
//
// 性质说明：本脚本只是「公开可读性自证」，即证明复核者未登录也能读到本仓库；
// 只发匿名只读 GET，不发送任何业务数据、不携带口令、不写入仓库，除公开地址与 User-Agent 外不带任何内容。
// 它不参与页面功能，也不产生任何业务副作用。
//
// 用法（在工程根目录）：
//   node scripts/verify-repo-public.mjs
//   node scripts/verify-repo-public.mjs --out ../docs/checks/repo-public.log   # 同时把输出写成证据文件
//   node scripts/verify-repo-public.mjs --repo <owner/repo> --ref main         # 换仓库或分支
//
// 约定：只发匿名请求（不带 Authorization / Cookie），每个请求都带 User-Agent；
// 失败时最多重试 5 次、间隔 10 秒，避免对 GitHub 反复施压（5xx 多为网页端瞬时抖动，稍后即恢复）。退出码：全部 PASS 为 0，否则为 1。
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, "..");
const UA = "LumenWorks-verify-public/1.0";
const TIMEOUT_MS = 20000;
const MAX_ATTEMPTS = 5;
const RETRY_DELAY_MS = 10000;

function arg(name, fallback) {
  const i = process.argv.indexOf("--" + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const REPO = arg("repo", "liaoyuqing/member-space-finance-receivables");
const REF = arg("ref", "main");
const OUT = arg("out", "");
const WEB = "https://github.com/" + REPO;
const API = "https://api.github.com/repos/" + REPO;

// 关键文件：页面源码、mock 数据、构建脚本、桩服务、README，逐门面点名
const KEY_FILES = [
  "README.md",
  "package.json",
  "src/pages/finance/receivables/quickFilters.ts",
  "src/pages/finance/receivables/summary.ts",
  "src/mocks/data/payment-items.json",
  "scripts/shot-quick-filters.mjs",
  "scripts/check-quick-filters.mjs",
  "mocks/payment-items-contract.mjs"
];

const CHECKS = [
  { id: "web_repo", url: WEB, expect: [200], note: "仓库网页（未登录可见）" },
  { id: "git_refs", url: WEB + ".git/info/refs?service=git-upload-pack", expect: [200], note: "匿名 git 协议取引用列表" },
  { id: "web_tree", url: WEB + "/tree/" + REF, expect: [200], note: "分支根目录页" },
  { id: "api_repo", url: API, expect: [200], note: "GitHub REST：仓库元数据（含 private=false）" },
  { id: "api_contents", url: API + "/contents", expect: [200], note: "GitHub REST：根目录条目" },
  ...KEY_FILES.map((f) => ({
    id: "web_file:" + f,
    url: WEB + "/blob/" + REF + "/" + f,
    expect: [200],
    note: "关键文件网页"
  }))
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** 匿名 GET：显式清空 Authorization / Cookie，只带 User-Agent 与 Accept。 */
async function anonymousGet(url) {
  const started = Date.now();
  const res = await fetch(url, {
    method: "GET",
    redirect: "manual",
    headers: { "User-Agent": UA, Accept: "text/html,application/json,*/*" },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const body = await res.text();
  return { status: res.status, ms: Date.now() - started, body };
}

/** 网络层错误归类成短标签，方便日志里一眼看出是超时、重置还是 DNS。 */
function errorLabel(e) {
  if (e && e.name === "TimeoutError") return "TIMEOUT";
  const code = e && e.cause && e.cause.code;
  if (code) return String(code);
  return (e && e.message) || String(e);
}

async function runCheck(check) {
  const attempts = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const r = await anonymousGet(check.url);
      attempts.push({ attempt, status: r.status, ms: r.ms, body: r.body });
      if (check.expect.includes(r.status)) break;
      // 4xx 里的 404/401/451 是确定性的（私有或不存在），重试不会变；限流 403/429 与 5xx 才重试
      // 5xx 一律可重试：GitHub 网页端在高并发下会短暂返回 503，隔十秒再取通常即恢复
      const retryable = r.status >= 500 || r.status === 403 || r.status === 429;
      if (!retryable) break;
    } catch (e) {
      attempts.push({ attempt, status: 0, ms: 0, error: errorLabel(e) });
    }
    if (attempt < MAX_ATTEMPTS) await sleep(RETRY_DELAY_MS);
  }
  const last = attempts[attempts.length - 1];
  const pass = Boolean(last && check.expect.includes(last.status));
  const verdict = pass ? "PASS" : last && last.status === 0 ? "NETWORK_ERROR" : "FAIL";
  return { ...check, pass, verdict, attempts, last };
}

function detailOf(result) {
  const last = result.last;
  if (!last) return "NO_ATTEMPT";
  if (last.status === 0) return "error=" + last.error;
  if (result.id === "api_repo") {
    try {
      const j = JSON.parse(last.body);
      if (last.status === 200) return "private=" + String(j.private) + " default_branch=" + String(j.default_branch);
      return "message=" + String(j.message || "").slice(0, 80);
    } catch {
      return "body_unparsed";
    }
  }
  if (result.id === "api_contents") {
    try {
      const j = JSON.parse(last.body);
      return Array.isArray(j) ? "entries=" + j.length : "message=" + String(j.message || "").slice(0, 80);
    } catch {
      return "body_unparsed";
    }
  }
  if (result.id === "git_refs") {
    const m = last.body.match(/([0-9a-f]{40}) refs\/heads\//);
    return m ? "refs_advertised" : "refs_missing";
  }
  // 网页类：200 时再看页面是否含登录墙标志
  if (last.status === 200) return last.body.includes("Sign in to GitHub") && !last.body.includes(REPO) ? "login_wall" : "public_page";
  return "http_" + last.status;
}

const startedAt = new Date().toISOString();
const results = [];
for (const c of CHECKS) results.push(await runCheck(c));
const finishedAt = new Date().toISOString();

const lines = [];
lines.push("# 仓库公开可读性匿名核验（无令牌、只带 User-Agent）");
lines.push("# repo=" + REPO + " ref=" + REF);
lines.push("# started=" + startedAt + " finished=" + finishedAt);
lines.push("# 重试策略：网络错误 / 5xx / 403 / 429 最多 " + MAX_ATTEMPTS + " 次，间隔 " + RETRY_DELAY_MS + "ms；404 等确定性结果不重试");
lines.push(["check", "http_status", "attempts", "verdict", "detail", "url"].join("|"));
for (const r of results) {
  lines.push(
    [r.id, String(r.last ? r.last.status : 0), String(r.attempts.length), r.verdict, detailOf(r), r.url]
      .map((v) => String(v).split("|").join("/"))
      .join("|")
  );
}
const failed = results.filter((r) => !r.pass);
lines.push("# summary|total=" + results.length + "|pass=" + (results.length - failed.length) + "|fail=" + failed.length);
lines.push("# all_pass|" + String(failed.length === 0));
const text = lines.join("\n");
process.stdout.write(text + "\n");
if (OUT) {
  const target = resolve(APP, OUT);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, "\uFEFF" + text.replace(/\n/g, "\r\n") + "\r\n", "utf8");
  process.stdout.write("written " + target + "\n");
}
if (failed.length > 0) process.exitCode = 1;
