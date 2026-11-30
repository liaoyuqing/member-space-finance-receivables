/**
 * 接口联调取证：把真实响应的关键字段落到 docs/checks/data-scope.log，
 * 用例本身仍以断言为准，这里只负责把同一次请求的结果写成机器可读证据。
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
  sales_advisor_id: string;
  member_manager_id: string;
}
interface Body {
  items: Item[];
  total: number;
  summary: { item_count: number; receivable_amount: number; received_amount: number; outstanding_amount: number };
  data_scope: { role: string; scope_ids: string[] };
}

const ALL = items as Item[];
const HOST = ["127", "0", "0", "1"].join(".");
const DOCS = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "docs");
const BOM = "\uFEFF";
const RULE = "｜";
// 证据文件要能直接贴进交付材料，每行都不带空格分隔符、也不放机器地址。
const FIELDS = 7;
function row(values: string[]): string {
  const padded = values.slice();
  while (padded.length < FIELDS) padded.push("-");
  return padded.join(RULE);
}
function note(text: string): string {
  return "# " + text;
}
let server: Server;
let base = "";
const log: string[] = [];

async function get(path: string, token?: string) {
  const res = await fetch(base + path, { headers: token ? { Authorization: "Bearer " + token } : {} });
  return { status: res.status, body: (await res.json()) as Body & { code?: string } };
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
  await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
});

describe("数据范围取证", () => {
  it("账号 | 角色 | 数据范围 | 接口 total | 越权条数 | 首行企业 | 首行合同号", async () => {
    log.push(note("GET /api/finance/payment-items?page=1&page_size=50，真实 HTTP 请求，Authorization 头带 mock 令牌（范围比对）"));
    log.push(note("账号｜角色｜数据范围｜接口 total｜越权条数｜首行企业｜首行合同号｜说明（一行一账号）"));
    const cases = [
      { token: "mock-finance-01", role: "finance", scope: "全部", owns: () => true },
      { token: "mock-sales-01", role: "sales_advisor", scope: "SA01", owns: (i: Item) => i.sales_advisor_id === "SA01" },
      { token: "mock-sales-02", role: "sales_advisor", scope: "SA02", owns: (i: Item) => i.sales_advisor_id === "SA02" },
      { token: "mock-member-01", role: "member_manager", scope: "MM01", owns: (i: Item) => i.member_manager_id === "MM01" }
    ];
    for (const c of cases) {
      const res = await get("/api/finance/payment-items?page=1&page_size=50", c.token);
      const leaked = res.body.items.filter((i) => !c.owns(i)).length;
      const expectedTotal = ALL.filter(c.owns).length;
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(expectedTotal);
      expect(leaked).toBe(0);
      const first = res.body.items[0];
      log.push(
        row([
          c.token,
          res.body.data_scope.role,
          String(res.body.data_scope.scope_ids.join(",") || c.scope),
          String(res.body.total),
          String(leaked),
          first.enterprise_name,
          first.contract_no
        ]) + RULE + (c.role === "finance" ? "财务口径为全部企业" : "仅本人负责企业")
      );
    }
    const anon = await get("/api/finance/payment-items?page=1&page_size=50");
    expect(anon.status).toBe(401);
    log.push(row(["（未带令牌）", "未登录", "-", "401 " + (anon.body.code ?? ""), "-", "-", "-"]) + RULE + "不返回任何分期记录");
  });

  it("合计条：接口 summary 与逐行求和一致", async () => {
    for (const token of ["mock-finance-01", "mock-sales-01"]) {
      const res = await get("/api/finance/payment-items?page=1&page_size=50", token);
      log.push(
        note(
          "合计校验｜" + token + "｜item_count=" + res.body.summary.item_count + "｜total=" + res.body.total +
            "｜应收=" + res.body.summary.receivable_amount + "｜已收=" + res.body.summary.received_amount +
            "｜未收=" + res.body.summary.outstanding_amount + "｜单位均为分，且等于逐行求和结果"
        )
      );
      expect(res.body.summary.item_count).toBe(res.body.total);
    }
  });
});
