import * as fc from "fast-check";
import { bacaKurikulum, type Kurikulum } from "../src/inti/kurikulum.ts";

/** Kurikulum belah ketupat: a → {b, c} → d, plus sisi transitif a → d. */
export const kecil = (): Kurikulum =>
  bacaKurikulum({
    judul: "Uji",
    konsep: [
      { id: "a", nama: "A" },
      { id: "b", nama: "B", prasyarat: ["a"] },
      { id: "c", nama: "C", prasyarat: ["a"] },
      { id: "d", nama: "D", prasyarat: ["b", "c", "a"], soal: "  Berapa 1/2 + 1/4?  " },
    ],
  });

/**
 * Kurikulum acak tanpa siklus: konsep ke-i hanya boleh mensyaratkan konsep sebelumnya,
 * sehingga setiap DAG berukuran n dapat muncul.
 */
export const kurikulumArb = (maks = 9): fc.Arbitrary<Kurikulum> =>
  fc
    .integer({ min: 1, max: maks })
    .chain((n) =>
      fc.tuple(
        ...Array.from({ length: n }, (_, i) =>
          fc.subarray(Array.from({ length: i }, (_, j) => `k${j}`)),
        ),
      ),
    )
    .map((prasyarat) =>
      bacaKurikulum({
        judul: "Acak",
        konsep: prasyarat.map((p, i) => ({ id: `k${i}`, nama: `Konsep ${i}`, prasyarat: p })),
      }),
    );
