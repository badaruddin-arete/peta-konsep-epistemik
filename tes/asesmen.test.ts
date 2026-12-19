import { describe, expect, test } from "bun:test";
import * as fc from "fast-check";
import { pembangkitAcak } from "../src/inti/acak.ts";
import { GalatAsesmen, jalankanAsesmen, SesiAsesmen, siswaSimulasi } from "../src/inti/asesmen.ts";
import { bangunRuang, dariMasker, enumerasiKeadaan } from "../src/inti/ruang.ts";
import { kecil, kurikulumArb } from "./bantu.ts";

const tanpaGalat = { ceroboh: 0, tebak: 0 } as const;

describe("SesiAsesmen pada kurikulum belah ketupat", () => {
  const r = bangunRuang(kecil());

  test("distribusi awal seragam atas enam keadaan", () => {
    const s = new SesiAsesmen(r);
    expect(s.keyakinan).toBeCloseTo(1 / 6, 12);
    // Konsep a dikuasai di 5 dari 6 keadaan: 5/6·0,9 + 1/6·0,1 = 23/30.
    expect(s.peluangBenar("a")).toBeCloseTo(23 / 30, 12);
    // Konsep d hanya di Q: 1/6·0,9 + 5/6·0,1 = 7/30.
    expect(s.peluangBenar("d")).toBeCloseTo(7 / 30, 12);
  });

  test("aturan belah-dua memilih butir yang peluang benarnya terdekat ke 0,5", () => {
    const s = new SesiAsesmen(r);
    // b dan c: 3/6 keadaan → 0,5·0,9 + 0,5·0,1 = 0,5 tepat; b menang karena lebih dulu.
    expect(s.butirBerikut()).toBe("b");
  });

  test("pembaruan Bayes: jawaban benar pada b menaikkan peluang konsep b", () => {
    const s = new SesiAsesmen(r);
    s.jawab(true);
    const h = s.hasil();
    // Posterior ∝ 0,9 pada {ab, abc, abcd} dan 0,1 pada {∅, a, ac}: P(b) = 2,7/3 = 0,9.
    expect(h.marginal.get("b")).toBeCloseTo(0.9, 12);
    expect(h.langkah).toEqual([
      { konsep: "b", benar: true, peluangBenar: 0.5, keyakinan: expect.any(Number) },
    ]);
  });

  test("tanpa galat dan ambang 1, keadaan sebenarnya ditemukan tepat", () => {
    const sebenarnya = new Set(["a", "c"]);
    const h = jalankanAsesmen(r, (q) => sebenarnya.has(q), { parameter: tanpaGalat, ambang: 1 });
    expect([...h.keadaan].sort()).toEqual(["a", "c"]);
    expect(h.keyakinan).toBe(1);
    expect(h.entropiBit).toBe(0);
  });

  test("menolak parameter dan opsi di luar rentang", () => {
    expect(() => new SesiAsesmen(r, { parameter: { ceroboh: 0.5, tebak: 0.1 } })).toThrow(
      /ceroboh/,
    );
    expect(() => new SesiAsesmen(r, { parameter: { ceroboh: 0.1, tebak: -0.1 } })).toThrow(/tebak/);
    expect(() => new SesiAsesmen(r, { ambang: 0 })).toThrow(/Ambang/);
    expect(() => new SesiAsesmen(r, { ambang: 1.5 })).toThrow(/Ambang/);
    expect(() => new SesiAsesmen(r, { maksButir: -1 })).toThrow(/maksButir/);
    expect(() => new SesiAsesmen(r, { maksButir: 1.5 })).toThrow(/maksButir/);
  });

  test("maksButir 0 berarti tidak ada butir; menjawab saat selesai ditolak", () => {
    const s = new SesiAsesmen(r, { maksButir: 0 });
    expect(s.selesai).toBe(true);
    expect(() => s.jawab(true)).toThrow(GalatAsesmen);
  });

  test("tanpa galat, jawaban yang mengunci keadaan langsung menghentikan asesmen", () => {
    const s = new SesiAsesmen(r, { parameter: tanpaGalat, ambang: 1 });
    expect(s.butirBerikut()).toBe("b");
    s.jawab(true); // b dikuasai → tersisa {ab, abc, abcd}
    expect(s.butirBerikut()).toBe("c");
    s.jawab(false); // c belum → tersisa {ab}
    expect(s.selesai).toBe(true);
    expect(s.hasil().keadaan).toEqual(["a", "b"]);

    const t = new SesiAsesmen(r, { parameter: tanpaGalat, ambang: 1 });
    t.jawab(false); // b belum → tersisa {∅, a, ac}; P(a) = 2/3 dan P(c) = 1/3 sama jauh dari 0,5, a menang urutan
    expect(t.butirBerikut()).toBe("a");
    t.jawab(false); // a belum → tersisa {∅}
    expect(t.selesai).toBe(true);
    expect(t.hasil().keadaan).toEqual([]);
    expect(() => t.jawab(true)).toThrow(/sudah selesai/);
  });
});

