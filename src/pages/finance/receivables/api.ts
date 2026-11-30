import type { PaymentItem, PaymentItemListResult, PaymentItemQuery } from "../../../types";

const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? "1") !== "0";
const API_BASE = (import.meta.env.VITE_API_BASE ?? "/api").replace(/\/$/, "");

export function isMockMode(): boolean {
  return USE_MOCK;
}

export function toSearchParams(query: Partial<PaymentItemQuery>): URLSearchParams {
  const params = new URLSearchParams();
  const put = (key: string, value: string | number | undefined): void => {
    if (value === undefined || value === "") return;
    params.set(key, String(value));
  };
  put("due_from", query.due_from);
  put("due_to", query.due_to);
  put("status", query.status);
  put("fee_type", query.fee_type);
  put("invoice_status", query.invoice_status);
  put("enterprise", query.enterprise);
  put("sales_advisor_id", query.sales_advisor_id);
  put("floor", query.floor);
  put("quick", query.quick);
  put("today", query.today);
  put("sort_field", query.sort_field);
  put("sort_order", query.sort_order);
  put("page", query.page);
  put("page_size", query.page_size);
  return params;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** 拉取分期列表。mock 模式走浏览器内同口径实现，联调模式走真实网关。 */
export async function fetchPaymentItems(
  query: Partial<PaymentItemQuery>,
  token: string,
  signal?: AbortSignal
): Promise<PaymentItemListResult> {
  if (USE_MOCK) {
    const { mockPaymentItems } = await import("../../../mocks/paymentItemsMock");
    const result = mockPaymentItems(query, token);
    if (result.status !== 200 || !("items" in result.body)) {
      const body = result.body as { message?: string };
      throw new ApiError(result.status, body.message ?? "请求失败");
    }
    return await new Promise<PaymentItemListResult>((resolve) => {
      // 让出一次事件循环，保持与真实请求一样的异步节奏
      setTimeout(() => resolve(result.body as PaymentItemListResult), 0);
    });
  }
  const params = toSearchParams(query);
  const response = await fetch(API_BASE + "/finance/payment-items?" + params.toString(), {
    headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    signal
  });
  if (!response.ok) {
    throw new ApiError(response.status, "分期列表加载失败（HTTP " + response.status + "）");
  }
  return (await response.json()) as PaymentItemListResult;
}

export interface AuditEventInput {
  action: "export_payment_items";
  row_count: number;
  filter_snapshot: Record<string, string | number>;
}

/** 导出写审计：失败不阻断用户下载，但要在控制台留痕。 */
export async function postAuditEvent(event: AuditEventInput, token: string): Promise<void> {
  if (USE_MOCK) {
    const { recordAuditEvent } = await import("../../../mocks/auditStore");
    recordAuditEvent(event);
    return;
  }
  const response = await fetch(API_BASE + "/audit/events", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(event)
  });
  if (!response.ok) {
    throw new ApiError(response.status, "审计写入失败（HTTP " + response.status + "）");
  }
}

export type { PaymentItem };
