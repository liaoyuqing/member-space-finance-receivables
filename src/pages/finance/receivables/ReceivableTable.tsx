import type { PrimaryTableCol, TableRowData } from "tdesign-react";

import { Pagination, Table } from "tdesign-react";
import type { PaymentItem, PaymentItemQuery, SortField } from "../../../types";
import { INVOICE_STATUS_LABEL, STATUS_LABEL } from "../../../constants/labels";
import { formatFen } from "../../../utils/money";

export interface ReceivableTableProps {
  items: PaymentItem[];
  total: number;
  loading: boolean;
  query: PaymentItemQuery;
  onPageChange: (page: number) => void;
  onSortChange: (field: SortField, order: "asc" | "desc") => void;
  onRowClick: (row: PaymentItem) => void;
}

const columns: PrimaryTableCol<TableRowData>[] = [
  { colKey: "enterprise_name", title: "企业", width: 190, ellipsis: true },
  { colKey: "contract_no", title: "合同编号", width: 130 },
  { colKey: "period_no", title: "期次", width: 70, align: "right" },
  { colKey: "fee_type", title: "费用类型", width: 110 },
  { colKey: "due_date", title: "到期日", width: 118, sorter: true, sortType: "all" },
  {
    colKey: "receivable_amount",
    title: "应收（元）",
    width: 118,
    align: "right",
    cell: ({ row }) => formatFen((row as unknown as PaymentItem).receivable_amount)
  },
  {
    colKey: "received_amount",
    title: "已收（元）",
    width: 118,
    align: "right",
    cell: ({ row }) => formatFen((row as unknown as PaymentItem).received_amount)
  },
  {
    colKey: "outstanding_amount",
    title: "未收（元）",
    width: 126,
    align: "right",
    sorter: true,
    sortType: "all",
    cell: ({ row }) => formatFen((row as unknown as PaymentItem).outstanding_amount)
  },
  {
    colKey: "status",
    title: "状态",
    width: 96,
    cell: ({ row }) => {
      const item = row as unknown as PaymentItem;
      return (
        <span className={"status-text status-" + item.status} data-status={item.status}>
          {STATUS_LABEL[item.status]}
        </span>
      );
    }
  },
  { colKey: "invoice_status", title: "开票状态", width: 104, cell: ({ row }) => INVOICE_STATUS_LABEL[(row as unknown as PaymentItem).invoice_status] },
  { colKey: "sales_advisor_name", title: "招商顾问", width: 150 },
  { colKey: "member_manager_name", title: "会员经理", width: 150 }
];

/** 12 列主表：金额按分存、渲染层才转成带千分位的两位小数。 */
export function ReceivableTable(props: ReceivableTableProps) {
  const { items, total, loading, query, onPageChange, onSortChange, onRowClick } = props;
  return (
    <div className="receivable-table" data-testid="receivable-table" data-total={total}>
      <Table
        rowKey="id"
        data={items as unknown as TableRowData[]}
        columns={columns}
        loading={loading}
        hover
        stripe
        sort={{ sortBy: query.sort_field ?? "due_date", descending: (query.sort_order ?? "desc") === "desc" }}
        onSortChange={(sort) => {
          const info = Array.isArray(sort) ? sort[0] : sort;
          if (!info?.sortBy) return;
          onSortChange(info.sortBy as SortField, info.descending ? "desc" : "asc");
        }}
        onRowClick={({ row }) => onRowClick(row as unknown as PaymentItem)}
      />
      <Pagination
        className="receivable-pagination"
        data-testid="receivable-pagination"
        total={total}
        pageSize={query.page_size}
        current={query.page}
        showJumper
        totalContent={"共 " + total + " 条，每页 " + query.page_size + " 条"}
        onChange={(pageInfo) => onPageChange(pageInfo.current)}
      />
    </div>
  );
}

export function renderCell(item: PaymentItem, key: keyof PaymentItem): string {
  if (key === "status") return STATUS_LABEL[item.status];
  if (key === "invoice_status") return INVOICE_STATUS_LABEL[item.invoice_status];
  if (key === "receivable_amount" || key === "received_amount" || key === "outstanding_amount") {
    return formatFen(item[key]);
  }
  return String(item[key]);
}