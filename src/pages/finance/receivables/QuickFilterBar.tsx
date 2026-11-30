import type { PaymentItemSummary, QuickFilterKey } from "../../../types";
import { QUICK_FILTERS } from "./quickFilters";

export interface QuickFilterBarProps {
  value: QuickFilterKey | "";
  counts: Partial<Record<QuickFilterKey, PaymentItemSummary>>;
  onChange: (value: QuickFilterKey | "") => void;
}

/**
 * 三个快捷筛选：本周到期 / 已逾期 / 已到账未开票。
 * 每个按钮自带 data-quick-filter 与结果条数，截图与自动化测试都按这两个属性断言。
 */
export function QuickFilterBar({ value, counts, onChange }: QuickFilterBarProps) {
  const active = value || "all";
  return (
    <div className="quick-filter-bar" role="group" aria-label="快捷筛选" data-active-quick={active}>
      <button
        type="button"
        className={"quick-chip" + (active === "all" ? " is-active" : "")}
        data-quick-filter="all"
        aria-pressed={active === "all"}
        onClick={() => onChange("")}
      >
        全部
      </button>
      {QUICK_FILTERS.map((item) => {
        const summary = counts[item.key];
        return (
          <button
            key={item.key}
            type="button"
            className={"quick-chip" + (active === item.key ? " is-active" : "")}
            data-quick-filter={item.key}
            aria-pressed={active === item.key}
            onClick={() => onChange(item.key)}
          >
            {item.label}
            <span className="quick-chip__count" data-quick-count={item.key}>
              {summary ? summary.item_count : "-"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
