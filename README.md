# 会员空间平台 · 应收台账列表页 /finance/receivables

React 18 + TypeScript（严格模式）+ TDesign 的工作台页面：会员企业分期应收、已收、未收台账。
本工单（S4-FIN-020）验收只考四件事：三个快捷筛选的截图、合计行单测、招商顾问数据范围联调、导出 xlsx 行数。

## 快速开始

依赖：Node.js 20 及以上（开发实测用 Node 26.13.1）、npm 10 及以上。

```bash
npm install
npm run data:build    # 重新生成 mock 数据集（可选，仓库里已带生成结果）
npm run dev           # 开发服务器（默认端口 5173）
npm run build         # 类型检查 + 生产构建，产物在 dist/
npm test              # 全部单元测试 / 组件测试 / 接口联调测试
```

mock 开关：默认 `VITE_USE_MOCK=1`，接口走浏览器内的同口径 mock；联调时把它设为 0，并配置
`VITE_API_BASE` 指向网关（见 `.env.example`）。

## 目录

| 路径 | 说明 |
| --- | --- |
| `src/pages/finance/receivables/index.tsx` | 页面装配：快捷筛选、七项筛选、合计条、主表、导出 |
| `src/pages/finance/receivables/QuickFilterBar.tsx` | 本周到期 / 已逾期 / 已到账未开票 三个快捷按钮 |
| `src/pages/finance/receivables/ReceivableFilters.tsx` | 到期日范围、状态、费用类型、开票状态、企业、招商顾问、楼层 |
| `src/pages/finance/receivables/ReceivableSummary.tsx` | 表头合计条（应收 / 已收 / 未收） |
| `src/pages/finance/receivables/ReceivableTable.tsx` | 12 列主表 + 每页 50 条分页，到期日与未收金额可排序 |
| `src/pages/finance/receivables/summary.ts` | 合计纯函数 `summarize`（整数分累加） |
| `src/pages/finance/receivables/quickFilters.ts` | 快捷筛选口径（含本周的周一起算规则） |
| `src/pages/finance/receivables/export.ts` | xlsx 导出与审计上报 |
| `src/mocks/data/payment-items.json` | 180 条虚构数据（100 家企业），页面 mock 与 mock 接口共用 |
| `mocks/payment-items-contract.mjs` | `GET /api/finance/payment-items` 的鉴权、数据范围、过滤、合计、分页实现 |
| `mocks/server.mjs` | 独立 mock 服务（接口 + 静态页面） |
| `tests/` | 单元、组件、接口联调与证据生成用例 |

## 接口对接点

- `GET /api/finance/payment-items`：查询参数 `due_from`、`due_to`、`status`、`fee_type`、`invoice_status`、
  `enterprise`、`sales_advisor_id`、`floor`、`quick`、`sort_field`（`due_date` / `outstanding_amount`）、
  `sort_order`、`page`、`page_size`；返回 `items`、`total`、`summary`（全量筛选结果合计）、`data_scope`。
- `POST /api/audit/events`：导出后写审计，`action=export_payment_items`，附 `row_count` 与 `filter_snapshot`。
- 数据范围由服务端依据 `Authorization` 决定：财务看全部，招商顾问按 `sales_advisor_id`、会员经理按 `member_manager_id`。
- 行点击跳转 `/contracts/:contractNo?tab=payment-invoice`，合同详情页由 S3-SALES 承接，这里留路由壳。
- S2-IAM 的角色与数据范围接口就绪前，用 mock 账号令牌切换（财务 / 两位招商顾问 / 一位会员经理）。

## 数据口径

- 金额全程以「分」存整数，只在渲染层用 `formatFen` 转成千分位两位小数。
- 基准日 2026-11-30：本周为 2026-11-30（周一）至 2026-12-06（周日）。
- 三个快捷项：`due_this_week` 到期日落在本周；`overdue` 状态为已逾期；`paid_uninvoiced` 已收大于 0 且未开票。
- 导出明细表「应收台账」严格是 1 行表头 + N 行数据；合计另放「合计」工作表，便于对账。

## 证据

`../docs/` 下保存真实执行输出：`test-report.md`、`checks/quick-filter.log`、`checks/export-rows.txt`、
`checks/data-scope.log`、截图目录 `screenshots/`。

## 交付承诺

- 3 个快捷筛选各有 1 张截图，结果与 mock 数据的期望逐行一致。
- 合计行数值等于当前筛选结果逐行之和，并有单元测试。
- 招商顾问账号只能看到本人负责企业的分期，有接口联调测试。
- 导出文件行数等于筛选结果总数，用 exceljs 读回 `actualRowCount` 断言。
