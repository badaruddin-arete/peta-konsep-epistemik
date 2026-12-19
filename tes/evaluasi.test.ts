import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { evaluasi } from "../alat/evaluasi.ts";
import { bacaKurikulum } from "../src/inti/kurikulum.ts";

const k = bacaKurikulum(JSON.parse(readFileSync("data/contoh-pecahan.json", "utf8")));

describe("evaluasi asesmen pada kurikulum contoh (benih tetap)", () => {
  test("tanpa derau: keadaan selalu tepat dengan jauh lebih sedikit soal daripada jumlah konsep", () => {
    const h = evaluasi(k, 200, 1, { ceroboh: 0, tebak: 0 });
    expect(h.tepat).toBe(200);
    expect(h.rerataSoal).toBeLessThan(9);
  });

  test("dengan derau 10%: model mengalahkan pembanding tanpa model", () => {
    const h = evaluasi(k, 300, 2);
    expect(h.tepat / h.percobaan).toBeGreaterThan(0.38);
    expect(h.tepat).toBeGreaterThan(1.5 * h.tepatTanpaModel);
    expect(h.rerataSalahKonsep).toBeLessThan(1.2);
  });
});
