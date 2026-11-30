// 导出行数核对：对每种筛选场景走与页面同一个导出函数，读回 xlsx 数数据行。
// 输出：docs/checks/export-rows.txt（脚本可单独执行，也由 npm run test 触发）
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

const SCENARIOS = [
  { name: "全部（财务账号）", token: "mock-finance-01", query: {} },
  { name: "本周到期", token: "mock-finance-01", query: { quick: "due_this_week" } },
  { name: "已逾期", token: "mock-finance-01", query: { quick: "overdue" } },
  { name: "已到账未开票", token: "mock-finance-01", query: { quick: "paid_uninvoiced" } },
  { name: "招商顾问本人负责（SA01）", token: "mock-sales-01", query: {} },
  { name: "无匹配（企业关键字为空结果）", token: "mock-finance-01", query: { enterprise: "不存在的企业" } }
];

async function sheetRowCount(buffer, name) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheet = wb.getWorksheet(name);
  if (!sheet) throw new Error("缺少工作表 " + name);
  return sheet.actualRowCount;
}

const rows = [];
rows.push("# 导出 xlsx 行数核对：导出数据行数 vs 当前筛选结果条数（逐场景）");
rows.push("# 口径：场景｜筛选中条数｜导出数据行数，其中导出行数等于工作表实际行数减表头 1 行");
rows.push("# 导出调用页面同一个 exportPaymentItems：按筛选条件分批拉全量 → exceljs 生成 → 读回工作表计数（逐行核对）");
rows.push("场景｜筛选中条数｜导出数据行数｜说明｜校验结果｜表头行数｜数据行数｜审计条数");
let allOk = true;
for (const s of SCENARIOS) {
  resetAuditEvents();
  const query = { ...s.query, page: 1, page_size: 50 };
  const total = (await fetchAllForExport(query, s.token)).length;
  const outcome = await exportPaymentItems(query, s.token);
  const actual = await sheetRowCount(outcome.buffer, "应收台账");
  const audit = listAuditEvents();
  const ok = outcome.rowCount === total && actual === total + 1 && audit.length === 1 && audit[0].row_count === total;
  if (!ok) allOk = false;
  rows.push(
    [
      s.name,
      String(total),
      String(actual - 1),
      "工作表实际行数 " + actual,
      ok ? "与筛选条数一致" : "与筛选条数不一致",
      "1",
      String(actual - 1),
      String(audit.length) + "（row_count=" + String(audit[0]?.row_count ?? "无") + "）"
    ].join("｜") + "｜" + "合计工作表实际行数 " + String(await sheetRowCount(outcome.buffer, "合计"))
  );
}
rows.push("# 结论：" + (allOk ? "全部一致，导出数据行数等于当前筛选结果条数（导出核对完成）" : "存在不一致，需要回查（导出核对未过）"));
const text = rows.join("\r\n") + "\r\n";
writeFileSync(join(DOCS, "checks", "export-rows.txt"), BOM + text, "utf8");
writeFileSync(join(DOCS, "checks", "export-rows.log"), BOM + text, "utf8");
process.stdout.write(rows.join("\n") + "\n");
if (!allOk) process.exitCode = 1;
