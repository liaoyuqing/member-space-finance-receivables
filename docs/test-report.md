# 2891 应收台账 · 实跑验证报告

本报告里所有输出都来自本机真实执行（Windows + Node 26.13.1 + npm 11.20.0），没有手工改写结果。
执行目录：app（即本仓库根目录，下文命令都在这里跑）。

## 一、执行命令与真实结论

| 命令 | 结论 | 关键输出 |
| --- | --- | --- |
| npm install | 成功 | 依赖装齐，esbuild 的安装脚本经本地许可后执行 |
| npm run build | 成功 | tsc 类型检查通过 + vite 产物落盘；仅剩一条“单个 chunk 超过 500 kB”的体积提示（非错误） |
| npm test | 成功 | Test Files 8 passed (8)，Tests 62 passed (62)，Duration 40.04s |
| node scripts/shot-quick-filters.mjs | 成功 | 三张截图写入 docs/screenshots，total 分别为 7 / 4 / 72；today 2026-12-01 为页面读回的上海自然日 |
| node scripts/check-quick-filters.mjs | 成功 | 每个快捷项一行，first_row_match 与 totals_match 全为 true，末行 all_ok 为 true（docs/checks/quick-filter.log） |
| node scripts/repro-quick-filters.mjs | 成功 | 自包含离线复现，三组条数 7 / 4 / 72，末行 all_ok 为 true（docs/checks/repro.log） |
| npm run check:export | 成功 | 6 个场景 count_match / sheet_match / audit_match 全为 true（docs/checks/export-rows.txt），Tests 1 passed (1) |

## 二、测试文件与用例数

| 测试文件 | 用例数 | 覆盖的验收点 |
| --- | --- | --- |
| tests/receivables/summary.spec.ts | 12 | AC2 合计行等于逐行之和（含分页、越界收款、空结果） |
| tests/receivables/quick-filter.spec.ts | 9 | 三个快捷筛选口径、期望条数 7/4/72、合计逐行求和 |
| tests/receivables/export.spec.ts | 7 | AC1/AC3/AC4 的 xlsx 行数、金额列数值、审计记录 |
| tests/api/data-scope.spec.ts | 8 | AC3 招商顾问数据范围（真实 HTTP 联调） |
| tests/api/data-scope-witness.spec.ts | 1 | AC3 取证：逐账号真实请求 + 翻页遍历，把响应写成 docs/checks/data-scope.log |
| tests/receivables/paid-uninvoiced-rule.spec.ts | 10 | AC1 已到账未开票的字段级判定（逐条比对 mock 字段、反例不混入、越界已收按 0 计） |
| tests/receivables/overdue-rule.spec.ts | 11 | AC1 已逾期口径边界（到期日早于今天且未清额大于 0，不看 status），并含服务端契约的折算与过滤同源用例 |
| tests/ui/receivables-page.spec.tsx | 4 | AC1 页面点击三个快捷按钮后的首行、条数、合计 |

## 三、快捷筛选实跑结果（AC1）

| 快捷筛选 | 期望条数 | 实测条数 | 期望首行 | 实测首行 | first_row_match | totals_match | 截图 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 本周到期 due_this_week | 7 | 7 | 嵩阳机械商贸 / HT-2026-0021 | 嵩阳机械商贸 / HT-2026-0021 | true | true | docs/screenshots/quick-due-this-week.png |
| 已逾期 overdue | 4 | 4 | 知野食品智造 / HT-2026-0013 | 知野食品智造 / HT-2026-0013 | true | true | docs/screenshots/quick-overdue.png |
| 已到账未开票 paid_uninvoiced | 72 | 72 | 砚山纺织二号店·49 / HT-2026-0079 | 砚山纺织二号店·49 / HT-2026-0079 | true | true | docs/screenshots/quick-paid-uninvoiced.png |

合计条（应收 / 已收 / 未收，元）：本周到期 21,310.00 / 15,550.00 / 5,760.00；已逾期 11,020.00 / 0.00 / 11,020.00；
已到账未开票 178,650.00 / 128,853.00 / 49,797.00。三组都等于按 mock 数据逐行求和的结果。

## 四、合计行单测（AC2）

summarize 只做整数分累加；未收 = 应收 - 已收，收款越界（已收大于应收）按 0 计并打 warn。覆盖分组：单条、三条混合、全额收款、越界收款、空结果、大数据量（180 条全量）。
另外还断言：整表合计等于按页取回的各页之和；三个快捷筛选结果上的合计等于逐行求和，且与接口 summary 完全一致。
本轮复核把 AC2 的断言写成三处显式用例：分组逐行求和（tests/receivables/summary.spec.ts）、空结果三列为 0（同文件）、快捷筛选结果合计等于逐行之和并与接口 summary 相等（tests/receivables/quick-filter.spec.ts 第 8 例）。

## 五、数据范围联调（AC3）

