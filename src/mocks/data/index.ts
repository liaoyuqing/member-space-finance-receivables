import items from "./payment-items.json";
import type { PaymentItem } from "../../types";

/**
 * 虚拟数据集：约 100 家会员企业、180 条分期。
 * 由 scripts/generate-data.mjs 生成，浏览器 mock 与服务端 mock 共用同一份 JSON。
 */
export const MOCK_ALL_ITEMS = items as PaymentItem[];

export function resetMockData(): readonly PaymentItem[] {
  return MOCK_ALL_ITEMS;
}
