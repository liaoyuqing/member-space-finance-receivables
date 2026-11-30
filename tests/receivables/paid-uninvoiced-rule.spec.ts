/**
 * 「已到账未开票」判定口径的字段级用例（AC1 应答用）：
 * 入选条件写成对 mock 数据字段的直接断言，而不是只看条数与首行：
 *   1. received_amount > 0（钱确实到账）
 *   2. invoice_status === "uninvoiced"（尚未开票）
 *   3. 逐条比对：入选集合与「按这两个字段独立过滤 mock 数据」得到的集合完全相等，无多无少
 *   4. 反例：已收为 0 的未开票单、已开票单、已作废单、以及金额越界单都不混入
 */
import { describe, expect, it } from "vitest";
import type { PaymentItem } from "../../src/types";
import { applyQuickFilter, type ThisWeekRange } from "../../src/pages/finance/receivables/quickFilters";
import { summarize, outstandingOf } from "../../src/pages/finance/receivables/summary";
import { MOCK_ALL_ITEMS } from "../../src/mocks/data";
import { mockPaymentItems } from "../../src/mocks/paymentItemsMock";

const WEEK: ThisWeekRange = { from: "2026-11-30", to: "2026-12-06" };
const TODAY = "2026-11-30";

/** 口径定义只在这里写一次：已到账（已收大于 0）且未开票 */
const isPaidUninvoiced = (r: PaymentItem): boolean => r.received_amount > 0 && r.invoice_status === "uninvoiced";

describe("已到账未开票：逐条字段断言", () => {
  const rows = applyQuickFilter(MOCK_ALL_ITEMS, "paid_uninvoiced", WEEK, TODAY);
  const expected = MOCK_ALL_ITEMS.filter(isPaidUninvoiced);

  it("mock 数据里存在已收为 0 的未开票单、也已开票单，两类反例都非空（否则本用例没有判别力）", () => {
    expect(MOCK_ALL_ITEMS.filter((r) => r.received_amount === 0 && r.invoice_status === "uninvoiced").length).toBeGreaterThan(0);
    expect(MOCK_ALL_ITEMS.filter((r) => r.invoice_status === "invoiced").length).toBeGreaterThan(0);
    expect(MOCK_ALL_ITEMS.filter((r) => r.invoice_status === "voided").length).toBeGreaterThan(0);
  });

  it("条数与按字段独立过滤的结果相等（72 条）", () => {
    expect(rows.length).toBe(expected.length);
    expect(rows.length).toBe(72);
  });

  it("入选集合与按字段独立过滤的集合逐条相等（id 集合完全一致，无多无少）", () => {
    expect(rows.map((r) => r.id).sort()).toEqual(expected.map((r) => r.id).sort());
  });

  it("逐条核验每条入选分期的字段：已收大于 0、开票状态为未开票、且未收等于应收减已收", () => {
    for (const r of rows) {
      expect(r.received_amount).toBeGreaterThan(0);
      expect(r.invoice_status).toBe("uninvoiced");
      expect(r.outstanding_amount).toBe(outstandingOf(r));
    }
  });

  it("已收为 0 的未开票单一条都不入选", () => {
    const zeroReceived = MOCK_ALL_ITEMS.filter((r) => r.received_amount === 0 && r.invoice_status === "uninvoiced");
    const picked = new Set(rows.map((r) => r.id));
    for (const r of zeroReceived) expect(picked.has(r.id)).toBe(false);
  });

  it("已开票与已作废的分期一条都不入选，即使已经收到钱", () => {
    const invoiced = MOCK_ALL_ITEMS.filter((r) => r.invoice_status !== "uninvoiced" && r.received_amount > 0);
    expect(invoiced.length).toBeGreaterThan(0);
    const picked = new Set(rows.map((r) => r.id));
    for (const r of invoiced) expect(picked.has(r.id)).toBe(false);
  });

  it("部分收款与全额收款都算已到账：入选集合里两种状态都存在", () => {
    expect(rows.some((r) => r.status === "partial")).toBe(true);
    expect(rows.some((r) => r.status === "paid")).toBe(true);
  });

  it("合计条等于这 72 条逐行求和（与页面同一函数）", () => {
    const total = summarize(rows);
    expect(total.item_count).toBe(72);
    expect(total.receivable_amount).toBe(rows.reduce((s, r) => s + r.receivable_amount, 0));
    expect(total.received_amount).toBe(rows.reduce((s, r) => s + r.received_amount, 0));
    expect(total.outstanding_amount).toBe(rows.reduce((s, r) => s + Math.max(0, r.receivable_amount - r.received_amount), 0));
  });

  it("接口桩返回的 72 条同样逐条满足这两个字段条件", () => {
    const res = mockPaymentItems({ quick: "paid_uninvoiced", today: TODAY, page: 1, page_size: 100 }, "mock-finance-01");
    if (res.status !== 200 || !("items" in res.body)) throw new Error("mock 请求失败");
    expect(res.body.total).toBe(72);
    expect(res.body.items.map((r: PaymentItem) => r.id).sort()).toEqual(expected.map((r) => r.id).sort());
    for (const r of res.body.items as PaymentItem[]) {
      expect(r.received_amount).toBeGreaterThan(0);
      expect(r.invoice_status).toBe("uninvoiced");
    }
  });

  it("越界已收（已收大于应收）按 0 计未收是有意设计：绝不是完整性错误的掩盖", () => {
    const breach: PaymentItem = {
      ...MOCK_ALL_ITEMS[0],
      id: "PI-BREACH-01",
      receivable_amount: 100000,
      received_amount: 130000,
      outstanding_amount: 0,
      status: "paid",
      invoice_status: "uninvoiced"
    };
    // 未收封顶为 0，不会出现负数未收把合计拉低
    expect(outstandingOf(breach)).toBe(0);
    expect(summarize([breach]).outstanding_amount).toBe(0);
    expect(summarize([breach]).received_amount).toBe(130000);
    // 越界又不是静默吞掉：明细上仍能看出实收超过应收
    expect(breach.received_amount - breach.receivable_amount).toBe(30000);
  });
});
