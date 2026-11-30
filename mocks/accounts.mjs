// 演示账号与数据范围。只用于本地 mock，生产由 S2-IAM 的下发 scope 决定。
// 本周按 Asia/Shanghai 日历日：2026-11-30（周一）至 2026-12-06（周日）。
export const JOB_THIS_WEEK = { from: "2026-11-30", to: "2026-12-06" };

export const ACCOUNTS = [
  {
    token: "mock-finance-01",
    account_id: "U-FIN-01",
    display_name: "财务中心 · 王岚",
    role: "finance",
    advisor_ids: []
  },
  {
    token: "mock-sales-01",
    account_id: "U-SA-01",
    display_name: "招商顾问 · 陈立在",
    role: "sales_advisor",
    advisor_ids: ["SA01"]
  },
  {
    token: "mock-sales-02",
    account_id: "U-SA-02",
    display_name: "招商顾问 · 韩雪铜",
    role: "sales_advisor",
    advisor_ids: ["SA02"]
  },
  {
    token: "mock-member-01",
    account_id: "U-MM-01",
    display_name: "会员经理 · 顾青汀",
    role: "member_manager",
    advisor_ids: ["MM01"]
  }
];
