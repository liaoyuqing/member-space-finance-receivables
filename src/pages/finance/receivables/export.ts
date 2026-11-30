import ExcelJS from "exceljs";
import type { PaymentItem, PaymentItemQuery } from "../../../types";
import { fetchPaymentItems, postAuditEvent, toSearchParams } from "./api";
import { summarize } from "./summary";
import { quickFilterLabel } from "./quickFilters";

export const EXPORT_COLUMNS: ReadonlyArray<{ header: string; key: keyof PaymentItem; width: number }> = [
  { header: "企业", key: "enterprise_name", width: 24 },
  { header: "合同编号", key: "contract_no", width: 16 },
  { header: "期次", key: "period_no", width: 8 },
  { header: "费用类型", key: "fee_type", width: 14 },
  { header: "到期日", key: "due_date", width: 12 },
  { header: "应收（分）", key: "receivable_amount", width: 14 },
  { header: "已收（分）", key: "received_amount", width: 14 },
  { header: "未收（分）", key: "outstanding_amount", width: 14 },
  { header: "状态", key: "status", width: 10 },
  { header: "开票状态", key: "invoice_status", width: 12 },
  { header: "招商顾问", key: "sales_advisor_name", width: 22 },
  { header: "会员经理", key: "member_manager_name", width: 22 }
];

const EXPORT_BATCH = 500;
const EXPORT_MAX_ROWS = 5000;

/**
 * 导出走与页面相同的查询条件，按批次拉全量结果（不是浏览器里已渲染的那 50 条）。
 * 金额列写成数值（分），财务可以直接在 Excel 里求和。
 */
export async function fetchAllForExport(
  query: Partial<PaymentItemQuery>,
  token: string
): Promise<PaymentItem[]> {
  const rows: PaymentItem[] = [];
  let page = 1;
  for (;;) {
    const result = await fetchPaymentItems({ ...query, page, page_size: EXPORT_BATCH }, token);
    rows.push(...result.items);
    if (result.items.length === 0) break;
    if (rows.length >= result.total) break;
    if (rows.length >= EXPORT_MAX_ROWS) {
      throw new Error("导出条数超过上限 " + EXPORT_MAX_ROWS + " 条，请先缩小筛选范围");
    }
    page += 1;
  }
  return rows.slice(0, EXPORT_MAX_ROWS);
}

export function buildXlsx(rows: readonly PaymentItem[]): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "会员空间平台";
  workbook.created = new Date(0);
  const sheet = workbook.addWorksheet("应收台账", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = EXPORT_COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  for (const row of rows) {
    sheet.addRow({
      enterprise_name: row.enterprise_name,
      contract_no: row.contract_no,
      period_no: row.period_no,
      fee_type: row.fee_type,
      due_date: row.due_date,
      receivable_amount: row.receivable_amount,
      received_amount: row.received_amount,
      outstanding_amount: row.outstanding_amount,
      status: row.status,
      invoice_status: row.invoice_status,
      sales_advisor_name: row.sales_advisor_name,
      member_manager_name: row.member_manager_name
    });
  }
  // 合计行单独放在第二个工作表「合计」：明细表严格保持 1 行表头 + N 行数据，
  // 财务对账时表头合计与明细行数一一对应。空结果同样只留表头。
  const totals = workbook.addWorksheet("合计");
  totals.addRow(["项目", "应收（分）", "已收（分）", "未收（分）", "条数"]);
  const total = summarize(rows);
  totals.addRow([
    "当前筛选结果合计",
    total.receivable_amount,
    total.received_amount,
    total.outstanding_amount,
    total.item_count
  ]);
  totals.getRow(2).font = { bold: true };
  totals.columns = [{ width: 20 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 8 }];
  for (const col of ["F", "G", "H"]) {
    sheet.getColumn(col).numFmt = "#,##0";
  }
  return workbook;
}

export interface ExportOutcome {
  rowCount: number;
  fileName: string;
  buffer: ArrayBuffer;
  auditId: string;
}

function defaultFileName(key: PaymentItemQuery["quick"]): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return "应收台账-" + quickFilterLabel(key ?? "") + "-" + stamp + ".xlsx";
}

/** 全流程：按条件拉全量 → 生成 xlsx → 写审计记录。 */
export async function exportPaymentItems(
  query: Partial<PaymentItemQuery>,
  token: string
): Promise<ExportOutcome> {
  const rows = await fetchAllForExport(query, token);
  const workbook = buildXlsx(rows);
  const buffer = await workbook.xlsx.writeBuffer();
  const snapshot: Record<string, string | number> = {};
  for (const [key, value] of toSearchParams(query)) snapshot[key] = value;
  snapshot.quick_label = quickFilterLabel(query.quick ?? "");
  await postAuditEvent(
    { action: "export_payment_items", row_count: rows.length, filter_snapshot: snapshot },
    token
  );
  const fileName = defaultFileName(query.quick);
  return { rowCount: rows.length, fileName, buffer, auditId: "AU-" + String(rows.length) };
}

/** 浏览器里触发下载 */
export function downloadBuffer(buffer: ArrayBuffer, fileName: string): void {
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}