/**
 * 页面级测试：在 jsdom 里渲染 /finance/receivables，点击三个快捷筛选，
 * 断言表格首行、条数、合计条与按 mock 数据独立过滤的期望一致。
 */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReceivablesPage } from "../../src/pages/finance/receivables";
import items from "../../src/mocks/data/payment-items.json";
import type { PaymentItem } from "../../src/types";
import { formatFen } from "../../src/utils/money";
import { STATUS_LABEL, INVOICE_STATUS_LABEL } from "../../src/constants/labels";

const ALL = items as PaymentItem[];
const WEEK = { from: "2026-11-30", to: "2026-12-06" };
/** 逾期口径的「今天」，与 mock 数据基准日一致 */
const TODAY = "2026-11-30";

function expectedRows(quick: "due_this_week" | "overdue" | "paid_uninvoiced"): PaymentItem[] {
  const rows = ALL.filter((i) => {
    if (quick === "due_this_week") return i.due_date >= WEEK.from && i.due_date <= WEEK.to;
    // 逾期按到期日与未清额判定，不看 status
    if (quick === "overdue") return i.due_date < TODAY && Math.max(0, i.receivable_amount - i.received_amount) > 0;
    return i.received_amount > 0 && i.invoice_status === "uninvoiced";
  });
  return rows.sort((a, b) => (a.due_date !== b.due_date ? (a.due_date < b.due_date ? 1 : -1) : a.id < b.id ? -1 : 1));
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/finance/receivables"]}>
        <ReceivablesPage token="mock-finance-01" />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

afterEach(() => cleanup());

describe("/finance/receivables 快捷筛选（页面渲染）", () => {
  it("三个快捷按钮都在，且默认展示全部 180 条", async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId("receivable-table").getAttribute("data-total")).toBe("180");
    });
    for (const key of ["due_this_week", "overdue", "paid_uninvoiced"]) {
      expect(document.querySelector('[data-quick-filter="' + key + '"]')).not.toBeNull();
    }
    expect(screen.getByTestId("receivable-summary").getAttribute("data-item-count")).toBe("180");
  });

  it.each(["due_this_week", "overdue", "paid_uninvoiced"] as const)(
    "点击 %s 后首行、条数、合计与 mock 期望一致",
    async (key) => {
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByTestId("receivable-table").getAttribute("data-total")).toBe("180"));
      await user.click(document.querySelector('[data-quick-filter="' + key + '"]') as HTMLElement);
      const expected = expectedRows(key);
      await waitFor(() => {
        expect(screen.getByTestId("receivable-table").getAttribute("data-total")).toBe(String(expected.length));
      });
      const table = screen.getByTestId("receivable-table");
      const rows = within(table).getAllByRole("row").filter((r) => r.querySelector("td"));
      expect(rows.length).toBe(Math.min(50, expected.length));
      const firstCells = Array.from(rows[0].querySelectorAll("td")).map((td) => (td.textContent ?? "").trim());
      const first = expected[0];
      expect(firstCells.slice(0, 5)).toEqual([first.enterprise_name, first.contract_no, String(first.period_no), first.fee_type, first.due_date]);
      expect(firstCells[5]).toBe(formatFen(first.receivable_amount));
      expect(firstCells[8]).toBe(STATUS_LABEL[first.status]);
      expect(firstCells[9]).toBe(INVOICE_STATUS_LABEL[first.invoice_status]);
      const summary = screen.getByTestId("receivable-summary");
      expect(summary.getAttribute("data-item-count")).toBe(String(expected.length));
      const sum = (k: "receivable_amount" | "received_amount" | "outstanding_amount") =>
        expected.reduce((s, r) => s + (k === "outstanding_amount" ? Math.max(0, r.receivable_amount - r.received_amount) : r[k]), 0);
      expect(summary.querySelector('[data-summary="receivable_amount"]')?.textContent).toBe(formatFen(sum("receivable_amount")));
      expect(summary.querySelector('[data-summary="outstanding_amount"]')?.textContent).toBe(formatFen(sum("outstanding_amount")));
    }
  );
});
