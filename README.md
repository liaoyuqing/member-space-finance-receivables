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
| `mocks/payment-items-contract.d.mts` | 上一行纯 JavaScript 契约的 TypeScript 声明 |
| `mocks/server.mjs` | 独立 mock 服务（接口 + 静态页面） |
| `scripts/repro-quick-filters.mjs` | 三快捷筛选的离线复现脚本：直接读 mock 数据算条数与首行 |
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
- 三个快捷项：`due_this_week` 到期日落在本周；`overdue` **到期日早于今天（Asia/Shanghai 自然日）且未清额大于 0，不读 `status` 字段**（`status=overdue` 只是展示标签）；`paid_uninvoiced` 已收大于 0 且未开票。
- 逾期口径的边界用例见 `tests/receivables/overdue-rule.spec.ts`：`due_date` 已过但 `status` 仍为 `unpaid` 的分期必须被「已逾期」选中。
- 逾期口径在服务端契约 `mocks/payment-items-contract.mjs` 与前端展示镜像 `quickFilters.ts` 完全同源：两边都用
  `todayInShanghai()` 取 Asia/Shanghai 自然日，服务端把 `quick=overdue` 折算成「到期日早于 `overdue_before` 且已收小于应收」，
  不读客户端传入的 `today`，因此不存在前端本地时间与服务端时间的竞态。离线复现见 `scripts/repro-quick-filters.mjs`。
- 导出明细表「应收台账」严格是 1 行表头 + N 行数据；合计另放「合计」工作表，便于对账。

## 证据

`docs/` 下保存真实执行输出：`docs/checks/quick-filter.log`、`docs/checks/export-rows.txt`、`docs/checks/data-scope.log`、
`docs/checks/repro.log`（离线复现脚本输出）、`docs/checks/shot-raw.json`（截图读回的原始值）、
`docs/checks/repo-public.log`（仓库匿名可读核验）、`docs/screenshots/`、`docs/test-report.md`。

## 离线复现步骤（从零到全部证据，严格按顺序）

```bash
npm install
npx playwright install chromium            # 仅首次：截图步骤要用的无头浏览器
npm run build                              # 类型检查 + 生产构建
npm test                                   # 纯逻辑 / 组件 / 接口联调单测，不需要浏览器
node scripts/shot-quick-filters.mjs        # 起 vite preview → 逐项点击 → 截图 → 写 docs/checks/shot-raw.json
node scripts/check-quick-filters.mjs       # 只读 shot-raw.json 与 mock 数据 → 写 docs/checks/quick-filter.log
node scripts/repro-quick-filters.mjs       # 自包含离线复现三快捷筛选 → 写 docs/checks/repro.log
npm run check:export                       # 走页面同一个导出函数 → 写 docs/checks/export-rows.txt
node scripts/verify-repo-public.mjs --out docs/checks/repo-public.log   # 匿名只读 GET，自证仓库公开可读
```

截图脚本只用 `playwright-core`，它本身不下载浏览器，所以第一次跑之前必须执行一次 `npx playwright install chromium`；
也可以跳过安装，直接把环境变量 `CHROMIUM_EXECUTABLE` 指向本机已有的 `chrome.exe` 或 `chrome-headless-shell.exe`。
缺少浏览器时截图脚本**直接报错退出**（打印已查找的路径与上述两种解决办法），不会跳过、也不会用空图代替，
因此不会产出看起来像证据、实际没有跑过的文件。

## 两层验证的分工（互为补充，不存在循环依赖）

| 层 | 命令 | 管什么 | 不看什么 |
| --- | --- | --- | --- |
| 纯逻辑层 | `npm test` | 筛选口径、合计函数、数据范围、导出工作簿结构，直接读 `src/mocks/data/payment-items.json` 与 mock 接口契约 | 不启动页面、不截图 |
| 页面证据层 | `npm run build` → `node scripts/shot-quick-filters.mjs` → `node scripts/check-quick-filters.mjs` → `npm run check:export` | 真实构建产物在无头浏览器里的渲染结果：条数、首行、合计条、导出行数 | 不重复断言纯逻辑层的口径 |

两层的关系是「同一份 mock 数据、两个不同入口」：纯逻辑层验证函数算得对，页面证据层验证页面**真的按这个函数显示**；
证据层读的是它在浏览器里抓到的 `shot-raw.json`，不会反过来调用 `npm test` 的任何产物，所以两者既不重复也不循环。
任一层单独失败都能定位问题：纯逻辑层红了说明口径写错，页面证据层红了说明界面没接上口径。

## 交付承诺

- 3 个快捷筛选各有 1 张截图，结果与 mock 数据的期望逐行一致。
- 合计行数值等于当前筛选结果逐行之和，并有单元测试。
- 招商顾问账号只能看到本人负责企业的分期，有接口联调测试。
- 导出文件行数等于筛选结果总数，用 exceljs 读回 `actualRowCount` 断言。
