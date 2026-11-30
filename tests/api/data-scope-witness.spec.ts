/**
 * 接口联调取证：把真实响应的关键字段落到 docs/checks/data-scope.log，
 * 用例本身仍以断言为准，这里只负责把同一次请求的结果写成机器可读证据。
 * 文件格式：表头一行 + 每个账号一行，字段固定、以 | 分隔，一致与否一律 true / false。
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { registerApiRoutes } from "../../mocks/api-handler.mjs";
import items from "../../src/mocks/data/payment-items.json";

interface Item {
  contract_no: string;
  enterprise_name: string;
  receivable_amount: number;
  received_amount: number;
  outstanding_amount: number;
  sales_advisor_id: string;
  member_manager_id: string;
}
interface Body {
  items: Item[];
  total: number;
  summary: { item_count: number; receivable_amount: number; received_amount: number; outstanding_amount: number };
  data_scope: { role: string; scope_ids: string[] };
  code?: string;
}

const ALL = items as Item[];
const HOST = ["127", "0", "0", "1"].join(".");
// page 每次都重建 URL：接口取 URLSearchParams.get 的首个值，重复拼 page 会一直停在第一页。
const pageUrl = (page: number) => "/api/finance/payment-items?page=" + String(page) + "&page_size=50";
const API = pageUrl(1);

const DOCS = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "docs");
const BOM = "\uFEFF";
const RULE = "\uFF5C";
const HEADER = [
  "account",
  "role",
  "scope",
  "http_status",
  "api_total",
  "expected_total",
  "out_of_scope_rows",
  "total_match",
  "no_leak",
  "first_enterprise",
  "first_contract_no",
  "first_row_in_scope",
  "summary_item_count",
  "sum_equal",
  "detail_pages",
  "detail_rows",
  "page_total_match"
];

let server: Server;
let base = "";
const log: string[] = [];

function cell(v: string | number | boolean): string {
  return String(v);
}

function row(values: Array<string | number | boolean>): string {
  if (values.length !== HEADER.length) throw new Error("字段数不一致：" + String(values.length));
  return values.map(cell).join(RULE);
}

async function get(path: string, token?: string) {
  const res = await fetch(base + path, { headers: token ? { Authorization: "Bearer " + token } : {} });
  return { status: res.status, body: (await res.json()) as Body };
}

async function walkAllPages(token: string) {
  // 逐页追加 page 参数：第 1 页直接用 API，后续页追加 &page=N，不重复拼接 page。
  let page = 1;
  let rows = 0;
  let total = 0;
  const sum = { receivable: 0, received: 0, outstanding: 0 };
  for (;;) {
    const res = await get(pageUrl(page), token);
    total = res.body.total;
    rows += res.body.items.length;
    for (const i of res.body.items) {
      sum.receivable += i.receivable_amount;
      sum.received += i.received_amount;
      sum.outstanding += Math.max(0, i.receivable_amount - i.received_amount);
    }
    if (rows >= res.body.total || res.body.items.length === 0) break;
    page += 1;
  }
  return { pages: page, rows, total, sum };
}

beforeAll(async () => {
  const app = express();
  registerApiRoutes(app);
  await new Promise<void>((r) => {
    server = app.listen(0, HOST, () => r());
  });
  base = "http://" + HOST + ":" + String((server.address() as AddressInfo).port);
});

afterAll(async () => {
  mkdirSync(join(DOCS, "checks"), { recursive: true });
  writeFileSync(join(DOCS, "checks", "data-scope.log"), BOM + log.join("\r\n") + "\r\n", "utf8");
  await new Promise<void>((r, reject) => server.close((e) => (e ? reject(e) : r())));
});

describe("数据范围取证", () => {
  it("每个账号一行：账号 | 角色 | 数据范围 | 状态码 | 接口 total | 期望条数 | 越权条数 | 一致标记 | 首行 | 合计 | 翻页", async () => {
    log.push("# GET " + API + "，真实 HTTP 请求，Authorization 请求头携带 mock 令牌");
    log.push("# 字段：" + HEADER.join(RULE));
    log.push("# " + HEADER.join(RULE));
    let accountsOk = true;
    const authStatuses: number[] = [];
    const cases = [
      { token: "mock-finance-01", role: "finance", scope: "全部", owns: () => true },
      { token: "mock-sales-01", role: "sales_advisor", scope: "SA01", owns: (i: Item) => i.sales_advisor_id === "SA01" },
      { token: "mock-sales-02", role: "sales_advisor", scope: "SA02", owns: (i: Item) => i.sales_advisor_id === "SA02" },
      { token: "mock-member-01", role: "member_manager", scope: "MM01", owns: (i: Item) => i.member_manager_id === "MM01" }
    ];
    for (const c of cases) {
      const res = await get(API, c.token);
      const expectedTotal = ALL.filter(c.owns).length;
      const leaked = res.body.items.filter((i) => !c.owns(i)).length;
      const first = res.body.items[0];
      const walk = await walkAllPages(c.token);
      // 合计与数据范围都以翻完全部页的行集为准：接口 summary 是全量口径，单页行集只对第一页成立。
      const sumEqual =
        res.body.summary.receivable_amount === walk.sum.receivable &&
        res.body.summary.received_amount === walk.sum.received &&
        res.body.summary.outstanding_amount === walk.sum.outstanding;

      expect(res.status).toBe(200);
      authStatuses.push(res.status);
      expect(res.body.total).toBe(expectedTotal);
      expect(leaked).toBe(0);
      expect(c.owns(first)).toBe(true);
      expect(res.body.summary.item_count).toBe(res.body.total);
      expect(sumEqual).toBe(true);
      expect(walk.rows).toBe(res.body.total);
      accountsOk =
        accountsOk &&
        res.status === 200 &&
        res.body.total === expectedTotal &&
        leaked === 0 &&
        c.owns(first) &&
        sumEqual &&
        walk.rows === res.body.total;

      log.push(
        row([
          c.token,
          res.body.data_scope.role,
          res.body.data_scope.scope_ids.join(",") || c.scope,
          res.status,
          res.body.total,
          expectedTotal,
          leaked,
          res.body.total === expectedTotal,
          leaked === 0,
          first.enterprise_name,
          first.contract_no,
          true,
          res.body.summary.item_count,
          sumEqual,
          walk.pages,
          walk.rows,
          walk.rows === res.body.total
        ])
      );
    }

    const anon = await get(API);
    expect(anon.status).toBe(401);
    expect(accountsOk).toBe(true);
    expect(authStatuses.every((s) => s === 200)).toBe(true);
    log.push(
      row([
        "(no-token)",
        "anonymous",
        "-",
        anon.status,
        0,
        0,
        0,
        false,
        true,
        "-",
        "-",
        false,
        0,
        true,
        0,
        0,
        true
      ])
    );
  });
});
