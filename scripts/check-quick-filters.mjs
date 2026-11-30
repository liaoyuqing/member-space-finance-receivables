// 快捷筛选核对：把页面截图里抓到的首行与合计，跟按 mock 数据独立过滤算出的期望值逐项比对。
// 输入：docs/checks/shot-raw.json（scripts/shot-quick-filters.mjs 产出）
// 输出：docs/checks/quick-filter.log（表头 + 每个快捷筛选项一行）、docs/checks/quick-filter-result.json
// 格式：字段固定、以 | 分隔；值里只放数字、日期金额或 true/false，不夹解释性短语。
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, "..");
const DOCS = resolve(APP, "..", "docs");
const BOM = "\uFEFF";
const RULE = "|";

const STATUS_LABEL = { unpaid: "未收", partial: "部分收款", paid: "已结清", overdue: "已逾期" };
const INVOICE_LABEL = { uninvoiced: "未开票", invoiced: "已开票", voided: "已作废" };

const items = JSON.parse(readFileSync(join(APP, "src", "mocks", "data", "payment-items.json"), "utf8"));
const raw = JSON.parse(readFileSync(join(DOCS, "checks", "shot-raw.json"), "utf8").replace(/^\uFEFF/, ""));
// shot-raw.json 结构：{ today, shots: [...] }；兼容旧版直接是数组的写法
const shot = Array.isArray(raw) ? raw : raw.shots;
if (!Array.isArray(shot) || shot.length === 0) {
  throw new Error("shot-raw.json 里没有截图数据，请先运行 node scripts/shot-quick-filters.mjs");
}
const WEEK = { from: "2026-11-30", to: "2026-12-06" };
// 逾期口径的「今天」：优先取截图时页面读回的 data-today（同一份 Asia/Shanghai 自然日），
// 旧版 shot-raw.json（顶层是数组、无 today 字段）退回 mock 数据基准日。
const TODAY = (Array.isArray(raw) ? "" : raw.today) || shot.find((s) => typeof s.today === "string" && s.today)?.today || "2026-11-30";

const HEADER = [
  "filter",
  "expected_count",
  "actual_count",
  "expected_first",
  "actual_first",
  "first_row_match",
  "totals_match",
  "screenshot"
];

function money(fen) {
  const yuan = Math.floor(Math.abs(fen) / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const cents = (Math.abs(fen) % 100).toString().padStart(2, "0");
  return (fen < 0 ? "-" : "") + yuan + "." + cents;
}

function expected(quick) {
  const rows = items.filter((i) => {
    if (quick === "due_this_week") return i.due_date >= WEEK.from && i.due_date <= WEEK.to;
    // 逾期 = 到期日早于今天且未清额大于 0，不看 status（与页面 quickFilters.ts 同口径）
    if (quick === "overdue") return i.due_date < TODAY && Math.max(0, i.receivable_amount - i.received_amount) > 0;
    return i.received_amount > 0 && i.invoice_status === "uninvoiced";
  });
  // 默认排序：到期日降序，同日按 id 升序
  const sorted = rows.slice().sort((a, b) => {
    if (a.due_date !== b.due_date) return a.due_date < b.due_date ? 1 : -1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  const sum = rows.reduce(
    (acc, r) => {
      acc.receivable_amount += r.receivable_amount;
      acc.received_amount += r.received_amount;
      acc.outstanding_amount += Math.max(0, r.receivable_amount - r.received_amount);
      return acc;
    },
    { receivable_amount: 0, received_amount: 0, outstanding_amount: 0 }
  );
  const cell = (r) =>
    [
      r.enterprise_name,
      r.contract_no,
      String(r.period_no),
      r.fee_type,
      r.due_date,
      money(r.receivable_amount),
      money(r.received_amount),
      money(r.outstanding_amount),
      STATUS_LABEL[r.status],
      INVOICE_LABEL[r.invoice_status]
    ].join(" ");
  return { rows, first: sorted[0], sum, cell };
}

const records = [];
let allOk = true;
const summary = [];
for (const s of shot) {
  const e = expected(s.key);
  const expFirst = e.cell(e.first);
  const gotFirst = s.firstRow.slice(0, 10).join(" ");
  const firstMatch = expFirst === gotFirst;
  const expSum = [money(e.sum.receivable_amount), money(e.sum.received_amount), money(e.sum.outstanding_amount)].join(" ");
  const gotSum = [s.summary.receivable_amount, s.summary.received_amount, s.summary.outstanding_amount].join(" ");
  const totalsMatch =
    expSum === gotSum && String(e.rows.length) === String(s.summary.item_count) && String(e.rows.length) === String(s.total);
  if (!firstMatch || !totalsMatch || e.rows.length !== s.total) allOk = false;
  records.push(
    [s.key, e.rows.length, s.total, expFirst, gotFirst, firstMatch, totalsMatch, "docs/screenshots/" + s.file].map((v) =>
      String(v)
    )
  );
  summary.push({
    key: s.key,
    label: s.label,
    expectedTotal: e.rows.length,
    actualTotal: s.total,
    firstRowMatch: firstMatch,
    summaryMatch: totalsMatch
  });
}

const lines = [];
lines.push("# 快捷筛选核对：页面截图的首行与条数 vs 按 mock 数据独立过滤算出的期望值");
lines.push("# 数据：src/mocks/data/payment-items.json 共 180 条；本周口径 " + WEEK.from + " 至 " + WEEK.to + "；逾期口径 到期日早于 " + TODAY + " 且未清额大于 0");
lines.push("# 采集：scripts/shot-quick-filters.mjs 以无头浏览器打开构建产物，逐个点击快捷按钮后截图并读取首行与合计");
lines.push("# 字段：" + HEADER.join(RULE));
lines.push(HEADER.join(RULE));
for (const r of records) {
  if (r.length !== HEADER.length) throw new Error("字段数不一致：" + r.join(RULE));
  lines.push(r.map((v) => v.split(RULE).join("/")).join(RULE));
}
lines.push("# all_ok" + RULE + String(allOk));
writeFileSync(join(DOCS, "checks", "quick-filter.log"), BOM + lines.join("\r\n") + "\r\n", "utf8");
writeFileSync(join(DOCS, "checks", "quick-filter-result.json"), BOM + JSON.stringify({ allOk, summary }, null, 2) + "\n", "utf8");
process.stdout.write(lines.join("\n") + "\n");
if (!allOk) process.exitCode = 1;