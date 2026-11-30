import { describe, expect, it, beforeEach } from "vitest";
import ExcelJS from "exceljs";
import { buildXlsx, exportPaymentItems, EXPORT_COLUMNS, fetchAllForExport } from "../../src/pages/finance/receivables/export";
import { listAuditEvents, resetAuditEvents } from "../../src/mocks/auditStore";
import { MOCK_ALL_ITEMS } from "../../src/mocks/data";

async function readBack(buffer: ArrayBuffer): Promise<ExcelJS.Worksheet> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheet = wb.getWorksheet("应收台账");
  if (!sheet) throw new Error("缺少工作表 应收台账");
  return sheet;
}

beforeEach(() => resetAuditEvents());

describe("导出 xlsx：行数等于筛选结果总数", () => {
  it("财务全量：筛选 180 条，工作表数据区 180 行 + 表头 = actualRowCount 181", async () => {
    const outcome = await exportPaymentItems({ page: 1, page_size: 50 }, "mock-finance-01");
    const sheet = await readBack(outcome.buffer);
    expect(outcome.rowCount).toBe(180);
    expect(sheet.actualRowCount).toBe(180 + 1);
    expect(sheet.getRow(1).cellCount).toBe(EXPORT_COLUMNS.length);
  });

  it("招商顾问：只导出本人负责的企业分期，行数 = 本人条数", async () => {
    const outcome = await exportPaymentItems({ page: 1, page_size: 50 }, "mock-sales-01");
    const sheet = await readBack(outcome.buffer);
    const own = MOCK_ALL_ITEMS.filter((i) => i.sales_advisor_id === "SA01");
    expect(outcome.rowCount).toBe(own.length);
    expect(sheet.actualRowCount).toBe(own.length + 1);
    const others = MOCK_ALL_ITEMS.filter((i) => i.sales_advisor_id !== "SA01");
    const contractNos = new Set<string>();
    for (let r = 2; r <= sheet.actualRowCount; r += 1) contractNos.add(String(sheet.getRow(r).getCell(2).value));
    for (const o of others) expect(contractNos.has(o.contract_no)).toBe(false);
  });

  it("筛选结果为 0 条时仍生成表头，actualRowCount 为 1", async () => {
    const outcome = await exportPaymentItems(
      { enterprise: "不存在的企业名称", page: 1, page_size: 50 },
      "mock-finance-01"
    );
    const sheet = await readBack(outcome.buffer);
    expect(outcome.rowCount).toBe(0);
    expect(sheet.actualRowCount).toBe(1);
    expect(listAuditEvents()).toHaveLength(1);
    expect(listAuditEvents()[0].row_count).toBe(0);
  });

  it("快捷筛选：导出条数等于当前筛选结果总数", async () => {
    for (const quick of ["due_this_week", "overdue", "paid_uninvoiced"] as const) {
      resetAuditEvents();
      const outcome = await exportPaymentItems({ quick, page: 1, page_size: 50 }, "mock-finance-01");
      const sheet = await readBack(outcome.buffer);
      const total = (await fetchAllForExport({ quick, page: 1, page_size: 50 }, "mock-finance-01")).length;
      expect(outcome.rowCount).toBe(total);
      expect(sheet.actualRowCount).toBe(total + 1);
    }
  });

  it("金额列写成数值（分），不是文本", async () => {
    const outcome = await exportPaymentItems({ quick: "overdue", page: 1, page_size: 50 }, "mock-finance-01");
    const sheet = await readBack(outcome.buffer);
    for (let r = 2; r <= sheet.actualRowCount; r += 1) {
      for (const col of [6, 7, 8]) {
        const cell = sheet.getRow(r).getCell(col);
        expect(cell.type, "第 " + r + " 行第 " + col + " 列应为数值").toBe(ExcelJS.ValueType.Number);
      }
    }
    const first = sheet.getRow(2);
    const overdueFirst = (
      await fetchAllForExport({ quick: "overdue", page: 1, page_size: 50 }, "mock-finance-01")
    )[0];
    expect(first.getCell(2).value).toBe(overdueFirst.contract_no);
    expect(first.getCell(6).value).toBe(overdueFirst.receivable_amount);
    expect(first.getCell(8).value).toBe(overdueFirst.outstanding_amount);
  });

  it("导出后写入审计记录 export_payment_items", async () => {
    await exportPaymentItems({ quick: "paid_uninvoiced", page: 1, page_size: 50 }, "mock-finance-01");
    const events = listAuditEvents();
    expect(events).toHaveLength(1);
    expect(events[0].action).toBe("export_payment_items");
    expect(events[0].row_count).toBeGreaterThan(0);
    expect(events[0].filter_snapshot.quick).toBe("paid_uninvoiced");
  });

  it("buildXlsx 明细表行数 = 行集合大小 + 表头；合计工作表数值等于逐行之和", async () => {
    const rows = MOCK_ALL_ITEMS.slice(0, 7);
    const wb = buildXlsx(rows);
    const buffer = await wb.xlsx.writeBuffer();
    const sheet = await readBack(buffer);
    expect(sheet.actualRowCount).toBe(7 + 1);
    const back = new ExcelJS.Workbook();
    await back.xlsx.load(buffer);
    const totals = back.getWorksheet("合计");
    if (!totals) throw new Error("缺少工作表 合计");
    expect(totals.getRow(2).getCell(2).value).toBe(rows.reduce((s, r) => s + r.receivable_amount, 0));
    expect(totals.getRow(2).getCell(5).value).toBe(7);
  });
});
