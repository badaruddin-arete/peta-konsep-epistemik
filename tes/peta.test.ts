import { describe, expect, test } from "bun:test";
import * as fc from "fast-check";
import { bacaKurikulum } from "../src/inti/kurikulum.ts";
import { bacaSiswa, GalatSiswa, susunPeta } from "../src/inti/peta.ts";
import { bangunRuang, dariMasker, enumerasiKeadaan } from "../src/inti/ruang.ts";
import { kecil, kurikulumArb } from "./bantu.ts";

const k = kecil();

describe("bacaSiswa", () => {
  test("menerima data sah dan membuang id ganda pada keadaan", () => {
    const s = bacaSiswa(
      { keadaan: ["a", "a", "b"], riwayat: { a: [{ tanggal: "2026-01-01", nilai: 3 }] } },
      k,
    );
    expect(s.keadaan).toEqual(["a", "b"]);
    expect(s.riwayat["a"]).toEqual([{ tanggal: "2026-01-01", nilai: 3 }]);
  });

  test("keadaan dan riwayat boleh dihilangkan", () => {
    expect(bacaSiswa({}, k)).toEqual({ keadaan: [], riwayat: {} });
  });

  const kasus: Array<[string, unknown, RegExp]> = [
    ["bukan objek", null, /objek JSON/],
    ["keadaan bukan daftar", { keadaan: "a" }, /keadaan harus/],
    ["keadaan berisi angka", { keadaan: [1] }, /keadaan harus/],
    ["keadaan id asing", { keadaan: ["z"] }, /"z"/],
    ["riwayat bukan objek", { riwayat: [] }, /riwayat harus berupa objek/],
    ["riwayat id asing", { riwayat: { z: [] } }, /"z"/],
    ["riwayat kosong", { riwayat: { a: [] } }, /tidak kosong/],
    ["tinjauan tanpa tanggal", { riwayat: { a: [{ nilai: 3 }] } }, /tanggal/],
    ["nilai 0", { riwayat: { a: [{ tanggal: "2026-01-01", nilai: 0 }] } }, /nilai harus/],
    ["nilai teks", { riwayat: { a: [{ tanggal: "2026-01-01", nilai: "3" }] } }, /nilai harus/],
  ];
  for (const [nama, data, pola] of kasus) {
    test(`menolak: ${nama}`, () => {
      expect(() => bacaSiswa(data, k)).toThrow(GalatSiswa);
      expect(() => bacaSiswa(data, k)).toThrow(pola);
    });
  }
});

