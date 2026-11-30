import { useCallback, useMemo, useState } from "react";
import { Button, MessagePlugin, Select } from "tdesign-react";
import { useNavigate } from "react-router-dom";
import type { PaymentItem, PaymentItemSummary, QuickFilterKey, SortField } from "../../../types";
import { QuickFilterBar } from "./QuickFilterBar";
import { ReceivableFilters } from "./ReceivableFilters";
import { ReceivableTable } from "./ReceivableTable";
import { ReceivableSummary } from "./ReceivableSummary";
import { usePaymentItems } from "./usePaymentItems";
import { INITIAL_STATE, toQuery, type PageState } from "./receivableState";
import { downloadBuffer, exportPaymentItems } from "./export";
import { isMockMode } from "./api";
import { DEMO_ACCOUNTS, DEFAULT_TOKEN } from "../../../mocks/accounts";
import { QUICK_FILTERS, todayInShanghai } from "./quickFilters";

const EMPTY_SUMMARY: PaymentItemSummary = {
  receivable_amount: 0,
  received_amount: 0,
  outstanding_amount: 0,
  item_count: 0
};

export interface ReceivablePageProps {
  /** 演示用的令牌切换；真实环境由 S2-IAM 下发登录态 */
  token?: string;
  onTokenChange?: (token: string) => void;
}

/** /finance/receivables 应收台账列表页。 */
export function ReceivablesPage({ token = DEFAULT_TOKEN, onTokenChange }: ReceivablePageProps) {
  const navigate = useNavigate();
  const [state, setState] = useState<PageState>(INITIAL_STATE);
  const [exporting, setExporting] = useState(false);
  // 逾期口径的「今天」按 Asia/Shanghai 自然日取，页面渲染期间保持不变
  const today = useMemo(() => todayInShanghai(), []);
  const query = useMemo(() => toQuery(state, today), [state, today]);
  const { data, isFetching, error } = usePaymentItems(query, token);

  const summary: PaymentItemSummary = data?.summary ?? EMPTY_SUMMARY;

  const quickCounts = useMemo(() => {
    const acc = {} as Partial<Record<QuickFilterKey, PaymentItemSummary>>;
    for (const q of QUICK_FILTERS) {
      if (state.quick === q.key && data) {
        acc[q.key] = data.summary;
      }
    }
    return acc;
  }, [state.quick, data]);

  const onQuickChange = useCallback((value: QuickFilterKey | "") => {
    setState((prev) => ({ ...prev, quick: value, page: 1 }));
  }, []);

  const onSortChange = useCallback((field: SortField, order: "asc" | "desc") => {
    setState((prev) => ({ ...prev, sortField: field, sortOrder: order, page: 1 }));
  }, []);

  const onRowClick = useCallback(
    (row: PaymentItem) => {
      const contractId = row.contract_no;
      navigate("/contracts/" + encodeURIComponent(contractId) + "?tab=payment-invoice");
    },
    [navigate]
  );

  const onExport = useCallback(async () => {
    setExporting(true);
    try {
      const outcome = await exportPaymentItems(query, token);
      downloadBuffer(outcome.buffer, outcome.fileName);
      MessagePlugin.success("已导出 " + outcome.rowCount + " 条（" + outcome.fileName + "），审计已记录");
    } catch (e) {
      MessagePlugin.error(e instanceof Error ? e.message : "导出失败");
    } finally {
      setExporting(false);
    }
  }, [query, token]);

  return (
    <div className="receivables-page" data-testid="receivables-page" data-quick={state.quick || "all"} data-today={today}>
      <header className="page-header">
        <div>
          <h1 className="page-title">应收台账</h1>
          <p className="page-subtitle">
            会员企业分期应收、已收与未收；同类快捷名单一眼对齐。{isMockMode() ? "当前为 mock 数据。" : ""}
          </p>
        </div>
        <div className="page-header__actions">
          {onTokenChange ? (
            <Select
              className="account-switch"
              data-testid="account-switch"
              value={token}
              options={DEMO_ACCOUNTS.map((a) => ({ label: a.display_name, value: a.token }))}
              onChange={(v) => onTokenChange(String(v))}
            />
          ) : null}
          <Button theme="primary" loading={exporting} data-testid="export-button" onClick={onExport}>
            导出当前筛选
          </Button>
        </div>
      </header>

      <QuickFilterBar value={state.quick} counts={quickCounts} onChange={onQuickChange} />

      <ReceivableFilters
        value={state.filters}
        quick={state.quick}
        onChange={(filters) => setState((prev) => ({ ...prev, filters, page: 1 }))}
        onReset={() => setState({ ...INITIAL_STATE })}
      />

      <ReceivableSummary summary={summary} />

      {error ? (
        <div className="page-error" role="alert">
          {(error as Error).message}
        </div>
      ) : null}

      <ReceivableTable
        items={data?.items ?? []}
        total={data?.total ?? 0}
        loading={isFetching}
        query={query}
        onPageChange={(page) => setState((prev) => ({ ...prev, page }))}
        onSortChange={onSortChange}
        onRowClick={onRowClick}
      />

      <footer className="page-footer">
        数据来源：GET /api/finance/payment-items · 数据范围：{data?.data_scope.role ?? "-"}
      </footer>
    </div>
  );
}

export default ReceivablesPage;
