import type { PaymentItemSummary } from "../../../types";
import { formatFen } from "../../../utils/money";

export interface ReceivableSummaryProps {
  summary: PaymentItemSummary;
}

/**
 * 表头合计条：三个值来自接口在全量筛选结果上的求和（不是当前页）。
 * 数字上带 data-summary 属性，截图证据与自动化断言都读这里。
 */
export function ReceivableSummary({ summary }: ReceivableSummaryProps) {
  const cells: Array<{ key: keyof PaymentItemSummary; label: string }> = [
    { key: "receivable_amount", label: "应收合计（元）" },
    { key: "received_amount", label: "已收合计（元）" },
    { key: "outstanding_amount", label: "未收合计（元）" }
  ];
  return (
    <div className="receivable-summary" data-testid="receivable-summary" data-item-count={summary.item_count}>
      <span className="receivable-summary__label">
        当前筛选结果 <b data-summary="item_count">{summary.item_count}</b> 条
      </span>
      {cells.map((cell) => (
        <span className="receivable-summary__cell" key={cell.key}>
          <span className="receivable-summary__label">{cell.label}</span>
          <b className="receivable-summary__value" data-summary={cell.key}>
            {formatFen(summary[cell.key])}
          </b>
        </span>
      ))}
    </div>
  );
}