describe("susunPeta", () => {
  // a ditinjau 1 Jan (baik) → S = 3,173 → interval 3 hari → jatuh tempo 4 Jan.
  // b ditinjau 1 Jan (mudah) → S = 15,69 → interval 16 hari → jatuh tempo 17 Jan.
  const siswa = bacaSiswa(
    {
      keadaan: ["a", "b"],
      riwayat: {
        a: [{ tanggal: "2026-01-01", nilai: 3 }],
        b: [{ tanggal: "2026-01-01", nilai: 4 }],
      },
    },
    k,
  );

  test("status sebelum jatuh tempo: a dan b dikuasai, c siap, d terkunci", () => {
    const p = susunPeta(k, siswa, "2026-01-03");
    const status = Object.fromEntries(p.konsep.map((c) => [c.id, c.status]));
    expect(status).toEqual({ a: "dikuasai", b: "dikuasai", c: "siap", d: "terkunci" });
    expect(p.ringkasan).toEqual({ dikuasai: 2, "perlu-diulang": 0, siap: 1, terkunci: 1 });
    expect(p.konsep.find((c) => c.id === "a")?.jatuhTempo).toBe("2026-01-04");
    expect(p.rencana).toEqual([
      { aksi: "pelajari", id: "c", alasan: "Semua prasyarat dikuasai; membuka 1 konsep lanjutan." },
    ]);
  });

  test("konsep ujung yang siap dipelajari diberi alasan tersendiri", () => {
    const p = susunPeta(k, { keadaan: ["a", "b", "c"], riwayat: {} }, "2026-01-03");
    expect(p.rencana).toEqual([
      {
        aksi: "pelajari",
        id: "d",
        alasan: "Semua prasyarat dikuasai; konsep ujung tanpa materi lanjutan.",
      },
    ]);
  });

  test("pada jatuh tempo a perlu diulang, menjadi fondasi rapuh bagi c, dan diulang lebih dulu", () => {
    const p = susunPeta(k, siswa, "2026-01-04");
    const a = p.konsep.find((c) => c.id === "a");
    const c = p.konsep.find((x) => x.id === "c");
    expect(a?.status).toBe("perlu-diulang");
    // R(3 hari, S = 3,173) = (1 + 19/81 · 3/3,173)^−0,5 = 1,221776^−0,5 ≈ 0,90470.
    expect(a?.retensi).toBeCloseTo(0.9047, 4);
    expect(c?.fondasiRapuh).toEqual(["a"]);
    expect(p.rencana.map((l) => `${l.aksi}:${l.id}`)).toEqual(["ulang:a", "pelajari:c"]);
    expect(p.rencana[0]?.alasan).toMatch(/prasyarat materi yang siap/);
    expect(p.rencana[1]?.alasan).toBe("Siap dipelajari setelah mengulang A.");
  });

  test("materi yang bertumpu pada fondasi rapuh dipelajari setelah materi yang fondasinya kokoh", () => {
    // x dideklarasikan lebih dulu, tetapi prasyaratnya (a) sudah jatuh tempo pada 4 Jan;
    // y bertumpu pada b yang baru jatuh tempo 17 Jan. Keduanya konsep ujung.
    const kx = bacaKurikulum({
      judul: "Fondasi",
      konsep: [
        { id: "a", nama: "A" },
        { id: "b", nama: "B" },
        { id: "x", nama: "X", prasyarat: ["a"] },
        { id: "y", nama: "Y", prasyarat: ["b"] },
      ],
    });
    const p = susunPeta(kx, bacaSiswa(siswa, kx), "2026-01-05");
    expect(p.rencana.map((l) => `${l.aksi}:${l.id}`)).toEqual([
      "ulang:a",
      "pelajari:y",
      "pelajari:x",
    ]);
  });

  test("di antara materi siap, yang membuka lebih banyak konsep lanjutan didahulukan", () => {
    const kp = bacaKurikulum({
      judul: "Penerus",
      konsep: [
        { id: "a", nama: "A" },
        { id: "p", nama: "P", prasyarat: ["a"] },
        { id: "q", nama: "Q", prasyarat: ["a"] },
        { id: "r", nama: "R", prasyarat: ["q"] },
      ],
    });
    const p = susunPeta(kp, { keadaan: ["a"], riwayat: {} }, "2026-01-05");
    expect(p.rencana.map((l) => l.id)).toEqual(["q", "p"]);
  });

  test("konsep tanpa riwayat dianggap dikuasai dengan retensi tidak diketahui", () => {
    const p = susunPeta(k, bacaSiswa({ keadaan: ["a"] }, k), "2026-01-03");
    expect(p.konsep[0]).toMatchObject({
      id: "a",
      status: "dikuasai",
      retensi: null,
      jatuhTempo: null,
    });
  });

  test("ulangan yang bukan fondasi diurutkan dari retensi terendah", () => {
    const s = bacaSiswa(
      {
        keadaan: ["a", "b", "c", "d"],
        riwayat: {
          b: [{ tanggal: "2026-01-01", nilai: 3 }],
          c: [{ tanggal: "2026-01-02", nilai: 3 }],
        },
      },
      k,
    );
    const p = susunPeta(k, s, "2026-03-01");
    expect(p.rencana.map((l) => l.id)).toEqual(["b", "c"]);
    expect(p.rencana[0]?.alasan).toMatch(/melewati jadwal/);
  });

  test("riwayat konsep yang tidak dikuasai diabaikan dengan peringatan", () => {
    const s = bacaSiswa({ keadaan: [], riwayat: { a: [{ tanggal: "2026-01-01", nilai: 1 }] } }, k);
    const p = susunPeta(k, s, "2026-01-02");
    expect(p.peringatan).toHaveLength(1);
    expect(p.konsep[0]?.status).toBe("siap");
  });

  test("menolak keadaan yang melompati prasyarat dan tinjauan setelah tanggal peta", () => {
    expect(() => susunPeta(k, bacaSiswa({ keadaan: ["b", "d"] }, k), "2026-01-01")).toThrow(
      /b ← a, d ← c, d ← a/,
    );
    expect(() => susunPeta(k, siswa, "2025-12-31")).toThrow(/setelah tanggal peta/);
    expect(() => susunPeta(k, siswa, "2026-13-01")).toThrow(RangeError);
  });
});

describe("sifat peta (uji properti)", () => {
  test("status konsisten dengan keadaan dan pinggir luar pada DAG acak", () => {
    fc.assert(
      fc.property(kurikulumArb(), fc.nat(), (kur, i) => {
        const r = bangunRuang(kur);
        const semua = enumerasiKeadaan(r);
        const keadaan = dariMasker(r, semua[i % semua.length] ?? 0n);
        const p = susunPeta(kur, { keadaan, riwayat: {} }, "2026-06-01");
        const total = Object.values(p.ringkasan).reduce((a, b) => a + b, 0);
        const dikuasai = new Set(keadaan);
        return (
          total === kur.konsep.length &&
          p.konsep.every((c) => (c.status === "dikuasai") === dikuasai.has(c.id)) &&
          (p.ringkasan.siap > 0 || keadaan.length === kur.konsep.length) &&
          p.rencana.every((l) => l.aksi === "pelajari")
        );
      }),
    );
  });
});
