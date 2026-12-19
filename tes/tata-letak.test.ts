import { describe, expect, test } from "bun:test";
import * as fc from "fast-check";
import { bacaKurikulum, leluhur, urutanTopologis } from "../src/inti/kurikulum.ts";
import { aturTataLetak, hitungPersilangan, UKURAN_BAWAAN } from "../src/inti/tata-letak.ts";
import { kecil, kurikulumArb } from "./bantu.ts";

describe("aturTataLetak", () => {
  test("belah ketupat: tiga lapis, b dan c sejajar, ukuran kanvas tepat", () => {
    const t = aturTataLetak(kecil());
    expect(t.lapisan).toEqual([["a"], ["b", "c"], ["d"]]);
    const {
      lebarSimpul: w,
      tinggiSimpul: h,
      jarakLapis: g,
      jarakBaris: r,
      tepi: e,
    } = UKURAN_BAWAAN;
    expect(t.lebar).toBe(2 * e + 3 * w + 2 * g);
    expect(t.tinggi).toBe(2 * e + 2 * h + r);
    // a berada di tengah vertikal kolom pertama.
    expect(t.simpul.get("a")?.y).toBe(e + (h + r) / 2);
    expect(t.persilangan).toBe(0);
  });

  test("barisentrik menghapus persilangan yang ada pada urutan deklarasi", () => {
    // Urutan deklarasi a1,a2 lalu b2 (anak a2) sebelum b1 (anak a1) → 1 persilangan awal.
    const k = bacaKurikulum({
      judul: "Silang",
      konsep: [
        { id: "a1", nama: "A1" },
        { id: "a2", nama: "A2" },
        { id: "b2", nama: "B2", prasyarat: ["a2"] },
        { id: "b1", nama: "B1", prasyarat: ["a1"] },
      ],
    });
    const awal = [
      ["a1", "a2"],
      ["b2", "b1"],
    ];
    expect(
      hitungPersilangan(awal, [
        ["a1", "b1"],
        ["a2", "b2"],
      ]),
    ).toBe(1);
    const t = aturTataLetak(k);
    expect(t.persilangan).toBe(0);
    expect(t.lapisan[1]).toEqual(["b1", "b2"]);
  });

  test("sisi lintas-lapis tidak dihitung sebagai persilangan antar-lapis bertetangga", () => {
    expect(hitungPersilangan([["a"], ["b"], ["c"]], [["a", "c"]])).toBe(0);
  });
});

describe("sifat tata letak (uji properti)", () => {
  test("setiap sisi mengarah ke lapis yang lebih kanan; semua konsep tersusun sekali", () => {
    fc.assert(
      fc.property(kurikulumArb(10), (k) => {
        const t = aturTataLetak(k);
        const semua = t.lapisan.flat();
        return (
          semua.length === k.konsep.length &&
          new Set(semua).size === semua.length &&
          t.sisi.every(([a, b]) => (t.simpul.get(a)?.x ?? 0) < (t.simpul.get(b)?.x ?? 0))
        );
      }),
    );
  });

  test("persilangan tidak pernah lebih banyak daripada urutan topologis awal", () => {
    fc.assert(
      fc.property(kurikulumArb(10), (k) => {
        const t = aturTataLetak(k);
        const lapis = new Map<string, number>();
        for (const id of urutanTopologis(k)) {
          const pr = [...leluhur(k, id)];
          lapis.set(id, pr.length === 0 ? 0 : 1 + Math.max(...pr.map((p) => lapis.get(p) ?? 0)));
        }
        const awal: string[][] = Array.from({ length: t.lapisan.length }, () => []);
        for (const id of urutanTopologis(k)) {
          awal[lapis.get(id) ?? 0]?.push(id);
        }
        return t.persilangan <= hitungPersilangan(awal, t.sisi);
      }),
    );
  });

  test("simpul dalam satu lapis tidak bertumpuk", () => {
    fc.assert(
      fc.property(kurikulumArb(10), (k) => {
        const t = aturTataLetak(k);
        return t.lapisan.every((l) =>
          l.every((id, j) => {
            if (j === 0) {
              return true;
            }
            const atas = t.simpul.get(l[j - 1] as string);
            const ini = t.simpul.get(id);
            return (ini?.y ?? 0) - (atas?.y ?? 0) >= UKURAN_BAWAAN.tinggiSimpul;
          }),
        );
      }),
    );
  });
});
