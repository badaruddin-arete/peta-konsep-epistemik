import { describe, expect, test } from "bun:test";
import {
  bacaKurikulum,
  banyakPenerus,
  GalatKurikulum,
  leluhur,
  sisiHasse,
  urutanTopologis,
} from "../src/inti/kurikulum.ts";
import { kecil } from "./bantu.ts";

describe("bacaKurikulum", () => {
  test("menerima kurikulum sah, merapikan teks, dan prasyarat bawaan kosong", () => {
    const k = kecil();
    expect(k.konsep).toHaveLength(4);
    expect(k.konsep[0]?.prasyarat).toEqual([]);
    expect(k.konsep[3]?.soal).toBe("Berapa 1/2 + 1/4?");
    expect("soal" in (k.konsep[0] ?? {})).toBe(false);
  });

  const kasus: Array<[string, unknown, RegExp]> = [
    ["bukan objek", [], /objek JSON/],
    ["judul kosong", { judul: " ", konsep: [{ id: "a", nama: "A" }] }, /judul/],
    ["konsep kosong", { judul: "J", konsep: [] }, /tidak kosong/],
    ["konsep bukan objek", { judul: "J", konsep: [1] }, /konsep\[0\] harus berupa objek/],
    ["id huruf besar", { judul: "J", konsep: [{ id: "A", nama: "A" }] }, /\.id/],
    ["id kosong", { judul: "J", konsep: [{ id: "", nama: "A" }] }, /\.id/],
    ["nama hilang", { judul: "J", konsep: [{ id: "a" }] }, /nama/],
    ["nama terlalu panjang", { judul: "J", konsep: [{ id: "a", nama: "x".repeat(121) }] }, /120/],
    ["soal kosong", { judul: "J", konsep: [{ id: "a", nama: "A", soal: "" }] }, /soal/],
    [
      "prasyarat bukan daftar",
      { judul: "J", konsep: [{ id: "a", nama: "A", prasyarat: "b" }] },
      /prasyarat/,
    ],
    [
      "id ganda",
      {
        judul: "J",
        konsep: [
          { id: "a", nama: "A" },
          { id: "a", nama: "B" },
        ],
      },
      /ganda: "a"/,
    ],
    [
      "prasyarat ganda",
      {
        judul: "J",
        konsep: [
          { id: "a", nama: "A" },
          { id: "b", nama: "B", prasyarat: ["a", "a"] },
        ],
      },
      /Prasyarat ganda/,
    ],
    [
      "prasyarat diri",
      { judul: "J", konsep: [{ id: "a", nama: "A", prasyarat: ["a"] }] },
      /dirinya/,
    ],
    ["prasyarat hilang", { judul: "J", konsep: [{ id: "a", nama: "A", prasyarat: ["z"] }] }, /"z"/],
    [
      "siklus",
      {
        judul: "J",
        konsep: [
          { id: "a", nama: "A", prasyarat: ["c"] },
          { id: "b", nama: "B", prasyarat: ["a"] },
          { id: "c", nama: "C", prasyarat: ["b"] },
          { id: "d", nama: "D" },
        ],
      },
      /siklus: (a → b → c → a|b → c → a → b|c → a → b → c)/,
    ],
  ];
  for (const [nama, data, pola] of kasus) {
    test(`menolak: ${nama}`, () => {
      expect(() => bacaKurikulum(data)).toThrow(GalatKurikulum);
      expect(() => bacaKurikulum(data)).toThrow(pola);
    });
  }

  test("menolak kurikulum di atas batas konsep", () => {
    const konsep = Array.from({ length: 121 }, (_, i) => ({ id: `k${i}`, nama: `K${i}` }));
    expect(() => bacaKurikulum({ judul: "J", konsep })).toThrow(/batas 120/);
  });
});

describe("struktur relasi prasyarat", () => {
  test("urutan topologis stabil terhadap urutan deklarasi", () => {
    expect(urutanTopologis(kecil())).toEqual(["a", "b", "c", "d"]);
  });

  test("leluhur dan banyak penerus", () => {
    const k = kecil();
    expect([...leluhur(k, "d")].sort()).toEqual(["a", "b", "c"]);
    expect(leluhur(k, "a").size).toBe(0);
    expect(banyakPenerus(k, "a")).toBe(3);
    expect(banyakPenerus(k, "d")).toBe(0);
  });

  test("diagram Hasse membuang sisi transitif a → d", () => {
    const sisi = sisiHasse(kecil()).map(([p, c]) => `${p}>${c}`);
    expect(sisi.sort()).toEqual(["a>b", "a>c", "b>d", "c>d"]);
  });
});
