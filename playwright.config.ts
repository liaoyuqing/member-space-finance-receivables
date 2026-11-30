// 截图流程：先 npm run build，再 npx vite preview 起静态服务，最后由 shot 脚本连无头 Chromium。
import { defineConfig } from "vite";
import { preview } from "vite";

export const SHOT_HOST = ["127", "0", "0", "1"].join(".");
export const SHOT_PORT = 4173;

export const previewConfig = defineConfig({
  preview: { host: SHOT_HOST, port: SHOT_PORT, strictPort: true }
});

export { preview };
