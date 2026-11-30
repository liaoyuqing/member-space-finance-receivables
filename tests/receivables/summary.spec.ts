import { describe, expect, it } from "vitest";
import type { PaymentItem } from "../../src/types";
import { outstandingOf, summarize } from "../../src/pages/finance/receivables/summary";
import { formatFen } from "../../src/utils/money";
import { MOCK_ALL_ITEMS } from "../../src/mocks/data";
import { mockPaymentItems } from "../../src/mocks/paymentItemsMock";
import { applyQuickFilter } from "../../src/pages/finance/receivables/quickFilters";

// 逾期口径的自然日：与 mock 数据基准日一致（2026-11-30，周一）
const TODAY = "2026-11-30";

function item(partial: Partial<PaymentItem>): PaymentItem {
  const receivable = partial.receivable_amount ?? 100000;
  const received = partial.received_amount ?? 0;
  return {
    id: "PI-T",
    org_id: "ORG-MEMBERSPACE",
    site_id: "SITE-01",
    enterprise_name: "星河智造研发中心",
    contract_no: "HT-2026-0001",
    period_no: 1,
    fee_type: "场地租金",
    due_date: "2026-12-02",
    receivable_amount: receivable,
    received_amount: received,
    outstanding_amount: receivable - received,
    status: "unpaid",
    invoice_status: "uninvoiced",
    sales_advisor_id: "SA01",
    sales_advisor_name: "招商顾问 · 陈立在",
    member_manager_id: "MM01",
    member_manager_name: "会员经理 · 顾青汀",
    floor: "12F",
    created_at: "2026-01-05T02:00:00Z",
    updated_at: "2026-11-28T02:00:00Z",
    ...partial
  };
}

/** 六组用例数据：单条、多条、含全额收款、含越界收款、空结果、大数据量 */
const GROUPS: Record<string, PaymentItem[]> = {
  单条: [item({ id: "G1-1", receivable_amount: 120000, received_amount: 20000 })],
  三条混合: [
    item({ id: "G2-1", receivable_amount: 260000, received_amount: 0 }),
    item({ id: "G2-2", receivable_amount: 305000, received_amount: 305000 }),
    item({ id: "G2-3", receivable_amount: 98000, received_amount: 35500 })
  ],
  全额收款: [
    item({ id: "G3-1", receivable_amount: 450000, received_amount: 450000 }),
    item({ id: "G3-2", receivable_amount: 180000, received_amount: 180000 })
  ],
  越界收款: [
    item({ id: "G4-1", receivable_amount: 180000, received_amount: 200000 }),
    item({ id: "G4-2", receivable_amount: 260000, received_amount: 26000 })
  ],
  空结果: [],
  大数据量: MOCK_ALL_ITEMS.slice()
};

describe("合计行：对全量筛选结果逐行求和", () => {
  it.each(Object.keys(GROUPS))("分组[%s]：三列合计等于逐行之和", (group) => {
    const rows = GROUPS[group];
    const total = summarize(rows);
    expect(total.receivable_amount).toBe(rows.reduce((s, r) => s + r.receivable_amount, 0));
    expect(total.received_amount).toBe(rows.reduce((s, r) => s + r.received_amount, 0));
    expect(total.outstanding_amount).toBe(
      rows.reduce((s, r) => s + Math.max(0, r.receivable_amount - r.received_amount), 0)
    );
    expect(total.item_count).toBe(rows.length);
  });

  it("空结果时三个合计都是 0，不出现 NaN", () => {
    const total = summarize([]);
    expect(total).toEqual({ receivable_amount: 0, received_amount: 0, outstanding_amount: 0, item_count: 0 });
    expect(Number.isNaN(total.receivable_amount)).toBe(false);
    expect(formatFen(total.receivable_amount)).toBe("0.00");
  });

  it("越界收款（已收大于应收）按 0 计未收", () => {
    expect(outstandingOf(item({ receivable_amount: 180000, received_amount: 200000 }))).toBe(0);
  });

  it("合计与页面分页无关：整表合计等于按页取回的各页之和", () => {
    const all = MOCK_ALL_ITEMS;
    const whole = summarize(all);
    const pages: PaymentItem[] = [];
    for (let page = 1; page <= 4; page += 1) {
      const res = mockPaymentItems({ page, page_size: 50 }, "mock-finance-01");
      if (res.status !== 200 || !("items" in res.body)) throw new Error("mock 请求失败");
      pages.push(...res.body.items);
      // 接口返回的合计始终是全量筛选结果，不随页码变小
      expect(res.body.summary).toEqual(whole);
    }
    expect(pages).toHaveLength(180);
    expect(summarize(pages)).toEqual(whole);
  });

  it("快捷筛选结果上的合计等于逐行求和", () => {
    const week = { from: "2026-11-30", to: "2026-12-06" };
    for (const quick of ["due_this_week", "overdue", "paid_uninvoiced"] as const) {
      const rows = applyQuickFilter(MOCK_ALL_ITEMS, quick, week, TODAY);
      const res = mockPaymentItems({ quick, page: 1, page_size: 50 }, "mock-finance-01");
      if (res.status !== 200 || !("items" in res.body)) throw new Error("mock 请求失败");
      expect(res.body.summary).toEqual(summarize(rows));
    }
  });
});

describe("千分位与金额格式", () => {
  it("formatFen 输出千分位两位小数", () => {
    expect(formatFen(0)).toBe("0.00");
    expect(formatFen(2480000)).toBe("24,800.00");
    expect(formatFen(43170000)).toBe("431,700.00");
    expect(formatFen(123456789)).toBe("1,234,567.89");
    expect(formatFen(5)).toBe("0.05");
  });

  it("模拟用户看到的合计条文本", () => {
    const rows = GROUPS["三条混合"];
    const total = summarize(rows);
    expect(formatFen(total.receivable_amount)).toBe("6,630.00");
    expect(formatFen(total.received_amount)).toBe("3,405.00");
    expect(formatFen(total.outstanding_amount)).toBe("3,225.00");
  });
});
