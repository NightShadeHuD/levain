import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test } from "vitest";
// @ts-expect-error scripts/size.mjs is plain ESM with no declaration file.
import { measureDist } from "../scripts/size.mjs";

interface SizeResult {
  ok: boolean;
  hasIndex: boolean;
  bytes: number;
  kb: number;
  limitKb: number;
}

const checkDist = measureDist as (dir?: string, limitKb?: number) => SizeResult;

test("release: built dist stays under 500 KB with no runtime dependencies", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
    dependencies?: Record<string, string>;
    scripts?: Record<string, string>;
  };
  expect(pkg.dependencies ?? {}).toEqual({});
  expect(pkg.scripts?.size).toBe("node scripts/size.mjs");

  const temp = mkdtempSync(join(tmpdir(), "levain-size-"));
  try {
    const missingDir = join(temp, "missing");
    expect(checkDist(missingDir)).toEqual({
      ok: false,
      hasIndex: false,
      bytes: 0,
      kb: 0,
      limitKb: 500,
    });

    const noIndexDir = join(temp, "no-index");
    mkdirSync(noIndexDir, { recursive: true });
    writeFileSync(join(noIndexDir, "app.js"), Buffer.alloc(1025, 0x61));
    expect(checkDist(noIndexDir)).toEqual({
      ok: false,
      hasIndex: false,
      bytes: 1025,
      kb: 2,
      limitKb: 500,
    });

    const underDir = join(temp, "under");
    mkdirSync(join(underDir, "assets"), { recursive: true });
    writeFileSync(join(underDir, "index.html"), "<!doctype html>");
    writeFileSync(join(underDir, "assets", "app.js"), Buffer.alloc(498 * 1024, 0x61));
    const under = checkDist(underDir);
    expect(under.ok).toBe(true);
    expect(under.hasIndex).toBe(true);
    expect(under.kb).toBe(499);

    const atLimitDir = join(temp, "at-limit");
    mkdirSync(atLimitDir, { recursive: true });
    writeFileSync(join(atLimitDir, "index.html"), Buffer.alloc(500 * 1024, 0x61));
    const atLimit = checkDist(atLimitDir);
    expect(atLimit.ok).toBe(false);
    expect(atLimit.hasIndex).toBe(true);
    expect(atLimit.kb).toBe(500);

    let cliFailStatus: number | undefined;
    let cliFailOut = "";
    try {
      execFileSync(process.execPath, [resolve("scripts/size.mjs")], {
        cwd: temp,
        encoding: "utf8",
      });
    } catch (err) {
      const error = err as { status?: number; stdout?: string };
      cliFailStatus = error.status;
      cliFailOut = error.stdout ?? "";
    }
    expect(cliFailStatus).toBe(1);
    expect(cliFailOut.trim()).toBe("dist: 0 KB");
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }

  if (!existsSync("dist/index.html")) {
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
    execFileSync(npmCmd, ["run", "build"], { encoding: "utf8" });
  }
  expect(existsSync("dist/index.html")).toBe(true);

  const output = execFileSync(process.execPath, ["scripts/size.mjs"], { encoding: "utf8" }).trim();
  const match = /^dist: (\d+) KB$/.exec(output);
  expect(match).not.toBeNull();
  const kb = Number(match![1]);
  expect(kb).toBeGreaterThan(0);
  expect(kb).toBeLessThan(500);

  const real = checkDist("dist");
  expect(real.ok).toBe(true);
  expect(real.hasIndex).toBe(true);
  expect(real.kb).toBe(kb);
  expect(real.bytes).toBeGreaterThan(1024);
});
