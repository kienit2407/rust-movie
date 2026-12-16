// Build landing page tĩnh tại docs/: inject domain web app từ .env (VITE_WEB_APP_URL).
// Đổi domain = sửa VITE_WEB_APP_URL trong .env rồi chạy: npm run build:landing
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Đọc .env theo đúng quy ước VITE_ của Vite (không cần thêm dependency).
const env = Object.fromEntries(
  readFileSync(join(root, ".env"), "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i), line.slice(i + 1)];
    })
);

const url = env.VITE_WEB_APP_URL;
if (!url) {
  console.error("Thiếu VITE_WEB_APP_URL trong .env");
  process.exit(1);
}

const file = join(root, "docs", "index.html");
const html = readFileSync(file, "utf8");
if (!html.includes("__WEB_APP_URL__")) {
  console.error("Không tìm thấy placeholder __WEB_APP_URL__ trong docs/index.html");
  process.exit(1);
}

writeFileSync(file, html.replace("__WEB_APP_URL__", url));
console.log(`✓ Đã inject VITE_WEB_APP_URL=${url} vào docs/index.html`);