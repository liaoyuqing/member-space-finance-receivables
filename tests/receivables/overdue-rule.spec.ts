/**
 * 「已逾期」判定口径的边界用例（AC1 的判定规则，不依赖 mock 数据）：
 * 逾期 = 到期日早于今天（Asia/Shanghai 自然日）且未清额大于 0，与 status 字段无关。
 * 抽样覆盖：状态仍为 unpaid 的过期分期必须被选中；今天到期、未来到期、已结清、已收满但状态未改都不算逾期。
 */
import { describe, expect, it } from "vitest";
import type { PaymentItem } from "../../src/types";
import {
  applyQuickFilter,
  overdueIsOf,
  todayInShanghai,
  type ThisWeekRange
} from "../../src/pages/finance/receivables/quickFilters";
import { mockPaymentItems } from "../../src/mocks/paymentItemsMock";
import { MOCK_ALL_ITEMS } from "../../src/mocks/data";
import {
  ALL_ITEMS,
  applyFilter,
  findAccount,
  handlePaymentItems,
  parseQuery,
  toAuthContext
} from "../../mocks/payment-items-contract.mjs";
const WEEK: ThisWeekRange = { from: "2026-11-30", to: "2026-12-06" };
const TODAY = "2026-11-30";

function makeItem(partial: Partial<PaymentItem> & { id: string }): PaymentItem {
  const receivable = partial.receivable_amount ?? 100000;
  const received = partial.received_amount ?? 0;
  return {
    org_id: "ORG-T",
    site_id: "SITE-T",
    enterprise_name: "口径样例企业",
    contract_no: "HT-2099-0001",
    period_no: 1,
    fee_type: "场地租金",
    due_date: "2026-11-20",
    receivable_amount: receivable,
    received_amount: received,
    outstanding_amount: Math.max(0, receivable - received),
    status: "unpaid",
    invoice_status: "uninvoiced",
    sales_advisor_id: "SA01",
    sales_advisor_name: "招商顾问 A",
    member_manager_id: "MM01",
    member_manager_name: "会员经理 A",
    floor: "12F",
    created_at: "2026-10-01",
    updated_at: "2026-10-01",
    ...partial
  };
}

// due_date 已过但 status 仍为 unpaid —— 缺陷 1 的关键样例
const EXPIRED_BUT_UNPAID = makeItem({ id: "PI-CASE-01", due_date: "2026-11-29", status: "unpaid", receivable_amount: 88000 });
// due_date 已过、部分收款、status 仍为 partial —— 同样算逾期，只要还有未清额
const EXPIRED_PARTIAL = makeItem({ id: "PI-CASE-02", due_date: "2026-10-31", status: "partial", receivable_amount: 200000, received_amount: 50000 });
// 今天到期（边界值 ==）不算逾期：到期日当天仍可当天结清
const DUE_TODAY = makeItem({ id: "PI-CASE-03", due_date: TODAY, status: "unpaid" });
// 未来到期不算逾期
const DUE_LATER = makeItem({ id: "PI-CASE-04", due_date: "2026-12-05", status: "unpaid" });
// 已结清（未清额为 0）不算逾期，即便 status 还写着 overdue
const PAID_OFF = makeItem({ id: "PI-CASE-05", due_date: "2026-11-01", status: "overdue", receivable_amount: 60000, received_amount: 60000 });

