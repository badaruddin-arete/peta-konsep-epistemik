import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bangunSitus } from "../alat/bangun-situs.ts";

const tujuan = mkdtempSync(join(tmpdir(), "pke-situs-"));
afterAll(() => rmSync(tujuan, { recursive: true, force: true }));

describe("situs statis", () => {
  test("berkas yang diterbitkan lengkap dan tidak memuat sumber dari luar", async () => {
    await bangunSitus(tujuan);
    const html = readFileSync(join(tujuan, "index.html"), "utf8");
    const js = readFileSync(join(tujuan, "app.js"), "utf8");
    expect(readFileSync(join(tujuan, "gaya.css"), "utf8").length).toBeGreaterThan(0);
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("script-src 'self'");
    expect(html).not.toMatch(/<(script|link)[^>]+(src|href)="https?:/);
    expect(js).not.toContain("innerHTML");
    expect(js).not.toMatch(/\bfetch\(/);
  });
});
