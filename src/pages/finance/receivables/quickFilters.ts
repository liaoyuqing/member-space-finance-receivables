import dayjs from "dayjs";
import type { PaymentItem, QuickFilterKey } from "../../../types";

export interface QuickFilterMeta {
  key: QuickFilterKey;
  label: string;
  /** 快捷项折算成的显式查询条件，页面与接口共用 */
  describe: (ctx: { from: string; to: string }) => {
    due_from?: string;
    due_to?: string;
    status?: string;
    invoice_status?: string;
    received_gt?: number;
  };
}

export const QUICK_FILTERS: readonly QuickFilterMeta[] = [
  {
    key: "due_this_week",
    label: "本周到期",
    describe: (ctx) => ({ due_from: ctx.from, due_to: ctx.to })
  },
  {
    key: "overdue",
    label: "已逾期",
    describe: () => ({ status: "overdue" })
  },
  {
    key: "paid_uninvoiced",
    label: "已到账未开票",
    describe: () => ({ received_gt: 0, invoice_status: "uninvoiced" })
  }
];

export function quickFilterLabel(key: QuickFilterKey | "" | undefined): string {
  if (!key) return "全部";
  const found = QUICK_FILTERS.find((q) => q.key === key);
  return found ? found.label : "全部";
}

/**
 * 快捷筛选的纯函数实现：mock 接口与前端测试共用同一份口径。
 * 本周按 Asia/Shanghai 日历日给出 [周一起, 周日止]，用 dayjs 的 day()（0=周日）换算。
 */
export interface ThisWeekRange {
  from: string;
  to: string;
}

export function thisWeekRange(now: dayjs.Dayjs): ThisWeekRange {
  const weekday = now.day();
  const offsetToMonday = weekday === 0 ? 6 : weekday - 1;
  const monday = now.startOf("day").subtract(offsetToMonday, "day");
  const sunday = monday.add(6, "day");
  return { from: monday.format("YYYY-MM-DD"), to: sunday.format("YYYY-MM-DD") };
}

export function applyQuickFilter(
  rows: readonly PaymentItem[],
  key: QuickFilterKey | "",
  range: ThisWeekRange
): PaymentItem[] {
  if (!key) return rows.slice();
  if (key === "due_this_week") {
    return rows.filter((r) => r.due_date >= range.from && !(r.due_date > range.to));
  }
  if (key === "overdue") {
    return rows.filter((r) => r.status === "overdue");
  }
  return rows.filter((r) => r.received_amount > 0 && r.invoice_status === "uninvoiced");
}
