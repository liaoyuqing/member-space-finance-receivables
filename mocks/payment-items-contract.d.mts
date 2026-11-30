/**
 * mocks/payment-items-contract.mjs 的类型声明。
 * 该模块是纯 JavaScript，为了在 strict TS 下被测试与构建安全引用，这里显式声明其公开形状。
 */
import type {
  AuthContext,
  DataScopeRole,
  PaymentItem,
  PaymentItemListResult,
  PaymentItemSummary
} from "../src/types";

export interface AuthAccount {
  account_id: string;
  display_name: string;
  role: DataScopeRole;
  advisor_ids: string[];
  token: string;
}

/** 服务端查询串折算后的过滤条件（快捷项折算成显式条件） */
export interface ParsedQuery {
  due_from?: string;
  due_to?: string;
  status?: string;
  fee_type?: string;
  invoice_status?: string;
  enterprise?: string;
  sales_advisor_id?: string;
  floor?: string;
  received_gt?: number;
  /** 逾期边界日（Asia/Shanghai 自然日），逾期 = 到期日早于它 */
  overdue_before?: string;
  /** 逾期还需满足已收小于应收（未清额大于 0） */
  received_lt_outstanding?: boolean;
  sort_field?: string;
  sort_order?: string;
  page: number;
  page_size: number;
  quick?: string;
  [key: string]: unknown;
}

export type ContractResult =
  | { status: 200; body: PaymentItemListResult }
  | { status: 401; body: { code: string; message: string } };

export declare const ALL_ITEMS: PaymentItem[];
export declare const PAGE_SIZE_MAX: number;
export declare function todayInShanghai(now?: Date): string;
export declare function findAccount(token: string | null | undefined): AuthAccount | null;
export declare function toAuthContext(account: AuthAccount, now?: Date): AuthContext & { overdue_before: string };
export declare function applyDataScope(items: PaymentItem[], account: AuthAccount): PaymentItem[];
export declare function parseQuery(query: URLSearchParams | Record<string, unknown>, ctx: AuthContext): ParsedQuery;
export declare function applyFilter(items: PaymentItem[], q: ParsedQuery): PaymentItem[];
export declare function applySort(items: PaymentItem[], q: Pick<ParsedQuery, "sort_field" | "sort_order">): PaymentItem[];
export declare function summarizeItems(items: PaymentItem[]): PaymentItemSummary;
export declare function handlePaymentItems(
  searchParams: URLSearchParams | Record<string, unknown>,
  token: string | null | undefined
): ContractResult;
