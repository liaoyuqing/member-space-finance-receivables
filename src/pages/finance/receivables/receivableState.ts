import type { FilterForm } from "./ReceivableFilters";
import type { PaymentItemQuery, QuickFilterKey, SortField } from "../../../types";

export const PAGE_SIZE = 50;

export interface PageState {
  filters: FilterForm;
  quick: QuickFilterKey | "";
  sortField: SortField;
  sortOrder: "asc" | "desc";
  page: number;
}

export const INITIAL_STATE: PageState = {
  filters: {
    dueRange: null,
    status: "",
    feeType: "",
    invoiceStatus: "",
    enterprise: "",
    salesAdvisor: "",
    floor: ""
  },
  quick: "",
  sortField: "due_date",
  sortOrder: "desc",
  page: 1
};

/**
 * 页面状态 → 接口查询条件。快捷项与逐项筛选可以叠加使用。
 * 选中「已逾期」时把 today（Asia/Shanghai 自然日）一并带给接口：逾期按它和未清额判定，
 * 此时不再带 status 条件，避免把 status 仍是 unpaid/partial 的逾期分期漏掉。
 */
export function toQuery(state: PageState, today?: string): PaymentItemQuery {
  const f = state.filters;
  const query: PaymentItemQuery = {
    sort_field: state.sortField,
    sort_order: state.sortOrder,
    page: state.page,
    page_size: PAGE_SIZE
  };
  if (state.quick) query.quick = state.quick;
  if (state.quick === "overdue" && today) query.today = today;
  if (f.dueRange) {
    query.due_from = f.dueRange[0];
    query.due_to = f.dueRange[1];
  }
  if (f.status && state.quick !== "overdue") query.status = f.status;
  if (f.feeType) query.fee_type = f.feeType;
  if (f.invoiceStatus) query.invoice_status = f.invoiceStatus;
  if (f.enterprise) query.enterprise = f.enterprise;
  if (f.salesAdvisor) query.sales_advisor_id = f.salesAdvisor;
  if (f.floor) query.floor = f.floor;
  return query;
}
