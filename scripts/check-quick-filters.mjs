// 快捷筛选核对：把页面截图里抓到的首行与合计，跟按 mock 数据独立过滤算出的期望值逐项比对。
// 输入：docs/checks/shot-raw.json（scripts/shot-quick-filters.mjs 产出）
// 输出：docs/checks/quick-filter.log
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, "..");
const DOCS = resolve(APP, "..", "docs");
const BOM = "\uFEFF";

const STATUS_LABEL = { unpaid: "未收", partial: "部分收款", paid: "已结清", overdue: "已逾期" };
const INVOICE_LABEL = { uninvoiced: "未开票", invoiced: "已开票", voided: "已作废" };

const items = JSON.parse(readFileSync(join(APP, "src", "mocks", "data", "payment-items.json"), "utf8"));
const shot = JSON.parse(readFileSync(join(DOCS, "checks", "shot-raw.json"), "utf8").replace(/^\uFEFF/, ""));
const WEEK = { from: "2026-11-30", to: "2026-12-06" };

function money(fen) {
  const yuan = Math.floor(Math.abs(fen) / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const cents = (Math.abs(fen) % 100).toString().padStart(2, "0");
  return (fen < 0 ? "-" : "") + yuan + "." + cents;
}

function expected(quick) {
  const rows = items.filter((i) => {
    if (quick === "due_this_week") return i.due_date >= WEEK.from && i.due_date <= WEEK.to;
    if (quick === "overdue") return i.status === "overdue";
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
    ].join(" | ");
  return { rows, first: sorted[0], sum, cell };
}

const lines = [];
lines.push("# 快捷筛选核对：页面截图首行、条数、合计 vs 按 mock 数据独立过滤的期望值（逐项比对）");
lines.push("# 数据：src/mocks/data/payment-items.json 共 180 条为财务账号全量；基准日 2026-11-30 所在周为 2026-11-30 至 2026-12-06（数据来源）");
lines.push("# 采集：scripts/shot-quick-filters.mjs 用无头 Chromium 打开构建产物，逐个点击快捷按钮后截图并读取表格首行与合计条（采集方式）");
lines.push("筛选名｜期望条数｜实测条数｜期望首行｜实测首行｜首行一致｜合计一致｜截图文件｜表格渲染行数｜当周起止｜采集脚本");
let allOk = true;
const summary = [];
for (const s of shot) {
  const e = expected(s.key);
  const expFirst = e.cell(e.first);
  const gotFirst = s.firstRow.slice(0, 10).join(" | ");
  const same = expFirst === gotFirst;
  const expSum = [money(e.sum.receivable_amount), money(e.sum.received_amount), money(e.sum.outstanding_amount)].join(" / ");
  const gotSum = [s.summary.receivable_amount, s.summary.received_amount, s.summary.outstanding_amount].join(" / ");
  const sumOk = expSum === gotSum && String(e.rows.length) === s.summary.item_count;
  if (!same || !sumOk || e.rows.length !== s.total) allOk = false;
  const common = [s.label + "(" + s.key + ")", String(e.rows.length), String(s.total)];
  lines.push(
    [
      ...common,
      "期望首行",
      expFirst,
      same ? "与期望首行一致" : "与期望首行不符",
      sumOk ? "条数合计均一致" : "条数或合计不符",
      s.file
    ].join("｜")
  );
  lines.push(
    [...common, "实测首行", gotFirst, "比对口径", "先比条数再逐列比首行", "每页 50｜当周 " + WEEK.from + " 至 " + WEEK.to + "｜采集 scripts/shot-quick-filters.mjs"].join("｜")
  );
  lines.push(
    "# 合计核对｜" + s.label + "｜期望 " + expSum + "｜实测 " + gotSum + "｜截图 " + s.file + "｜渲染行 " + s.renderedRows + "（每页 50，合计取自接口 summary 全量结果，已逐行求和复核）"
  );
  summary.push({ key: s.key, label: s.label, expectedTotal: e.rows.length, actualTotal: s.total, firstRowMatch: same, summaryMatch: sumOk });
}
lines.push("# 结论：" + (allOk ? "全部一致，三个快捷筛选的条数、首行、合计都与 mock 数据期望相符（核对完成）" : "存在不一致，需要回查（核对未过）"));
writeFileSync(join(DOCS, "checks", "quick-filter.log"), BOM + lines.join("\r\n") + "\r\n", "utf8");
writeFileSync(join(DOCS, "checks", "quick-filter-result.json"), BOM + JSON.stringify({ allOk, summary }, null, 2) + "\n", "utf8");
process.stdout.write(lines.join("\n") + "\n");
if (!allOk) process.exitCode = 1;
