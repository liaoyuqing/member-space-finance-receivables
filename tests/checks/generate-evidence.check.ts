// 生成机器可读证据：docs/checks/export-rows.txt。
// 由 npm run test 触发，等价于 npm run check:export；该文件只在 vitest checks 配置（含 tests）里被收集，
// 不参与页面构建的类型检查，因此用变量路径做延迟导入。
import { it } from "vitest";

const scriptPath = "../../scripts/check-export-rows.mjs";

it("生成导出与快捷筛选证据文件", async () => {
  await import(/* @vite-ignore */ scriptPath);
});
