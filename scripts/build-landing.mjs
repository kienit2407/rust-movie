// Build landing page tĩnh tại docs/: inject domain web app từ .env (VITE_WEB_APP_URL).
// Đổi domain = sửa VITE_WEB_APP_URL trong .env rồi chạy: npm run build:landing
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Ưu tiên biến môi trường (GitHub Actions secret), fallback sang .env khi chạy local.
function loadEnv() {
  if (process.env.VITE_WEB_APP_URL) {
    return { VITE_WEB_APP_URL: process.env.VITE_WEB_APP_URL };
  }
  const file = join(root, ".env");
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => {
        const i = line.indexOf("=");
        return [line.slice(0, i), line.slice(i + 1)];
      })
  );
}

const env = loadEnv();

const url = env.VITE_WEB_APP_URL ;
if (!url) {
  // Secret/chưa cấu hình: giữ nguyên domain hiện có trong docs/index.html, không fail deploy.
  console.warn("Chưa có VITE_WEB_APP_URL (secret hoặc .env) — giữ nguyên domain hiện có trong docs/index.html");
  process.exit(0);
}

const file = join(root, "docs", "index.html");
const html = readFileSync(file, "utf8");

// Thay thế idempotent: bắt cả placeholder __WEB_APP_URL__ lẫn giá trị đã inject trước đó.
const pattern = /const WEB_APP_URL = '(?:__WEB_APP_URL__|[^']*)';/;
if (!pattern.test(html)) {
  console.error("Không tìm thấy dòng 'const WEB_APP_URL = ...' trong docs/index.html");
  process.exit(1);
}

writeFileSync(file, html.replace(pattern, `const WEB_APP_URL = '${url}';`));
console.log(`✓ Đã inject VITE_WEB_APP_URL=${url} vào docs/index.html`);