// app/mocks 下的接口桩是原生 .mjs，这里给出最小类型声明供接口联调测试使用。
declare module "*/mocks/api-handler.mjs" {
  import type { Express } from "express";
  export function registerApiRoutes(app: Express): unknown[];
}
declare module "*/mocks/payment-items-contract.mjs" {
  export const ALL_ITEMS: unknown[];
  const anything: Record<string, unknown>;
  export default anything;
}
