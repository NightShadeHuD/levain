import { existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

function sumBytes(dir) {
  if (!existsSync(dir)) return 0;
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      total += sumBytes(fullPath);
    } else if (entry.isFile()) {
      total += statSync(fullPath).size;
    }
  }
  return total;
}

export function measureDist(dir = "dist", limitKb = 500) {
  const root = resolve(dir);
  const hasIndex = existsSync(join(root, "index.html"));
  const bytes = sumBytes(root);
  const kb = Math.ceil(bytes / 1024);
  const ok = hasIndex && kb < limitKb;
  return { ok, hasIndex, bytes, kb, limitKb };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = measureDist();
  console.log(`dist: ${result.kb} KB`);
  if (!result.ok) {
    process.exit(1);
  }
}
