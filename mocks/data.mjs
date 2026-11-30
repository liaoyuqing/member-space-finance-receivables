import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// 服务端 mock 直接读浏览器端同一份 JSON 数据集，保证接口与页面看的是同一批数据。
const HERE = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = join(HERE, "..", "src", "mocks", "data", "payment-items.json");

export function buildPaymentItems() {
  return JSON.parse(readFileSync(DATA_PATH, "utf8"));
}
