import type { PaymentItem, PaymentItemListResult } from "../types";
import { findAccount, toAuthContext, type DemoAccount } from "./accounts";
import { MOCK_ALL_ITEMS } from "./data";
import { applyQuickFilter, todayInShanghai, type ThisWeekRange } from "../pages/finance/receivables/quickFilters";
import { summarize } from "../pages/finance/receivables/summary";
import type { PaymentItemQuery } from "../types";

export const PAGE_SIZE_MAX = 100;

/** 服务端数据范围：财务全部；招商顾问按 sales_advisor_id；会员经理按 member_manager_id。 */
export function applyDataScope(items: readonly PaymentItem[], account: DemoAccount): PaymentItem[] {
  if (account.role === "sales_advisor") {
    return items.filter((i) => account.advisor_ids.includes(i.sales_advisor_id));
  }
  if (account.role === "member_manager") {
    return items.filter((i) => account.advisor_ids.includes(i.member_manager_id));
  }
  return items.slice();
}

export function filterItems(
  items: readonly PaymentItem[],
  query: Partial<PaymentItemQuery>,
  week: ThisWeekRange,
  today: string = query.today ?? todayInShanghai()
): PaymentItem[] {
  const quick = query.quick ?? "";
  // 「已逾期」按到期日与未清额判定，不读 status；其余快捷项口径不变
  const base = applyQuickFilter(items, quick, week, today);
  return base.filter((i) => {
    if (query.due_from && !(i.due_date >= query.due_from)) return false;
    if (query.due_to && !(i.due_date <= query.due_to)) return false;
    if (query.status && i.status !== query.status) return false;
    if (query.fee_type && i.fee_type !== query.fee_type) return false;
    if (query.invoice_status && i.invoice_status !== query.invoice_status) return false;
    if (query.enterprise && !i.enterprise_name.includes(query.enterprise)) return false;
    if (query.sales_advisor_id && i.sales_advisor_id !== query.sales_advisor_id) return false;
    if (query.floor && i.floor !== query.floor) return false;
    return true;
  });
}

export function sortItems(items: readonly PaymentItem[], query: Partial<PaymentItemQuery>): PaymentItem[] {
  const field = query.sort_field ?? "due_date";
  const dir = query.sort_order === "asc" ? 1 : -1;
  return items.slice().sort((a, b) => {
    const av = field === "outstanding_amount" ? a.outstanding_amount : a.due_date;
    const bv = field === "outstanding_amount" ? b.outstanding_amount : b.due_date;
    if (av < bv) return -dir;
    if (av > bv) return dir;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * 与 GET /api/finance/payment-items 同口径的浏览器内实现：
 * 鉴权 → 数据范围 → 过滤 → 合计（分页前、全量）→ 排序 → 分页。
 */
export function mockPaymentItems(
  query: Partial<PaymentItemQuery>,
  token: string | null
): { status: number; body: PaymentItemListResult | { code: string; message: string } } {
  const account = findAccount(token);
  if (!account) {
    return { status: 401, body: { code: "UNAUTHENTICATED", message: "未登录或令牌已失效" } };
  }
  const ctx = toAuthContext(account);
  const week = { from: ctx.this_week_from, to: ctx.this_week_to };
  const scoped = applyDataScope(MOCK_ALL_ITEMS, account);
  const filtered = filterItems(scoped, query, week);
  const summary = summarize(filtered);
  const sorted = sortItems(filtered, query);
  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(PAGE_SIZE_MAX, Math.max(1, Math.trunc(query.page_size ?? 50)));
  const start = (page - 1) * pageSize;
  return {
    status: 200,
    body: {
      items: sorted.slice(start, start + pageSize),
      total: filtered.length,
      page,
      page_size: pageSize,
      summary,
      data_scope: { role: account.role, scope_ids: account.advisor_ids.slice() }
    }
  };
}
