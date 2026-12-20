import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const blocked = [
  "lucide", "lucide-react", "@phosphor-icons/react", "react-icons", "mingcute",
  "@heroicons/react", "@fortawesome/fontawesome-svg-core", "material-icons",
  "@tabler/icons-react", "remixicon", "@iconify/react", "bootstrap-icons",
];
const isIconLibrary = (name) => blocked.includes(name);
const read = (file) => readFileSync(file, "utf8");
function sources(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = join(folder, entry.name);
    if (entry.isDirectory()) return sources(file);
    return /\.(?:ts|tsx|js|mjs|css|html)$/.test(file) && !/\.test\./.test(file) ? [file] : [];
  });
}

describe("Runtime icon ownership", () => {
  it("does not install icon libraries directly or transitively", () => {
    const manifest = JSON.parse(read("package.json"));
    const lock = JSON.parse(read("package-lock.json"));
    const direct = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.optionalDependencies });
    const transitive = Object.keys(lock.packages).map((path) => path.split("node_modules/").at(-1));
    expect([...new Set([...direct, ...transitive].filter(isIconLibrary))]).toEqual([]);
  });

  it("does not import or load libraries in app chrome or static pages", () => {
    const files = ["index.html", ...["src", "public", "docs"].flatMap(sources)];
    const bad = [];
    for (const file of files) {
      const src = read(file);
      const matches = src.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["']([^"']+)["']/g);
      for (const [, specifier] of matches) {
        const name = specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
        if (isIconLibrary(name)) bad.push([file, specifier]);
      }
      if (/https?:\/\/[^"'\s]*(?:lucide|phosphor-icons|fontawesome|iconify|mingcute|material-icons|react-icons)(?:[\/@\d.-]|$)/i.test(src)) bad.push([file, "external icon library URL"]);
    }
    expect(bad).toEqual([]);
    expect(read("docs/index.html")).toContain('data-rust-icon="download"');
  });
});
