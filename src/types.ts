/** 分期状态 */
export type PaymentItemStatus = "unpaid" | "partial" | "paid" | "overdue";
/** 开票状态 */
export type InvoiceStatus = "uninvoiced" | "invoiced" | "voided";
/** 当前账号权限：财务看全部，招商顾问与会员经理只看本人负责的企业 */
export type DataScopeRole = "finance" | "sales_advisor" | "member_manager";
/** 三个快捷筛选 */
export type QuickFilterKey = "due_this_week" | "overdue" | "paid_uninvoiced";

export type SortField = "due_date" | "outstanding_amount";

export interface PaymentItem {
  id: string;
  org_id: string;
  site_id: string;
  /** 企业名称（虚构） */
  enterprise_name: string;
  /** 合同编号，形如 HT-2026-0001 */
  contract_no: string;
  /** 期次，从 1 开始 */
  period_no: number;
  /** 费用类型：场地租金 / 会员服务费 / 增值服务费 */
  fee_type: string;
  /** 到期日 YYYY-MM-DD（Asia/Shanghai 日历日） */
  due_date: string;
  /** 应收（分） */
  receivable_amount: number;
  /** 已收（分） */
  received_amount: number;
  /** 未收（分），等于 应收 - 已收 */
  outstanding_amount: number;
  status: PaymentItemStatus;
  invoice_status: InvoiceStatus;
  /** 招商顾问 ID，如 SA01 */
  sales_advisor_id: string;
  sales_advisor_name: string;
  /** 会员经理 ID，如 MM01 */
  member_manager_id: string;
  member_manager_name: string;
  /** 楼层，如 12F */
  floor: string;
  created_at: string;
  updated_at: string;
}

export interface PaymentItemSummary {
  receivable_amount: number;
  received_amount: number;
  outstanding_amount: number;
  item_count: number;
}

export interface PaymentItemListResult {
  items: PaymentItem[];
  total: number;
  page: number;
  page_size: number;
  /** 全量筛选结果合计（不是当前页） */
  summary: PaymentItemSummary;
  data_scope: { role: DataScopeRole; scope_ids: string[] };
}

export interface PaymentItemQuery {
  due_from?: string;
  due_to?: string;
  status?: PaymentItemStatus | "";
  fee_type?: string;
  invoice_status?: InvoiceStatus | "";
  enterprise?: string;
  sales_advisor_id?: string;
  floor?: string;
  quick?: QuickFilterKey | "";
  /** 逾期口径的自然日（Asia/Shanghai，YYYY-MM-DD）；只在 quick=overdue 时传 */
  today?: string;
  sort_field?: SortField;
  sort_order?: "asc" | "desc";
  page: number;
  page_size: number;
}

export interface AuthContext {
  account_id: string;
  display_name: string;
  role: DataScopeRole;
  /** 招商顾问 ID 或会员经理 ID，财务为空数组 */
  advisor_ids: string[];
  /** 本周（Asia/Shanghai 周一 00:00 至周日 23:59:59）的日历日范围 */
  this_week_from: string;
  this_week_to: string;
}
