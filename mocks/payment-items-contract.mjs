import { ACCOUNTS, JOB_THIS_WEEK } from "./accounts.mjs";
import { buildPaymentItems } from "./data.mjs";

// 全量期分（180 条），启动时构建一次；接口按本次请求重新过滤，不读渲染层缓存。
export const ALL_ITEMS = buildPaymentItems();

const PAGE_SIZE_MAX = 100;

/**
 * 逾期判定的「今天」：Asia/Shanghai 自然日（YYYY-MM-DD）。
 * 与前端 src/pages/finance/receivables/quickFilters.ts 的 todayInShanghai 是同一套取值逻辑，
 * 服务端在处理请求时取一次，前端在渲染时取一次，二者同源，不存在前端本地时间与服务端时间的竞态。
 */
export function todayInShanghai(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);
  const pick = (type) => parts.find((p) => p.type === type)?.value ?? "";
  return pick("year") + "-" + pick("month") + "-" + pick("day");
}

export function findAccount(token) {
  if (!token) return null;
  const raw = token.startsWith("Bearer ") ? token.slice(7).trim() : token.trim();
  return ACCOUNTS.find((a) => a.token === raw) ?? null;
}

export function toAuthContext(account, now = new Date()) {
  return {
    account_id: account.account_id,
    display_name: account.display_name,
    role: account.role,
    advisor_ids: account.advisor_ids.slice(),
    this_week_from: JOB_THIS_WEEK.from,
    this_week_to: JOB_THIS_WEEK.to,
    // 逾期边界日：服务端统一时钟给出的「今天」，逾期 = 到期日早于它。
    overdue_before: todayInShanghai(now)
  };
}

/**
 * 数据范围：财务看全部；招商顾问按 sales_advisor_id、会员经理按 member_manager_id。
 * 范围由服务端决定，前端不得自行裁剪充当权限。
 */
export function applyDataScope(items, account) {
  if (account.role === "sales_advisor") {
    return items.filter((i) => account.advisor_ids.includes(i.sales_advisor_id));
  }
  if (account.role === "member_manager") {
    return items.filter((i) => account.advisor_ids.includes(i.member_manager_id));
  }
  return items.slice();
}

function parseMoney(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/** 取查询串里的字符串值；Express 与 URLSearchParams 两种容器都走 get()，不读宿主缺失的属性。 */
function paramOf(query, key) {
  if (!query) return undefined;
  if (typeof query.get === "function") {
    const v = query.get(key);
    return typeof v === "string" && v.length > 0 ? v : undefined;
  }
  const v = query[key];
  if (Array.isArray(v)) return typeof v[0] === "string" && v[0].length > 0 ? v[0] : undefined;
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

/** 把查询串折算成过滤条件；快捷项是显式条件的快捷写法。 */
export function parseQuery(query, ctx) {
  const q = {};
  const put = (key, target) => {
    const v = paramOf(query, key);
    if (v !== undefined) q[target ?? key] = v;
  };
  put("due_from");
  put("due_to");
  put("status");
  put("fee_type");
  put("invoice_status");
  put("enterprise");
  put("sales_advisor_id");
  put("floor");
  const receivedGt = parseMoney(paramOf(query, "received_gt"));
  if (receivedGt !== undefined) q.received_gt = receivedGt;
  const quick = paramOf(query, "quick");
  if (quick === "due_this_week") {
    q.due_from = ctx.this_week_from;
    q.due_to = ctx.this_week_to;
  } else if (quick === "overdue") {
    // 逾期 = 到期日早于今天（上海自然日）且未清额大于 0，与 status 字段无关。
    // 今天由服务端统一时钟 todayInShanghai 提供，不采用客户端传入的 today，避免前后端取值竞态。
    q.overdue_before = ctx.overdue_before;
    q.received_lt_outstanding = true;
  } else if (quick === "paid_uninvoiced") {
    q.received_gt = 1;
    q.invoice_status = "uninvoiced";
  }
  q.sort_field = paramOf(query, "sort_field") === "outstanding_amount" ? "outstanding_amount" : "due_date";
  q.sort_order = paramOf(query, "sort_order") === "asc" ? "asc" : "desc";
  q.page = Math.max(1, Math.trunc(parseMoney(paramOf(query, "page")) ?? 1));
  q.page_size = Math.min(PAGE_SIZE_MAX, Math.max(1, Math.trunc(parseMoney(paramOf(query, "page_size")) ?? 50)));
  q.quick = quick;
  return q;
}

export function applyFilter(items, q) {
  return items.filter((i) => {
    if (q.due_from && i.due_date < q.due_from) return false;
    if (q.due_to && i.due_date > q.due_to) return false;
    if (q.status && i.status !== q.status) return false;
    if (q.fee_type && i.fee_type !== q.fee_type) return false;
    if (q.invoice_status && i.invoice_status !== q.invoice_status) return false;
    if (q.enterprise && !i.enterprise_name.includes(q.enterprise)) return false;
    if (q.sales_advisor_id && i.sales_advisor_id !== q.sales_advisor_id) return false;
    if (q.floor && i.floor !== q.floor) return false;
    if (q.received_gt !== undefined && !(i.received_amount > q.received_gt)) return false;
    // 逾期：到期日早于 overdue_before 且已收小于应收（未清额大于 0）
    if (q.overdue_before && !(i.due_date < q.overdue_before)) return false;
    if (q.received_lt_outstanding && !(i.received_amount < i.receivable_amount)) return false;
    return true;
  });
}

export function applySort(items, q) {
  const dir = q.sort_order === "asc" ? 1 : -1;
  return items.slice().sort((a, b) => {
    const av = q.sort_field === "outstanding_amount" ? a.outstanding_amount : a.due_date;
    const bv = q.sort_field === "outstanding_amount" ? b.outstanding_amount : b.due_date;
    if (av < bv) return -1 * dir;
    if (av > bv) return 1 * dir;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function summarizeItems(items) {
  return items.reduce(
    (acc, i) => {
      acc.receivable_amount += i.receivable_amount;
      acc.received_amount += i.received_amount;
      acc.outstanding_amount += Math.max(0, i.receivable_amount - i.received_amount);
      acc.item_count += 1;
      return acc;
    },
    { receivable_amount: 0, received_amount: 0, outstanding_amount: 0, item_count: 0 }
  );
}

/**
 * GET /api/finance/payment-items 的完整处理：鉴权 → 数据范围 → 过滤 → 排序 → 合计 → 分页。
 * 合计始终在分页之前、在全量筛选结果上求。
 */
export function handlePaymentItems(searchParams, token) {
  const account = findAccount(token);
  if (!account) {
    return { status: 401, body: { code: "UNAUTHENTICATED", message: "未登录或令牌已失效" } };
  }
  const ctx = toAuthContext(account);
  const scoped = applyDataScope(ALL_ITEMS, account);
  const q = parseQuery(searchParams, ctx);
  const filtered = applyFilter(scoped, q);
  const summary = summarizeItems(filtered);
  const sorted = applySort(filtered, q);
  const start = (q.page - 1) * q.page_size;
  const items = sorted.slice(start, start + q.page_size);
  return {
    status: 200,
    body: {
      items,
      total: filtered.length,
      page: q.page,
      page_size: q.page_size,
      summary,
      data_scope: { role: account.role, scope_ids: account.advisor_ids.slice() }
    }
  };
}

export { PAGE_SIZE_MAX };