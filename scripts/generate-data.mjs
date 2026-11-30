// 生成浏览器 mock 与服务端 mock 共用的期分数据集 src/mocks/data/payment-items.json。
// 规则集中在这一个脚本里，避免两份实现漂移；改数据只改这里再重跑 npm run data:build。
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { buildEnterprises, dueDateFor } from "../mocks/data-rules.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "src", "mocks", "data", "payment-items.json");

const FEE_TYPES = ["场地租金", "会员服务费", "增值服务费"];
const RECEIVABLE_BASE = [180000, 260000, 305000, 120000, 98000, 450000];
const RECEIVED_RATIO = [0, 0, 0.35, 1, 0.6, 1, 0.15, 1];

function pad(n, width) {
  return String(n).padStart(width, "0");
}

export function buildItems() {
  const enterprises = buildEnterprises();
  const items = [];
  let seq = 0;
  enterprises.forEach((ent, entIndex) => {
    const periods = entIndex < 80 ? 2 : 1;
    for (let p = 1; p <= periods; p += 1) {
      seq += 1;
      const dueDate = dueDateFor(entIndex, p);
      const feeType = FEE_TYPES[(entIndex + p) % FEE_TYPES.length];
      const receivable = RECEIVABLE_BASE[seq % 6] + p * 3000;
      const received = Math.round((receivable * RECEIVED_RATIO[seq % 8]) / 100) * 100;
      const outstanding = receivable - received;
      let status;
      if (outstanding <= 0) status = "paid";
      else if (dueDate < "2026-11-30") status = "overdue";
      else status = received > 0 ? "partial" : "unpaid";
      const roll = (entIndex * 7 + p) % 10;
      let invoiceStatus = "uninvoiced";
      if (roll < 4) invoiceStatus = "invoiced";
      else if (roll === 9) invoiceStatus = "voided";
      items.push({
        id: "PI-" + pad(seq, 4),
        org_id: "ORG-MEMBERSPACE",
        site_id: "SITE-" + pad((entIndex % 3) + 1, 2),
        enterprise_name: ent.name,
        contract_no: ent.contractNo,
        period_no: p,
        fee_type: feeType,
        due_date: dueDate,
        receivable_amount: receivable,
        received_amount: received,
        outstanding_amount: outstanding,
        status,
        invoice_status: invoiceStatus,
        sales_advisor_id: ent.sales.id,
        sales_advisor_name: ent.sales.name,
        member_manager_id: ent.manager.id,
        member_manager_name: ent.manager.name,
        floor: ent.floor,
        created_at: "2026-01-05T02:00:00Z",
        updated_at: "2026-11-28T02:00:00Z"
      });
    }
  });
  return items;
}

const items = buildItems();
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(items, null, 2) + "\n", "utf8");
const byStatus = {};
for (const i of items) byStatus[i.status] = (byStatus[i.status] || 0) + 1;
process.stdout.write("written " + items.length + " items to src/mocks/data/payment-items.json\n");
process.stdout.write("enterprises: " + new Set(items.map((i) => i.contract_no)).size + "\n");
process.stdout.write("status: " + JSON.stringify(byStatus) + "\n");
