import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// 证据脚本跑在 Node 里（生成真实 xlsx 文件），不依赖 jsdom。
export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    include: ["tests/checks/**/*.check.ts"],
    testTimeout: 60000,
    pool: "forks",
    fileParallelism: false
  },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) }
  }
});
