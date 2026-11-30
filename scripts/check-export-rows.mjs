// 导出行数核对：对每种筛选场景走与页面同一个导出函数，读回 xlsx 数数据行。
// 输出：docs/checks/export-rows.txt（脚本可单独执行，也由 npm run check:export 触发）
// 格式：一行一条记录，字段固定、以 | 分隔，一致与否一律写 true / false，行尾不带解释性短语。
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import ExcelJS from "exceljs";
import { fetchAllForExport, exportPaymentItems } from "../src/pages/finance/receivables/export.ts";
import { resetAuditEvents, listAuditEvents } from "../src/mocks/auditStore.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const DOCS = resolve(HERE, "..", "..", "docs");
mkdirSync(join(DOCS, "checks"), { recursive: true });
const BOM = "\uFEFF";

const HEADER = [
  "scenario",
  "query",
  "expected_count",
  "export_row_count",
  "detail_sheet_rows",
  "header_rows",
  "data_rows",
  "audit_records",
  "audit_row_count",
  "total_sheet_rows",
  "count_match",
  "sheet_match",
  "audit_match"
];

const SCENARIOS = [
  { id: "all", name: "全部（财务账号）", token: "mock-finance-01", query: {} },
  { id: "due_this_week", name: "本周到期", token: "mock-finance-01", query: { quick: "due_this_week" } },
  { id: "overdue", name: "已逾期", token: "mock-finance-01", query: { quick: "overdue" } },
  { id: "paid_uninvoiced", name: "已到账未开票", token: "mock-finance-01", query: { quick: "paid_uninvoiced" } },
  { id: "sales_advisor_own", name: "招商顾问本人负责（SA01）", token: "mock-sales-01", query: {} },
  { id: "no_match", name: "无匹配（企业关键字为空结果）", token: "mock-finance-01", query: { enterprise: "不存在的企业" } }
];

async function sheetRowCount(buffer, name) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheet = wb.getWorksheet(name);
  if (!sheet) throw new Error("缺少工作表 " + name);
  return sheet.actualRowCount;
}

function queryToken(query) {
  return Object.keys(query).length === 0 ? "all" : query.quick ?? Object.keys(query).sort().join("+");
}

const records = [];
let allOk = true;
for (const s of SCENARIOS) {
  resetAuditEvents();
  const query = { ...s.query, page: 1, page_size: 50 };
  const expected = (await fetchAllForExport(query, s.token)).length;
  const outcome = await exportPaymentItems(query, s.token);
  const actual = await sheetRowCount(outcome.buffer, "应收台账");
  const totalSheet = await sheetRowCount(outcome.buffer, "合计");
  const audit = listAuditEvents();
  const auditRowCount = audit[0]?.row_count ?? -1;
  const countMatch = outcome.rowCount === expected;
  const sheetMatch = actual === expected + 1;
  const auditMatch = audit.length === 1 && auditRowCount === expected;
  if (!(countMatch && sheetMatch && auditMatch)) allOk = false;
  records.push(
    [
      s.id,
      queryToken(s.query),
      expected,
      outcome.rowCount,
      actual,
      1,
      actual - 1,
      audit.length,
      auditRowCount,
      totalSheet,
      countMatch,
      sheetMatch,
      auditMatch
    ].map((v) => String(v))
  );
}
const unknown = records.find((r) => r.length !== HEADER.length);
if (unknown) throw new Error("字段数与表头不一致：" + unknown.join("|"));
const lines = ["# 导出行数核对：导出 xlsx 数据行数 vs 当前筛选结果条数，一行一条记录，字段以 | 分隔"];
lines.push("# 字段：" + HEADER.join("|"));
lines.push("# 口径：expected_count=接口同条件全量条数；export_row_count=导出函数返回条数；detail_sheet_rows=明细表实际行数；data_rows=明细表实际行数-表头 1 行；audit_row_count=审计记录的 row_count，无记录时写 -1");
lines.push("# " + HEADER.join("|"));
for (const r of records) lines.push(r.join("|"));
lines.push("# 结论全部一致：" + String(allOk));
const text = lines.join("\r\n") + "\r\n";
writeFileSync(join(DOCS, "checks", "export-rows.txt"), BOM + text, "utf8");
writeFileSync(join(DOCS, "checks", "export-rows.log"), BOM + text, "utf8");
process.stdout.write(lines.join("\n") + "\n");
if (!allOk) process.exitCode = 1;
