import type { PaymentItem, PaymentItemSummary } from "../../../types";

/** 单条未收 = 应收 - 已收，收款越界为负时按 0 计。 */
export function outstandingOf(item: PaymentItem): number {
  const value = item.receivable_amount - item.received_amount;
  if (value < 0) {
    console.warn("[receivables] 收到金额越界（已收大于应收），未收按 0 计：", item.id, value);
    return 0;
  }
  return value;
}

/**
 * 合计行：对全量筛选结果逐行求和，只做整数分累加。
 * 空结果返回全 0，不会出现 NaN 或 undefined。
 */
export function summarize(rows: readonly PaymentItem[]): PaymentItemSummary {
  const result = rows.reduce<PaymentItemSummary>(
    (acc, row) => {
      acc.receivable_amount += row.receivable_amount;
      acc.received_amount += row.received_amount;
      acc.outstanding_amount += outstandingOf(row);
      acc.item_count += 1;
      return acc;
    },
    { receivable_amount: 0, received_amount: 0, outstanding_amount: 0, item_count: 0 }
  );
  return {
    receivable_amount: result.receivable_amount,
    received_amount: result.received_amount,
    outstanding_amount: result.outstanding_amount,
    item_count: result.item_count
  };
}
