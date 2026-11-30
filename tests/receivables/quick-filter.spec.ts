import { describe, expect, it } from "vitest";
import dayjs from "dayjs";
import { applyQuickFilter, thisWeekRange, QUICK_FILTERS } from "../../src/pages/finance/receivables/quickFilters";
import { summarize } from "../../src/pages/finance/receivables/summary";
import { MOCK_ALL_ITEMS } from "../../src/mocks/data";
import { mockPaymentItems } from "../../src/mocks/paymentItemsMock";

const WEEK = { from: "2026-11-30", to: "2026-12-06" };
/** 逾期口径的「今天」：Asia/Shanghai 自然日，取 mock 数据基准日 2026-11-30（周一） */
const TODAY = "2026-11-30";

describe("快捷筛选口径", () => {
  it("三个快捷项各有中文名称", () => {
    expect(QUICK_FILTERS.map((q) => q.key)).toEqual(["due_this_week", "overdue", "paid_uninvoiced"]);
    expect(QUICK_FILTERS.map((q) => q.label)).toEqual(["本周到期", "已逾期", "已到账未开票"]);
  });

  it("本周按周一至周日计算，周日当天也算在本周", () => {
    expect(thisWeekRange(dayjs("2026-11-30"))).toEqual(WEEK);
    expect(thisWeekRange(dayjs("2026-12-03"))).toEqual(WEEK);
    expect(thisWeekRange(dayjs("2026-12-06"))).toEqual(WEEK);
    expect(thisWeekRange(dayjs("2026-12-07"))).toEqual({ from: "2026-12-07", to: "2026-12-13" });
  });

  it("本周到期：到期日落在 [周一, 周日]", () => {
    const rows = applyQuickFilter(MOCK_ALL_ITEMS, "due_this_week", WEEK, TODAY);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.due_date >= WEEK.from && r.due_date <= WEEK.to).toBe(true);
    }
  });

  it("已逾期：到期日早于今天且未清额大于 0（不看 status 字段）", () => {
    const rows = applyQuickFilter(MOCK_ALL_ITEMS, "overdue", WEEK, TODAY);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.due_date < TODAY && r.outstanding_amount > 0)).toBe(true);
    // 今天到期与未来到期的分期都不算逾期
    expect(rows.some((r) => r.due_date >= TODAY)).toBe(false);
    // 当前 mock 数据里 status=overdue 的 4 条恰好就是按日期判定出的 4 条
    const byStatus = MOCK_ALL_ITEMS.filter((r) => r.status === "overdue");
    expect(rows.map((r) => r.id).sort()).toEqual(byStatus.map((r) => r.id).sort());
  });

  it("已到账未开票：已收大于 0 且未开票，收款为 0 的未开票单不混入", () => {
    const rows = applyQuickFilter(MOCK_ALL_ITEMS, "paid_uninvoiced", WEEK, TODAY);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.received_amount > 0 && r.invoice_status === "uninvoiced")).toBe(true);
    const zeroReceivedUninvoiced = MOCK_ALL_ITEMS.filter(
      (r) => r.received_amount === 0 && r.invoice_status === "uninvoiced"
    );
    expect(zeroReceivedUninvoiced.length).toBeGreaterThan(0);
    for (const r of zeroReceivedUninvoiced) expect(rows.includes(r)).toBe(false);
  });

  it.each(["due_this_week", "overdue", "paid_uninvoiced"] as const)("接口口径与纯函数口径一致：%s", (key) => {
    const res = mockPaymentItems({ quick: key, page: 1, page_size: 100 }, "mock-finance-01");
    if (res.status !== 200 || !("items" in res.body)) throw new Error("mock 请求失败");
    expect(res.body.total).toBe(applyQuickFilter(MOCK_ALL_ITEMS, key, WEEK, TODAY).length);
  });

  it("三个快捷筛选的期望条数固定为 7 / 4 / 72，且合计等于逐行求和", () => {
    const expected = { due_this_week: 7, overdue: 4, paid_uninvoiced: 72 } as const;
    for (const key of ["due_this_week", "overdue", "paid_uninvoiced"] as const) {
      const rows = applyQuickFilter(MOCK_ALL_ITEMS, key, WEEK, TODAY);
      expect(rows.length).toBe(expected[key]);
      // 合计行必须等于当前筛选结果的逐行之和（与页面合计条同一函数）
      const total = summarize(rows);
      expect(total.item_count).toBe(rows.length);
      expect(total.receivable_amount).toBe(rows.reduce((s, r) => s + r.receivable_amount, 0));
      expect(total.received_amount).toBe(rows.reduce((s, r) => s + r.received_amount, 0));
      expect(total.outstanding_amount).toBe(
        rows.reduce((s, r) => s + Math.max(0, r.receivable_amount - r.received_amount), 0)
      );
      // 接口对同一筛选条件返回的 summary 与本地逐行求和完全一致
      const res = mockPaymentItems({ quick: key, page: 1, page_size: 50 }, "mock-finance-01");
      if (res.status !== 200 || !("items" in res.body)) throw new Error("mock 请求失败");
      expect(res.body.summary).toEqual(total);
    }
  });
});