describe("sifat asesmen (uji properti)", () => {
  test("tanpa galat, setiap keadaan sebenarnya pada DAG acak ditemukan tepat", () => {
    fc.assert(
      fc.property(kurikulumArb(8), fc.nat(), (k, i) => {
        const r = bangunRuang(k);
        const semua = enumerasiKeadaan(r);
        const sebenarnya = new Set(dariMasker(r, semua[i % semua.length] ?? 0n));
        const h = jalankanAsesmen(r, (q) => sebenarnya.has(q), {
          parameter: tanpaGalat,
          ambang: 1,
        });
        return h.keadaan.length === sebenarnya.size && h.keadaan.every((q) => sebenarnya.has(q));
      }),
    );
  });

  test("distribusi tetap ternormalisasi dan marginal di [0, 1] di bawah jawaban acak", () => {
    fc.assert(
      fc.property(kurikulumArb(7), fc.array(fc.boolean(), { maxLength: 7 }), (k, jawaban) => {
        const r = bangunRuang(k);
        const s = new SesiAsesmen(r, { ambang: 1 });
        for (const j of jawaban) {
          if (s.selesai) {
            break;
          }
          s.jawab(j);
        }
        const h = s.hasil();
        return (
          h.keyakinan > 0 &&
          h.keyakinan <= 1 + 1e-12 &&
          [...h.marginal.values()].every((p) => p >= -1e-12 && p <= 1 + 1e-12) &&
          h.entropiBit >= -1e-12
        );
      }),
    );
  });

  test("butir terpilih memang meminimalkan |P(benar) − 0,5| di antara butir tersisa", () => {
    fc.assert(
      fc.property(kurikulumArb(7), fc.array(fc.boolean(), { maxLength: 4 }), (k, jawaban) => {
        const r = bangunRuang(k);
        const s = new SesiAsesmen(r, { ambang: 1 });
        const ditanya = new Set<string>();
        for (const j of jawaban) {
          const q = s.butirBerikut();
          if (q === null) {
            return true;
          }
          ditanya.add(q);
          s.jawab(j);
        }
        const q = s.butirBerikut();
        if (q === null) {
          return true;
        }
        const jarak = Math.abs(s.peluangBenar(q) - 0.5);
        return r.urutan
          .filter((x) => !ditanya.has(x))
          .every((x) => Math.abs(s.peluangBenar(x) - 0.5) >= jarak - 1e-9);
      }),
    );
  });
});

describe("simulasi dengan galat (β = η = 0,1)", () => {
  test("siswa simulasi dapat diulang dari benih yang sama", () => {
    const k = new Set(["a"]);
    const p = { ceroboh: 0.1, tebak: 0.1 };
    const s1 = siswaSimulasi(k, p, pembangkitAcak(7));
    const s2 = siswaSimulasi(k, p, pembangkitAcak(7));
    const urut = ["a", "b", "a", "c", "a", "d"];
    expect(urut.map(s1)).toEqual(urut.map(s2));
    expect(() => pembangkitAcak(1.5)).toThrow(RangeError);
  });
});
