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

/** 页面状态 → 接口查询条件。快捷项与逐项筛选可以叠加使用。 */
export function toQuery(state: PageState): PaymentItemQuery {
  const f = state.filters;
  const query: PaymentItemQuery = {
    sort_field: state.sortField,
    sort_order: state.sortOrder,
    page: state.page,
    page_size: PAGE_SIZE
  };
  if (state.quick) query.quick = state.quick;
  if (f.dueRange) {
    query.due_from = f.dueRange[0];
    query.due_to = f.dueRange[1];
  }
  if (f.status) query.status = f.status;
  if (f.feeType) query.fee_type = f.feeType;
  if (f.invoiceStatus) query.invoice_status = f.invoiceStatus;
  if (f.enterprise) query.enterprise = f.enterprise;
  if (f.salesAdvisor) query.sales_advisor_id = f.salesAdvisor;
  if (f.floor) query.floor = f.floor;
  return query;
}
