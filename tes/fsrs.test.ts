import { describe, expect, test } from "bun:test";
import * as fc from "fast-check";
import {
  BOBOT_FSRS5,
  intervalBerikut,
  type KondisiMemori,
  kondisiAwal,
  kondisiBerikut,
  type Nilai,
  pengubahInterval,
  retensi,
  tinjauUlang,
} from "../src/inti/fsrs.ts";
import emas from "./data/fsrs-emas.json" with { type: "json" };

type Langkah = {
  hari: number;
  nilai: Nilai;
  stabilitas: number;
  kesulitan: number;
  interval: number;
};

describe("FSRS-5: kesesuaian dengan vektor emas ts-fsrs 4.7.1", () => {
  test("bobot bawaan berjumlah 19 dan sama persis dengan rujukan", () => {
    expect(BOBOT_FSRS5).toHaveLength(19);
    expect(BOBOT_FSRS5[0]).toBe(0.40255);
    expect(BOBOT_FSRS5[18]).toBe(0.6621);
  });

  const urutan = emas.urutan as Langkah[][];
  urutan.forEach((langkah, i) => {
    test(`urutan emas #${i + 1} (${langkah.length} tinjauan)`, () => {
      let m: KondisiMemori | null = null;
      for (const l of langkah) {
        m = m === null ? kondisiAwal(l.nilai) : kondisiBerikut(m, l.hari, l.nilai);
        expect(m.stabilitas).toBeCloseTo(l.stabilitas, 7);
        expect(m.kesulitan).toBeCloseTo(l.kesulitan, 7);
        expect(intervalBerikut(m.stabilitas)).toBe(l.interval);
      }
    });
  });

  test("kurva lupa sesuai rujukan", () => {
    for (const k of emas.kurva) {
      expect(retensi(k.t, k.s)).toBeCloseTo(k.r, 8);
    }
  });

  test("pengubah interval dan interval untuk beberapa retensi target", () => {
    for (const r of emas.interval) {
      expect(pengubahInterval(r.retensi)).toBeCloseTo(r.pengubah, 8);
      expect(intervalBerikut(10, r.retensi)).toBe(r.s10);
      expect(intervalBerikut(250, r.retensi)).toBe(r.s250);
    }
  });
});

describe("FSRS-5: kasus tepi dan penolakan masukan", () => {
  test("retensi tepat 0,9 saat t sama dengan S (definisi stabilitas)", () => {
    expect(retensi(7, 7)).toBeCloseTo(0.9, 10);
    expect(retensi(0, 3)).toBe(1);
  });

  test("menolak hari negatif, stabilitas tidak positif, nilai di luar 1..4", () => {
    expect(() => retensi(-1, 2)).toThrow(RangeError);
    expect(() => retensi(1, 0)).toThrow(RangeError);
    expect(() => kondisiAwal(0 as Nilai)).toThrow(RangeError);
    expect(() => kondisiAwal(5 as Nilai)).toThrow(RangeError);
    expect(() => kondisiBerikut({ stabilitas: 2, kesulitan: 5 }, Number.NaN, 3)).toThrow(
      RangeError,
    );
    expect(() => kondisiBerikut({ stabilitas: 0, kesulitan: 5 }, 1, 3)).toThrow(RangeError);
    expect(() => kondisiBerikut({ stabilitas: 2, kesulitan: 0.5 }, 1, 3)).toThrow(RangeError);
  });

  test("retensi target harus di (0, 1)", () => {
    expect(() => pengubahInterval(0)).toThrow(RangeError);
    expect(() => pengubahInterval(1)).toThrow(RangeError);
    expect(() => intervalBerikut(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  test("interval dibatasi 1 sampai batas maksimum", () => {
    expect(intervalBerikut(0.01)).toBe(1);
    expect(intervalBerikut(99_999, 0.9, 365)).toBe(365);
  });

  test("tinjauUlang memutar ulang riwayat berurutan tanggal dan menghitung jatuh tempo", () => {
    const hasil = tinjauUlang([
      { tanggal: "2026-01-01", nilai: 3 },
      { tanggal: "2026-01-04", nilai: 3 },
    ]);
    // Nilai acuan dihitung dengan ts-fsrs 4.7.1: next_state(null,0,3) lalu next_state(m,3,3).
    expect(hasil.memori.stabilitas).toBeCloseTo(10.73892592, 8);
    expect(hasil.memori.kesulitan).toBeCloseTo(5.27296793, 8);
    expect(hasil.terakhir).toBe("2026-01-04");
    expect(hasil.intervalHari).toBe(11);
    expect(hasil.jatuhTempo).toBe("2026-01-15");
  });

  test("tinjauUlang menolak riwayat kosong, tanggal rusak, dan tanggal mundur", () => {
    expect(() => tinjauUlang([])).toThrow(RangeError);
    expect(() => tinjauUlang([{ tanggal: "2026-02-30", nilai: 3 }])).toThrow(RangeError);
    expect(() => tinjauUlang([{ tanggal: "01-01-2026", nilai: 3 }])).toThrow(RangeError);
    expect(() =>
      tinjauUlang([
        { tanggal: "2026-01-05", nilai: 3 },
        { tanggal: "2026-01-04", nilai: 3 },
      ]),
    ).toThrow(RangeError);
  });
});

describe("FSRS-5: sifat (uji properti)", () => {
  const nilaiArb = fc.constantFrom<Nilai>(1, 2, 3, 4);
  const riwayatArb = fc.array(fc.tuple(fc.integer({ min: 0, max: 400 }), nilaiArb), {
    minLength: 1,
    maxLength: 30,
  });

  test("kesulitan selalu di [1, 10] dan stabilitas di [0,01, 36500]", () => {
    fc.assert(
      fc.property(nilaiArb, riwayatArb, (awal, riwayat) => {
        let m = kondisiAwal(awal);
        for (const [hari, g] of riwayat) {
          m = kondisiBerikut(m, hari, g);
          if (m.kesulitan < 1 || m.kesulitan > 10) {
            return false;
          }
          if (m.stabilitas < 0.01 || m.stabilitas > 36_500) {
            return false;
          }
        }
        return true;
      }),
    );
  });

  test("retensi menurun monoton terhadap waktu dan naik terhadap stabilitas", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 5000, noNaN: true }),
        fc.double({ min: 0.01, max: 5000, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        (t, s, d) => {
          const r = retensi(t, s);
          return r > 0 && r <= 1 && retensi(t + d, s) <= r + 1e-8 && retensi(t, s + d) >= r - 1e-8;
        },
      ),
    );
  });

  test("pada tinjauan terlambat yang sama, nilai lebih tinggi tidak menurunkan stabilitas", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.5, max: 300, noNaN: true }),
        fc.double({ min: 1, max: 10, noNaN: true }),
        fc.integer({ min: 1, max: 400 }),
        (s, d, hari) => {
          const m = { stabilitas: s, kesulitan: d };
          const hasil = ([1, 2, 3, 4] as const).map((g) => kondisiBerikut(m, hari, g).stabilitas);
          return hasil.every((x, i) => i === 0 || x >= (hasil[i - 1] ?? 0) - 1e-6);
        },
      ),
    );
  });
});