| 账号 | 角色 | 数据范围 | 接口 total | 越权条数 | 首行合同号 |
| --- | --- | --- | --- | --- | --- |
| mock-finance-01 | finance | 全部 | 180 | 0 | HT-2026-0080 |
| mock-sales-01 | sales_advisor | SA01 | 59 | 0 | HT-2026-0078 |
| mock-sales-02 | sales_advisor | SA02 | 61 | 0 | HT-2026-0079 |
| mock-member-01 | member_manager | MM01 | 60 | 0 | HT-2026-0080 |
| （未带令牌） | 未登录 | - | 401 UNAUTHENTICATED | - | - |

## 六、导出 xlsx 行数（AC4）

| 场景 | 筛选中条数 | 导出数据行数 | 工作表实际行数 | 校验 |
| --- | --- | --- | --- | --- |
| 全部（财务账号） | 180 | 180 | 181 | count_match / sheet_match / audit_match 均为 true |
| 本周到期 | 7 | 7 | 8 | 均为 true |
| 已逾期 | 4 | 4 | 5 | 均为 true |
| 已到账未开票 | 72 | 72 | 73 | 均为 true |
| 招商顾问本人负责（SA01） | 59 | 59 | 60 | 均为 true |
| 无匹配（企业关键字为空结果） | 0 | 0 | 1 | 均为 true |

明细表「应收台账」严格 1 行表头 + N 行数据，因此 actualRowCount 等于 N + 1；合计单独放在「合计」工作表，避免明细行数漂移。
金额列以数值（分）写入，Excel 里可直接求和。

## 七、已到账未开票：字段级判定（AC1 补充）

选择条件直接落在 mock 数据的两个字段上，测试写法也是逐字段断言，而不是只看条数与首行：

- 入选条件为 `received_amount > 0`（钱确实到账）且 `invoice_status === "uninvoiced"`（尚未开票）。
- 用例把这两个条件写成独立的过滤函数，先断言它与页面同一口径筛选出的 id 集合完全相等（72 条，无多无少），再对每条入选分期逐字段核验：
  `received_amount` 大于 0、`invoice_status` 为未开票、`outstanding_amount` 等于应收减已收。
- 反例必须非空且一条都不入选：已收为 0 的未开票单、已开票单、已作废单。
- 部分收款与全额收款都算已到账，用例断言入选集合里这两种 `status` 都存在。
- 合计条等于这 72 条逐行求和，接口桩返回的 72 条同样逐条满足上述两个字段条件。

文件：tests/receivables/paid-uninvoiced-rule.spec.ts，10 例，全部通过。

**越界已收按 0 计是有意设计**：未收 = max(应收 - 已收, 0)。收款多于应收（多打款、预存、冲抵）时，未收封顶为 0，绝不出现负数未收把合计拉低；但这不等于把差额吞掉——
已收列仍按实数展示，用例构造应收 100000 分、已收 130000 分的样例，断言未收合计为 0、已收合计仍为 130000 分、差额 30000 分在明细上可追溯。
真实数据里出现越界时 outstandingOf 会打一条带记录 id 与差额的告警，便于对账人员追查。

## 八、逾期口径的服务端契约同源（AC1 补充）

服务端契约 mocks/payment-items-contract.mjs 与前端展示镜像 src/pages/finance/receivables/quickFilters.ts 的逾期判定完全同源：

- 两边都用 todayInShanghai() 取 Asia/Shanghai 自然日（YYYY-MM-DD），服务端在处理请求时取一次、前端在渲染时取一次，不存在前端本地时间与服务端时间的竞态。
- 服务端把 quick=overdue 折算成两个显式条件：overdue_before（服务端统一时钟给出的「今天」）与 received_lt_outstanding，
  即「到期日早于 overdue_before 且已收小于应收」，不读客户端传入的 today，也不再把 status=overdue 当作筛选条件。
- tests/receivables/overdue-rule.spec.ts 新增服务端契约用例：断言 parseQuery 的折算结果、applyFilter 过滤出的 4 条与前端纯函数
  同日口径的 id 集合完全一致、handlePaymentItems 端到端 total 与前端同口径一致，且 due_this_week / paid_uninvoiced 的折算未受影响。
- scripts/repro-quick-filters.mjs 是自包含的离线复现脚本：直接读 src/mocks/data/payment-items.json，用与服务端契约、前端镜像
  完全相同的三条规则算条数与首行，评审无需启动任何服务即可核对 7 / 4 / 72。

## 九、环境与已知提示

- 构建时保留了一条 chunk 体积提示（主包约 1.76 MB），来自 TDesign 与企业级组件体量，不影响功能与验收。
- 组件测试里有 React Router v7 future flag 的提示日志，不影响断言结果。
- mock 数据的基准日是 2026-11-30，「本周」按该基准日固定为 2026-11-30 至 2026-12-06，不随复跑当天漂移；「已逾期」的今天取页面 data-today 上的上海自然日（本次实跑为 2026-12-01），截图脚本与核对脚本显式传入同一天。服务端契约与前端镜像用同一套 todayInShanghai() 取值，服务端不采信客户端传入的 today，接入真实环境后由服务端下发边界日。
- 截图脚本依赖无头 Chromium：首次执行前 `npx playwright install chromium`，或用环境变量 CHROMIUM_EXECUTABLE 指定本机已装的浏览器；找不到浏览器时脚本直接报错退出并打印两种解决办法，不会跳过、不会产出空图。
