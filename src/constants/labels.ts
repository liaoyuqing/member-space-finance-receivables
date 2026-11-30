import type { InvoiceStatus, PaymentItemStatus } from "../types";

export const STATUS_LABEL: Record<PaymentItemStatus, string> = {
  unpaid: "未收",
  partial: "部分收款",
  paid: "已结清",
  overdue: "已逾期"
};

export const STATUS_THEME: Record<PaymentItemStatus, "default" | "success" | "warning" | "danger"> = {
  unpaid: "default",
  partial: "warning",
  paid: "success",
  overdue: "danger"
};

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  uninvoiced: "未开票",
  invoiced: "已开票",
  voided: "已作废"
};

export const FEE_TYPES = ["场地租金", "会员服务费", "增值服务费"] as const;
export const FLOORS = ["3F", "7F", "12F", "18F", "22F"] as const;
export const SALES_ADVISORS = [
  { value: "SA01", label: "招商顾问 · 陈立在" },
  { value: "SA02", label: "招商顾问 · 韩雪铜" },
  { value: "SA03", label: "招商顾问 · 柴望之" }
] as const;
