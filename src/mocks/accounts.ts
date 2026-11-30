import type { AuthContext, DataScopeRole } from "../types";

/** 演示账号：财务看全部，招商顾问与会员经理只看本人负责的企业。 */
export interface DemoAccount {
  token: string;
  account_id: string;
  display_name: string;
  role: DataScopeRole;
  advisor_ids: string[];
}

/** 演示数据基准周：2026-11-30（周一）至 2026-12-06（周日）。 */
export const JOB_THIS_WEEK = { from: "2026-11-30", to: "2026-12-06" };

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { token: "mock-finance-01", account_id: "U-FIN-01", display_name: "财务中心 · 王岚", role: "finance", advisor_ids: [] },
  { token: "mock-sales-01", account_id: "U-SA-01", display_name: "招商顾问 · 陈立在", role: "sales_advisor", advisor_ids: ["SA01"] },
  { token: "mock-sales-02", account_id: "U-SA-02", display_name: "招商顾问 · 韩雪铜", role: "sales_advisor", advisor_ids: ["SA02"] },
  { token: "mock-member-01", account_id: "U-MM-01", display_name: "会员经理 · 顾青汀", role: "member_manager", advisor_ids: ["MM01"] }
];

export const DEFAULT_TOKEN = "mock-finance-01";

export function findAccount(token: string | null | undefined): DemoAccount | null {
  if (!token) return null;
  const raw = token.startsWith("Bearer ") ? token.slice(7).trim() : token.trim();
  return DEMO_ACCOUNTS.find((a) => a.token === raw) ?? null;
}

export function toAuthContext(account: DemoAccount): AuthContext {
  return {
    account_id: account.account_id,
    display_name: account.display_name,
    role: account.role,
    advisor_ids: account.advisor_ids.slice(),
    this_week_from: JOB_THIS_WEEK.from,
    this_week_to: JOB_THIS_WEEK.to
  };
}
