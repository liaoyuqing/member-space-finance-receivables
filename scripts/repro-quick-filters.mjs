// 快捷筛选离线复现脚本（自包含，不依赖仓库其他模块）。
// 直接读 src/mocks/data/payment-items.json，用与服务端契约（mocks/payment-items-contract.mjs）
// 和前端展示镜像（src/pages/finance/receivables/quickFilters.ts）完全相同的三条规则计算条数与首行。
//
// 运行：node scripts/repro-quick-filters.mjs
// 输出：终端三行 + docs/checks/repro.log（机器可读，末行 all_ok|true/false）。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, "..");

// mock 数据基准日：本周一 2026-11-30，与服务端 JOB_THIS_WEEK 一致。
// 逾期 = 到期日早于今天（上海自然日）且已收小于应收，与 status 字段无关。
// 固定基准日是为了让任何时间评审都能得到同一份结果（当前即 7 / 4 / 72）。
const TODAY = "2026-11-30";
const WEEK = { from: "2026-11-30", to: "2026-12-06" };

const items = JSON.parse(
  readFileSync(join(APP, "src", "mocks", "data", "payment-items.json"), "utf8")
);

function dueThisWeek(i) {
  return i.due_date >= WEEK.from && i.due_date <= WEEK.to;
}
function isOverdue(i) {
  return i.due_date < TODAY && i.received_amount < i.receivable_amount;
}
function isPaidUninvoiced(i) {
  return i.received_amount > 0 && i.invoice_status === "uninvoiced";
}

const RULES = {
  due_this_week: { label: "本周到期", pick: dueThisWeek },
  overdue: { label: "已逾期", pick: isOverdue },
  paid_uninvoiced: { label: "已到账未开票", pick: isPaidUninvoiced }
};

// 与服务端 applySort 默认口径一致：到期日倒序，其次编号升序。
function sortRows(rows) {
  return rows.slice().sort((a, b) => {
    if (a.due_date < b.due_date) return 1;
    if (a.due_date > b.due_date) return -1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

function firstRow(rows) {
  if (!rows.length) return "(空)";
  const r = rows[0];
  return [r.enterprise_name, r.contract_no, r.period_no, r.fee_type, r.due_date,
    r.receivable_amount, r.received_amount, r.outstanding_amount].join(" ");
}

const EXPECTED = { due_this_week: 7, overdue: 4, paid_uninvoiced: 72 };

const lines = [];
lines.push("# 快捷筛选离线复现：直接读 src/mocks/data/payment-items.json，规则与服务端契约、前端镜像一致");
lines.push("# TODAY=" + TODAY + "；WEEK=" + WEEK.from + " 至 " + WEEK.to);
lines.push("# 逾期 = 到期日早于 " + TODAY + " 且 已收 < 应收（未清额大于 0）");
lines.push("# 字段：filter|label|expected|actual|first_row");

let allOk = true;
for (const [key, rule] of Object.entries(RULES)) {
  const rows = sortRows(items.filter(rule.pick));
  const actual = rows.length;
  const ok = actual === EXPECTED[key];
  if (!ok) allOk = false;
  lines.push([key, rule.label, EXPECTED[key], actual, firstRow(rows)].join("|"));
  process.stdout.write(key + " | " + rule.label + " | 期望 " + EXPECTED[key] + " | 实测 " + actual + " | " + firstRow(rows) + "\n");
}

lines.push("# all_ok|" + allOk);
mkdirSync(join(APP, "docs", "checks"), { recursive: true });
writeFileSync(join(APP, "docs", "checks", "repro.log"), "\uFEFF" + lines.join("\r\n") + "\r\n", "utf8");
process.stdout.write("# all_ok|" + allOk + "\n");
if (!allOk) process.exitCode = 1;