describe("已逾期口径：到期日与未清额判定", () => {
  it("due_date 已过但 status 仍为 unpaid 的分期会被「已逾期」选中", () => {
    expect(EXPIRED_BUT_UNPAID.status).toBe("unpaid");
    expect(EXPIRED_BUT_UNPAID.due_date < TODAY).toBe(true);
    const rows = applyQuickFilter([EXPIRED_BUT_UNPAID, DUE_TODAY, DUE_LATER], "overdue", WEEK, TODAY);
    expect(rows.map((r) => r.id)).toEqual(["PI-CASE-01"]);
  });

  it("部分收款且已过期同样入选，未清额按应收减已收计", () => {
    const rows = applyQuickFilter([EXPIRED_PARTIAL], "overdue", WEEK, TODAY);
    expect(rows.map((r) => r.id)).toEqual(["PI-CASE-02"]);
    expect(rows[0].outstanding_amount).toBe(150000);
  });

  it("到期日等于今天不算逾期，未来到期不入选", () => {
    expect(overdueIsOf(DUE_TODAY, TODAY)).toBe(false);
    expect(overdueIsOf(DUE_LATER, TODAY)).toBe(false);
  });

  it("未清额为 0 的不入选，即使 status 为 overdue", () => {
    expect(PAID_OFF.status).toBe("overdue");
    expect(overdueIsOf(PAID_OFF, TODAY)).toBe(false);
    expect(applyQuickFilter([PAID_OFF], "overdue", WEEK, TODAY)).toEqual([]);
  });

  it("五条样例一起筛选，只留下两条真正逾期的", () => {
    const all = [EXPIRED_BUT_UNPAID, EXPIRED_PARTIAL, DUE_TODAY, DUE_LATER, PAID_OFF];
    expect(applyQuickFilter(all, "overdue", WEEK, TODAY).map((r) => r.id).sort()).toEqual(["PI-CASE-01", "PI-CASE-02"]);
  });

  it("接口桩的「已逾期」同样按日期与未清额判定，queries 带 today 时生效", () => {
    const res = mockPaymentItems({ quick: "overdue", today: TODAY, page: 1, page_size: 100 }, "mock-finance-01");
    if (res.status !== 200 || !("items" in res.body)) throw new Error("mock 请求失败");
    expect(res.body.total).toBe(4);
    expect(res.body.items.every((r) => r.due_date < TODAY && r.outstanding_amount > 0)).toBe(true);
  });

  it("todayInShanghai 按 Asia/Shanghai 自然日换算，跨 UTC 日期边界也不串日", () => {
    // UTC 2026-11-30 16:30 = 上海 2026-12-01 00:30
    expect(todayInShanghai(new Date("2026-11-30T16:30:00Z"))).toBe("2026-12-01");
    // UTC 2026-11-30 15:59 = 上海 2026-11-30 23:59
    expect(todayInShanghai(new Date("2026-11-30T15:59:00Z"))).toBe("2026-11-30");
  });
});

describe("服务端契约：quick=overdue 折算与过滤口径", () => {
  // 固定基准时刻：上海 2026-11-30 10:00，使服务端 overdue_before 确定为 2026-11-30。
  const CTX = toAuthContext(findAccount("mock-finance-01")!, new Date("2026-11-30T02:00:00Z"));

  it("parseQuery 把 quick=overdue 折成 overdue_before 与 received_lt_outstanding，不读 status", () => {
    const q = parseQuery(new URLSearchParams({ quick: "overdue", page: "1", page_size: "100" }), CTX);
    expect(q.status).toBeUndefined();
    expect(q.received_lt_outstanding).toBe(true);
    expect(q.overdue_before).toBe("2026-11-30");
  });

  it("applyFilter 按到期日早于今天且已收小于应收过滤，结果与前端纯函数同日口径完全一致", () => {
    const q = parseQuery(new URLSearchParams({ quick: "overdue", page: "1", page_size: "100" }), CTX);
    const filtered = applyFilter(ALL_ITEMS, q);
    expect(filtered.length).toBe(4);
    const overdueBefore = q.overdue_before!;
    expect(filtered.every((i) => i.due_date < overdueBefore && i.received_amount < i.receivable_amount)).toBe(true);
    const clientRows = applyQuickFilter(MOCK_ALL_ITEMS, "overdue", WEEK, overdueBefore);
    expect(filtered.map((i) => i.id).sort()).toEqual(clientRows.map((r) => r.id).sort());
  });

  it("handlePaymentItems 端到端：quick=overdue 的 total 与前端同口径一致", () => {
    const res = handlePaymentItems(new URLSearchParams({ quick: "overdue", page: "1", page_size: "100" }), "mock-finance-01");
    if (res.status !== 200 || !("items" in res.body)) throw new Error("契约请求失败");
    const today = todayInShanghai();
    const expected = ALL_ITEMS.filter((i) => i.due_date < today && i.received_amount < i.receivable_amount);
    expect(res.body.total).toBe(expected.length);
    expect(res.body.items.every((i) => i.due_date < today && i.received_amount < i.receivable_amount)).toBe(true);
  });

  it("quick=due_this_week 与 paid_uninvoiced 的折算不受本次改动影响", () => {
    const weekQ = parseQuery(new URLSearchParams({ quick: "due_this_week" }), CTX);
    expect(weekQ.due_from).toBe("2026-11-30");
    expect(weekQ.due_to).toBe("2026-12-06");
    const paidQ = parseQuery(new URLSearchParams({ quick: "paid_uninvoiced" }), CTX);
    expect(paidQ.received_gt).toBe(1);
    expect(paidQ.invoice_status).toBe("uninvoiced");
  });
});