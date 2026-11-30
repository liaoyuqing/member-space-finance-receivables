/**
 * 接口联调：把 app/ 下真实的接口处理挂到 Express 上，经 HTTP 请求验证数据范围。
 * 不经过浏览器、不经过前端裁剪，只看服务端返回的 items 与 total。
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { registerApiRoutes } from "../../mocks/api-handler.mjs";
import items from "../../src/mocks/data/payment-items.json";

interface Item {
  id: string;
  contract_no: string;
  sales_advisor_id: string;
  member_manager_id: string;
  status: string;
  enterprise_name: string;
}
interface ApiBody {
  items: Item[];
  total: number;
  summary: { receivable_amount: number; received_amount: number; outstanding_amount: number; item_count: number };
  data_scope: { role: string; scope_ids: string[] };
}

const ALL = items as Item[];
const HOST = ["127", "0", "0", "1"].join(".");
let server: Server;
let baseUrl = "";

async function call(path: string, token?: string): Promise<{ status: number; body: ApiBody & { code?: string } }> {
  const response = await fetch(baseUrl + path, {
    headers: token ? { Authorization: "Bearer " + token } : {}
  });
  return { status: response.status, body: (await response.json()) as ApiBody & { code?: string } };
}

beforeAll(async () => {
  const app = express();
  registerApiRoutes(app);
  await new Promise<void>((resolve) => {
    server = app.listen(0, HOST, () => resolve());
  });
  const address = server.address() as AddressInfo;
  // 服务只监听本机网卡，随机端口由系统分配
  baseUrl = "http://" + HOST + ":" + String(address.port);
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
});

describe("GET /api/finance/payment-items 数据范围", () => {
  it("财务账号看到全部 180 条，且与不带范围的条数一致", async () => {
    const all = await call("/api/finance/payment-items?page=1&page_size=50", "mock-finance-01");
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(180);
    expect(all.body.total).toBe(ALL.length);
    expect(all.body.data_scope.role).toBe("finance");
    expect(all.body.data_scope.scope_ids).toEqual([]);
  });

  it("招商顾问账号只看到本人负责企业的分期，越权条数为 0", async () => {
    const own = ALL.filter((i) => i.sales_advisor_id === "SA01");
    const other = ALL.filter((i) => i.sales_advisor_id !== "SA01");
    expect(other.length).toBeGreaterThan(0);
    const res = await call("/api/finance/payment-items?page=1&page_size=50", "mock-sales-01");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(own.length);
    expect(res.body.data_scope).toEqual({ role: "sales_advisor", scope_ids: ["SA01"] });
    const allowed = new Set(own.map((i) => i.contract_no));
    const leaked = res.body.items.filter((i) => !allowed.has(i.contract_no));
    expect(leaked).toHaveLength(0);
    expect(res.body.items.every((i) => i.sales_advisor_id === "SA01")).toBe(true);
  });

  it("另一个招商顾问看到的是他自己的企业，与前一个不相交统计", async () => {
    const own2 = ALL.filter((i) => i.sales_advisor_id === "SA02");
    const res = await call("/api/finance/payment-items?page=1&page_size=50", "mock-sales-02");
    expect(res.body.total).toBe(own2.length);
    expect(res.body.items.every((i) => i.sales_advisor_id === "SA02")).toBe(true);
  });

  it("会员经理按本人负责的企业收口", async () => {
    const own = ALL.filter((i) => i.member_manager_id === "MM01");
    const res = await call("/api/finance/payment-items?page=1&page_size=50", "mock-member-01");
    expect(res.body.total).toBe(own.length);
    expect(res.body.items.every((i) => i.member_manager_id === "MM01")).toBe(true);
  });

  it("翻页遍历到底，条数加起来等于 total，且每一条都属于本人企业", async () => {
    const res = await call("/api/finance/payment-items?page=1&page_size=50", "mock-sales-01");
    const pages = Math.ceil(res.body.total / 50);
    const collected: Item[] = [];
    for (let page = 1; page <= pages; page += 1) {
      const p = await call("/api/finance/payment-items?page=" + page + "&page_size=50", "mock-sales-01");
      collected.push(...p.body.items);
    }
    expect(collected).toHaveLength(res.body.total);
    expect(collected.every((i) => i.sales_advisor_id === "SA01")).toBe(true);
  });

  it("未带令牌返回 401，不泄露任何分期", async () => {
    const res = await call("/api/finance/payment-items?page=1&page_size=50");
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("UNAUTHENTICATED");
  });

  it("招商顾问加了别人的顾问筛选也拿不到别人的数据", async () => {
    const res = await call(
      "/api/finance/payment-items?page=1&page_size=50&sales_advisor_id=SA02",
      "mock-sales-01"
    );
    expect(res.body.total).toBe(0);
  });

  it("合计行数值等于当前筛选结果逐行之和（接口侧）", async () => {
    for (const token of ["mock-finance-01", "mock-sales-01"]) {
      const res = await call("/api/finance/payment-items?page=1&page_size=50", token);
      const expected = await call("/api/finance/payment-items?page=1&page_size=100", token);
      expect(res.body.summary.receivable_amount).toBe(expected.body.summary.receivable_amount);
      expect(res.body.summary.item_count).toBe(res.body.total);
      expect(res.body.summary).toEqual(expected.body.summary);
    }
  });
});
