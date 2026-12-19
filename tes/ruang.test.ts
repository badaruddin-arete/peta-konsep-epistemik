import { describe, expect, test } from "bun:test";
import * as fc from "fast-check";
import { bacaKurikulum } from "../src/inti/kurikulum.ts";
import {
  adalahKeadaan,
  bangunRuang,
  dariMasker,
  enumerasiKeadaan,
  GalatRuang,
  keMasker,
  pinggirDalam,
  pinggirLuar,
  ukuran,
} from "../src/inti/ruang.ts";
import { kecil, kurikulumArb } from "./bantu.ts";

describe("ruang pengetahuan pada kurikulum belah ketupat", () => {
  const r = bangunRuang(kecil());
  const himpunan = (ids: string[]) => keMasker(r, ids);

  test("tepat enam keadaan: ∅, {a}, {a,b}, {a,c}, {a,b,c}, Q", () => {
    const daftar = enumerasiKeadaan(r)
      .map((m) => dariMasker(r, m).join(""))
      .sort();
    expect(daftar).toEqual(["", "a", "ab", "abc", "abcd", "ac"]);
  });

  test("adalahKeadaan menolak himpunan yang melompati prasyarat", () => {
    expect(adalahKeadaan(r, himpunan(["a", "b"]))).toBe(true);
    expect(adalahKeadaan(r, himpunan(["b"]))).toBe(false);
    expect(adalahKeadaan(r, himpunan(["a", "b", "d"]))).toBe(false);
  });

  test("pinggir luar dan pinggir dalam", () => {
    expect(pinggirLuar(r, 0n)).toEqual(["a"]);
    expect(pinggirLuar(r, himpunan(["a", "b"]))).toEqual(["c"]);
    expect(pinggirLuar(r, himpunan(["a", "b", "c"]))).toEqual(["d"]);
    expect(pinggirDalam(r, himpunan(["a", "b", "c"]))).toEqual(["b", "c"]);
    expect(pinggirDalam(r, himpunan(["a"]))).toEqual(["a"]);
    expect(pinggirDalam(r, 0n)).toEqual([]);
  });

  test("keMasker menolak id asing; ukuran menghitung anggota", () => {
    expect(() => keMasker(r, ["z"])).toThrow(GalatRuang);
    expect(ukuran(himpunan(["a", "c", "d"]))).toBe(3);
    expect(ukuran(0n)).toBe(0);
  });

  test("enumerasi berhenti dengan galat jelas di atas batas", () => {
    const lebar = bangunRuang(
      bacaKurikulum({
        judul: "Lebar",
        konsep: Array.from({ length: 12 }, (_, i) => ({ id: `k${i}`, nama: `K${i}` })),
      }),
    );
    expect(enumerasiKeadaan(lebar)).toHaveLength(4096);
    expect(() => enumerasiKeadaan(lebar, 1000)).toThrow(/melebihi 1000 keadaan/);
  });
});

describe("sifat ruang belajar (uji properti pada DAG acak)", () => {
  test("setiap keadaan hasil enumerasi sah, unik, dan memuat ∅ serta Q", () => {
    fc.assert(
      fc.property(kurikulumArb(), (k) => {
        const r = bangunRuang(k);
        const semua = enumerasiKeadaan(r);
        const penuh = (1n << BigInt(r.urutan.length)) - 1n;
        return (
          new Set(semua).size === semua.length &&
          semua.every((m) => adalahKeadaan(r, m)) &&
          semua.includes(0n) &&
          semua.includes(penuh)
        );
      }),
    );
  });

  test("enumerasi lengkap: sama dengan penyaringan seluruh 2^n himpunan bagian", () => {
    fc.assert(
      fc.property(kurikulumArb(8), (k) => {
        const r = bangunRuang(k);
        const n = r.urutan.length;
        let banyak = 0;
        for (let m = 0n; m < 1n << BigInt(n); m++) {
          if (adalahKeadaan(r, m)) {
            banyak++;
          }
        }
        return banyak === enumerasiKeadaan(r).length;
      }),
    );
  });

  test("tertutup terhadap gabungan dan irisan", () => {
    fc.assert(
      fc.property(kurikulumArb(), fc.nat(), fc.nat(), (k, i, j) => {
        const r = bangunRuang(k);
        const semua = enumerasiKeadaan(r);
        const a = semua[i % semua.length] ?? 0n;
        const b = semua[j % semua.length] ?? 0n;
        return adalahKeadaan(r, a | b) && adalahKeadaan(r, a & b);
      }),
    );
  });

  test("aksesibilitas: K ∪ {q} untuk q di pinggir luar selalu keadaan; Q dicapai selangkah demi selangkah", () => {
    fc.assert(
      fc.property(kurikulumArb(), (k) => {
        const r = bangunRuang(k);
        let m = 0n;
        for (let langkah = 0; langkah < r.urutan.length; langkah++) {
          const luar = pinggirLuar(r, m);
          if (luar.length === 0 || !luar.every((q) => adalahKeadaan(r, m | keMasker(r, [q])))) {
            return false;
          }
          m |= keMasker(r, [luar[0] as string]);
        }
        return pinggirLuar(r, m).length === 0 && ukuran(m) === r.urutan.length;
      }),
    );
  });

  test("melepas satu konsep pinggir dalam tetap menghasilkan keadaan", () => {
    fc.assert(
      fc.property(kurikulumArb(), fc.nat(), (k, i) => {
        const r = bangunRuang(k);
        const semua = enumerasiKeadaan(r);
        const m = semua[i % semua.length] ?? 0n;
        return pinggirDalam(r, m).every((q) => adalahKeadaan(r, m & ~keMasker(r, [q])));
      }),
    );
  });
});
