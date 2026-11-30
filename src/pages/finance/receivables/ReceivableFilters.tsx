import { Button, DateRangePicker, Input, Select } from "tdesign-react";
import type { InvoiceStatus, PaymentItemStatus, QuickFilterKey } from "../../../types";
import { FEE_TYPES, FLOORS, INVOICE_STATUS_LABEL, SALES_ADVISORS, STATUS_LABEL } from "../../../constants/labels";

export interface FilterForm {
  dueRange: [string, string] | null;
  status: PaymentItemStatus | "";
  feeType: string;
  invoiceStatus: InvoiceStatus | "";
  enterprise: string;
  salesAdvisor: string;
  floor: string;
}

export const EMPTY_FILTERS: FilterForm = {
  dueRange: null,
  status: "",
  feeType: "",
  invoiceStatus: "",
  enterprise: "",
  salesAdvisor: "",
  floor: ""
};

export interface ReceivableFiltersProps {
  value: FilterForm;
  quick: QuickFilterKey | "";
  onChange: (next: FilterForm) => void;
  onReset: () => void;
}

const STATUS_OPTIONS = [
  { label: "未收", value: "unpaid" },
  { label: "部分收款", value: "partial" },
  { label: "已结清", value: "paid" },
  { label: "已逾期", value: "overdue" }
].map((o) => ({ label: o.label, value: o.value }));

const INVOICE_OPTIONS = (Object.keys(INVOICE_STATUS_LABEL) as InvoiceStatus[]).map((k) => ({
  label: INVOICE_STATUS_LABEL[k],
  value: k
}));

export function activeFilterCount(form: FilterForm): number {
  let n = 0;
  if (form.dueRange) n += 1;
  if (form.status) n += 1;
  if (form.feeType) n += 1;
  if (form.invoiceStatus) n += 1;
  if (form.enterprise) n += 1;
  if (form.salesAdvisor) n += 1;
  if (form.floor) n += 1;
  return n;
}

/** 到期日范围、状态、费用类型、开票状态、企业、招商顾问、楼层 七项筛选。 */
export function ReceivableFilters({ value, quick, onChange, onReset }: ReceivableFiltersProps) {
  const patch = (part: Partial<FilterForm>) => onChange({ ...value, ...part });
  const quickLocked = quick === "overdue" || quick === "paid_uninvoiced";
  return (
    <div className="receivable-filters" data-testid="receivable-filters" data-active-filter-count={activeFilterCount(value)}>
      <div className="filter-field" data-filter-field="due_range">
        <span className="filter-field__label">到期日</span>
        <DateRangePicker
          value={value.dueRange ?? []}
          clearable
          onChange={(next) => {
            const [from, to] = (next ?? []) as (string | undefined)[];
            const range: [string, string] | null = from && to ? [from, to] : from ? [from, from] : null;
            patch({ dueRange: range });
          }}
        />
      </div>
      <div className="filter-field" data-filter-field="status">
        <span className="filter-field__label">状态</span>
        <Select
          value={quickLocked ? "overdue" : value.status}
          options={quick === "overdue" ? [STATUS_OPTIONS[3]] : STATUS_OPTIONS}
          clearable
          disabled={quick === "overdue"}
          onChange={(v) => patch({ status: (v as PaymentItemStatus | undefined) ?? "" })}
        />
      </div>
      <div className="filter-field" data-filter-field="fee_type">
        <span className="filter-field__label">费用类型</span>
        <Select
          value={value.feeType}
          options={FEE_TYPES.map((f) => ({ label: f, value: f }))}
          clearable
          onChange={(v) => patch({ feeType: (v as string | undefined) ?? "" })}
        />
      </div>
      <div className="filter-field" data-filter-field="invoice_status">
        <span className="filter-field__label">开票状态</span>
        <Select
          value={quick === "paid_uninvoiced" ? "uninvoiced" : value.invoiceStatus}
          options={quick === "paid_uninvoiced" ? [INVOICE_OPTIONS[0]] : INVOICE_OPTIONS}
          clearable
          disabled={quick === "paid_uninvoiced"}
          onChange={(v) => patch({ invoiceStatus: (v as InvoiceStatus | undefined) ?? "" })}
        />
      </div>
      <div className="filter-field" data-filter-field="enterprise">
        <span className="filter-field__label">企业</span>
        <Input
          value={value.enterprise}
          clearable
          onChange={(v) => patch({ enterprise: String(v ?? "") })}
        />
      </div>
      <div className="filter-field" data-filter-field="sales_advisor">
        <span className="filter-field__label">招商顾问</span>
        <Select
          value={value.salesAdvisor}
          options={SALES_ADVISORS.map((s) => ({ label: s.label, value: s.value }))}
          clearable
          onChange={(v) => patch({ salesAdvisor: (v as string | undefined) ?? "" })}
        />
      </div>
      <div className="filter-field" data-filter-field="floor">
        <span className="filter-field__label">楼层</span>
        <Select
          value={value.floor}
          options={FLOORS.map((f) => ({ label: f, value: f }))}
          clearable
          onChange={(v) => patch({ floor: (v as string | undefined) ?? "" })}
        />
      </div>
      <div className="filter-actions">
        <Button variant="text" theme="default" data-testid="reset-filters" onClick={onReset}>
          重置筛选
        </Button>
      </div>
    </div>
  );
}

export { STATUS_LABEL };